import mysql from 'mysql2/promise';

const localDatabaseHosts = new Set(['localhost', '127.0.0.1', '::1']);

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
