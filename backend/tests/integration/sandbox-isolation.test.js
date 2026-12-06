import { createHmac } from 'node:crypto';

import { grantSandboxAccess } from '../../../scripts/sandbox-grants.js';
import { config, createProvisioningConnection } from './mysql-test-utils.js';

const firstUserId = 910001;
const secondUserId = 910002;
const firstAccount = `sbx_${firstUserId}`;
const secondAccount = `sbx_${secondUserId}`;
const firstSchema = `sbx_${firstUserId}_1`;
const secondSchema = `sbx_${secondUserId}_1`;

function sandboxPassword(userId) {
  return createHmac('sha256', config.sandboxSecret).update(String(userId)).digest('hex');
}

function accountName(connection, account) {
  return `${connection.escape(account)}@${connection.escape(config.database.accountHost)}`;
}

async function createSandbox(provisioningConnection, account, schemaName, userId) {
  await provisioningConnection.query(`DROP DATABASE IF EXISTS \`${schemaName}\``);
  await provisioningConnection.query(`DROP USER IF EXISTS ${accountName(provisioningConnection, account)}`);
  await provisioningConnection.query(
    `CREATE USER ${accountName(provisioningConnection, account)}
     IDENTIFIED BY ${provisioningConnection.escape(sandboxPassword(userId))}
     WITH MAX_USER_CONNECTIONS 2`
  );
  await provisioningConnection.query(`CREATE DATABASE \`${schemaName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
  await provisioningConnection.query(`CREATE TABLE \`${schemaName}\`.products LIKE \`ds_shop\`.products`);
  await provisioningConnection.query(`INSERT INTO \`${schemaName}\`.products SELECT * FROM \`ds_shop\`.products`);
  await grantSandboxAccess(config, userId, 1);
}

async function createSandboxConnection(account, userId, schemaName) {
  const mysql = (await import('mysql2/promise')).default;

  return mysql.createConnection({
    host: config.database.host,
    port: config.database.port,
    user: account,
    password: sandboxPassword(userId),
    database: schemaName,
    allowPublicKeyRetrieval: ['localhost', '127.0.0.1', '::1'].includes(config.database.host)
  });
}

describe('T4: изоляция песочниц', () => {
  let provisioningConnection;
  let firstConnection;
  let secondConnection;

  beforeAll(async () => {
    provisioningConnection = await createProvisioningConnection();
    await createSandbox(provisioningConnection, firstAccount, firstSchema, firstUserId);
    await createSandbox(provisioningConnection, secondAccount, secondSchema, secondUserId);
  });

  afterAll(async () => {
    await Promise.all([firstConnection?.end(), secondConnection?.end()]);

    if (provisioningConnection) {
      await provisioningConnection.query(`DROP DATABASE IF EXISTS \`${firstSchema}\``);
      await provisioningConnection.query(`DROP DATABASE IF EXISTS \`${secondSchema}\``);
      await provisioningConnection.query(`DROP USER IF EXISTS ${accountName(provisioningConnection, firstAccount)}`);
      await provisioningConnection.query(`DROP USER IF EXISTS ${accountName(provisioningConnection, secondAccount)}`);
      await provisioningConnection.end();
    }
  });

  test('пользователь меняет только свою песочницу', async () => {
    firstConnection = await createSandboxConnection(firstAccount, firstUserId, firstSchema);
    const [beforeRows] = await firstConnection.query('SELECT stock FROM products WHERE id = 1');

    await firstConnection.query('UPDATE products SET stock = stock + 1 WHERE id = 1');
    const [afterRows] = await firstConnection.query('SELECT stock FROM products WHERE id = 1');

    expect(afterRows[0].stock).toBe(beforeRows[0].stock + 1);
  });

  test('пользователь не видит чужую песочницу, ds_shop или sqlmaster', async () => {
    const denied = [
      `SELECT * FROM \`${secondSchema}\`.products LIMIT 1`,
      'SELECT * FROM ds_shop.products LIMIT 1',
      'SELECT * FROM sqlmaster.users LIMIT 1'
    ];

    for (const statement of denied) {
      await expect(firstConnection.query(statement)).rejects.toMatchObject({
        code: expect.stringMatching(/ACCESS_DENIED|TABLEACCESS_DENIED|DBACCESS_DENIED/)
      });
    }
  });

  test('третье соединение отклоняется при MAX_USER_CONNECTIONS 2', async () => {
    secondConnection = await createSandboxConnection(firstAccount, firstUserId, firstSchema);

    await expect(createSandboxConnection(firstAccount, firstUserId, firstSchema)).rejects.toMatchObject({
      code: 'ER_USER_LIMIT_REACHED'
    });
  });
});
