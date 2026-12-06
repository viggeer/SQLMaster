import path from 'node:path';
import { fileURLToPath } from 'node:url';

import mysql from 'mysql2/promise';

import { loadConfig } from '../backend/src/config/env.js';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const environmentPath = path.resolve(currentDirectory, '../.env');
const localDatabaseHosts = new Set(['localhost', '127.0.0.1', '::1']);

function parsePositiveInteger(value) {
  if (!/^\d+$/.test(value ?? '')) {
    throw new Error('Идентификаторы песочницы должны быть положительными целыми числами.');
  }
  const identifier = Number(value);
  if (!Number.isSafeInteger(identifier) || identifier <= 0) {
    throw new Error('Идентификаторы песочницы должны быть положительными целыми числами.');
  }
  return identifier;
}

export function createSandboxIdentity(userId, datasetId) {
  if (!Number.isSafeInteger(userId) || userId <= 0 || !Number.isSafeInteger(datasetId) || datasetId <= 0) {
    throw new Error('Идентификаторы песочницы должны быть положительными целыми числами.');
  }

  return {
    accountName: `sbx_${userId}`,
    schemaName: `sbx_${userId}_${datasetId}`
  };
}

export async function grantSandboxAccess(config, userId, datasetId) {
  const { accountName, schemaName } = createSandboxIdentity(userId, datasetId);
  const connection = await mysql.createConnection({
    host: config.database.host,
    port: config.database.port,
    user: config.database.root.user,
    password: config.database.root.password,
    allowPublicKeyRetrieval: localDatabaseHosts.has(config.database.host)
  });

  try {
    await connection.query(
      `GRANT SELECT, INSERT, UPDATE, DELETE ON \`${schemaName}\`.*
       TO ${connection.escape(accountName)}@${connection.escape(config.database.accountHost)}`
    );
  } finally {
    await connection.end();
  }
}

async function runCommand(userIdArgument, datasetIdArgument) {
  const userId = parsePositiveInteger(userIdArgument);
  const datasetId = parsePositiveInteger(datasetIdArgument);
  process.loadEnvFile(environmentPath);
  await grantSandboxAccess(loadConfig(), userId, datasetId);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCommand(process.argv[2], process.argv[3])
    .catch(() => {
      console.error('Не удалось выдать права песочнице.');
      process.exitCode = 1;
    });
}
