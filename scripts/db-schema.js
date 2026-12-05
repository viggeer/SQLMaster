import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

import { loadConfig } from '../backend/src/config/env.js';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const environmentPath = path.resolve(currentDirectory, '../.env');
const schemaPath = path.resolve(currentDirectory, '../db/schema.sql');
const statementMarker = '-- SQLMASTER_STATEMENT';
const schemaName = 'sqlmaster';

export function createSchemaStatements(schema) {
  return schema
    .split(statementMarker)
    .map((statement) => statement.trim())
    .filter(Boolean);
}

export async function applySchemaStatements(connection, statements) {
  for (const statement of statements) {
    await connection.query(statement);
  }
}

export function ensureDevelopmentEnvironment(nodeEnv) {
  if (nodeEnv !== 'development') {
    throw new Error('Сброс схемы разрешён только в окружении development.');
  }
}

async function createRootConnection(config) {
  return mysql.createConnection({
    host: config.database.host,
    port: config.database.port,
    user: config.database.root.user,
    password: config.database.root.password,
    allowPublicKeyRetrieval: ['localhost', '127.0.0.1', '::1'].includes(config.database.host)
  });
}

async function loadSchemaStatements() {
  const schema = await readFile(schemaPath, 'utf8');
  return createSchemaStatements(schema);
}

export async function provisionSchema(config) {
  const connection = await createRootConnection(config);

  try {
    await applySchemaStatements(connection, await loadSchemaStatements());
  } finally {
    await connection.end();
  }
}

export async function resetSchema(config) {
  ensureDevelopmentEnvironment(config.nodeEnv);
  const connection = await createRootConnection(config);

  try {
    await connection.query(`DROP DATABASE IF EXISTS \`${schemaName}\``);
    await applySchemaStatements(connection, await loadSchemaStatements());
  } finally {
    await connection.end();
  }
}

async function runCommand(command) {
  process.loadEnvFile(environmentPath);
  const config = loadConfig();

  if (command === 'reset') {
    await resetSchema(config);
    console.log('Схема sqlmaster пересоздана.');
    return;
  }

  await provisionSchema(config);
  console.log('Схема sqlmaster подготовлена.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCommand(process.argv[2])
    .catch(() => {
      console.error('Не удалось подготовить схему sqlmaster. Проверьте параметры подключения.');
      process.exitCode = 1;
    });
}
