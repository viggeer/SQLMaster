import { createHmac } from 'node:crypto';

import { grantSandboxAccess } from '../../../scripts/sandbox-grants.js';
import { SqlExecutor } from '../../src/services/sql-executor.js';
import { checksums, config, createProvisioningConnection, createReadonlyConnection } from './mysql-test-utils.js';

const userId = 910003;
const accountName = `sbx_${userId}`;
const schemaName = `sbx_${userId}_1`;

function account(connection) {
  return `${connection.escape(accountName)}@${connection.escape(config.database.accountHost)}`;
}

function password() {
  return createHmac('sha256', config.sandboxSecret).update(String(userId)).digest('hex');
}

function executorConfig(limits) {
  return { ...config, limits: { ...config.limits, ...limits } };
}

describe('SqlExecutor: реальные контуры и лимиты', () => {
  let provisioning;

  beforeAll(async () => {
    provisioning = await createProvisioningConnection();
    await provisioning.query(`DROP DATABASE IF EXISTS \`${schemaName}\``);
    await provisioning.query(`DROP USER IF EXISTS ${account(provisioning)}`);
    await provisioning.query(
      `CREATE USER ${account(provisioning)} IDENTIFIED BY ${provisioning.escape(password())} WITH MAX_USER_CONNECTIONS 2`
    );
    await provisioning.query(`CREATE DATABASE \`${schemaName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
    await provisioning.query(`CREATE TABLE \`${schemaName}\`.products LIKE \`ds_shop\`.products`);
    await provisioning.query(`INSERT INTO \`${schemaName}\`.products SELECT * FROM \`ds_shop\`.products`);
    await grantSandboxAccess(config, userId, 1);
  });

  afterAll(async () => {
    if (provisioning) {
      await provisioning.query(`DROP DATABASE IF EXISTS \`${schemaName}\``);
      await provisioning.query(`DROP USER IF EXISTS ${account(provisioning)}`);
      await provisioning.end();
    }
  });

  test('readonly не изменяет ds_shop и усекает результат по лимиту', async () => {
    const connection = await createReadonlyConnection();
    const before = await checksums(connection, 'ds_shop');
    await connection.end();
    const executor = new SqlExecutor({ config: executorConfig({ resultRows: 2 }) });

    try {
      const result = await executor.run('SELECT id FROM products ORDER BY id', { context: 'readonly', schema: 'ds_shop' });
      expect(result).toMatchObject({ rowCount: 2, truncated: true, affectedRows: 0 });
      await expect(executor.run('UPDATE products SET stock = stock + 1 WHERE id = 1', {
        context: 'readonly', schema: 'ds_shop'
      })).rejects.toMatchObject({ code: 'SQL_EXECUTION_ERROR' });
    } finally {
      await executor.close();
    }

    const verification = await createReadonlyConnection();
    try {
      await expect(checksums(verification, 'ds_shop')).resolves.toEqual(before);
    } finally {
      await verification.end();
    }
  });

  test('sandbox использует HMAC-пароль и откатывает DML сверх лимита', async () => {
    const [before] = await provisioning.query(`SELECT id, stock FROM \`${schemaName}\`.products WHERE id IN (1, 2) ORDER BY id`);
    const executor = new SqlExecutor({ config: executorConfig({ affectedRows: 1, sandboxRows: 10_000 }) });

    try {
      await expect(executor.run('UPDATE products SET stock = stock + 1 WHERE id IN (1, 2)', {
        context: 'sandbox', schema: schemaName, userId
      })).rejects.toMatchObject({ code: 'SQL_LIMIT_EXCEEDED' });
    } finally {
      await executor.close();
    }

    const [after] = await provisioning.query(`SELECT id, stock FROM \`${schemaName}\`.products WHERE id IN (1, 2) ORDER BY id`);
    expect(after).toEqual(before);
  });

  test('откатывает DML при превышении общего числа строк песочницы', async () => {
    const [before] = await provisioning.query(`SELECT stock FROM \`${schemaName}\`.products WHERE id = 1`);
    const executor = new SqlExecutor({ config: executorConfig({ affectedRows: 5_000, sandboxRows: 1, sandboxBytes: 100_000_000 }) });

    try {
      await expect(executor.run('UPDATE products SET stock = stock + 1 WHERE id = 1', {
        context: 'sandbox', schema: schemaName, userId
      })).rejects.toMatchObject({ code: 'SQL_LIMIT_EXCEEDED' });
    } finally {
      await executor.close();
    }

    const [after] = await provisioning.query(`SELECT stock FROM \`${schemaName}\`.products WHERE id = 1`);
    expect(after).toEqual(before);
  });

  test('не запускает DML при достигнутом пределе размера песочницы', async () => {
    const executor = new SqlExecutor({ config: executorConfig({ sandboxBytes: 1 }) });

    try {
      await expect(executor.run('UPDATE products SET stock = stock + 1 WHERE id = 1', {
        context: 'sandbox', schema: schemaName, userId
      })).rejects.toMatchObject({ code: 'SQL_LIMIT_EXCEEDED' });
    } finally {
      await executor.close();
    }
  });
});
