import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

import { loadConfig } from '../backend/src/config/env.js';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const templatePath = path.resolve(currentDirectory, '../db/accounts.sql.template');
const statementMarker = '-- SQLMASTER_STATEMENT';
const localDatabaseHosts = new Set(['localhost', '127.0.0.1', '::1']);

export function allowsLocalPublicKeyRetrieval(host) {
  return localDatabaseHosts.has(host);
}

export function createAccountStatements(template, values, escape) {
  return template
    .split(statementMarker)
    .map((statement) => statement.trim())
    .filter(Boolean)
    .map((statement) => {
      const rendered = statement.replace(/\{\{([A-Z_]+)\}\}/g, (placeholder, name) => {
        if (!(name in values)) {
          throw new Error(`Неизвестный параметр шаблона: ${placeholder}`);
        }

        return escape(values[name]);
      });

      if (/\{\{[A-Z_]+\}\}/.test(rendered)) {
        throw new Error('Шаблон учётных записей содержит незаполненный параметр.');
      }

      return rendered;
    });
}

export async function applyAccountStatements(connection, statements) {
  for (const statement of statements) {
    await connection.query(statement);
  }
}

export async function provisionAccounts() {
  process.loadEnvFile(path.resolve(currentDirectory, '../.env'));
  const config = loadConfig();
  const template = await readFile(templatePath, 'utf8');
  const connection = await mysql.createConnection({
    host: config.database.host,
    port: config.database.port,
    user: config.database.root.user,
    password: config.database.root.password,
    // Получение ключа допустимо только для локальной службы без TLS.
    allowPublicKeyRetrieval: allowsLocalPublicKeyRetrieval(config.database.host)
  });

  try {
    const statements = createAccountStatements(
      template,
      {
        DB_ACCOUNT_HOST: config.database.accountHost,
        DB_APP_PASSWORD: config.database.appPassword,
        DB_RO_PASSWORD: config.database.readonlyPassword,
        DB_PROV_PASSWORD: config.database.provisioningPassword
      },
      (value) => connection.escape(value)
    );

    await applyAccountStatements(connection, statements);
  } finally {
    await connection.end();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  provisionAccounts()
    .then(() => {
      console.log('Учётные записи MySQL подготовлены.');
    })
    .catch(() => {
      console.error('Не удалось подготовить учётные записи MySQL. Проверьте параметры подключения.');
      process.exitCode = 1;
    });
}
