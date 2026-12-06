import { jest } from '@jest/globals';

import { SandboxManager, sandboxPassword } from '../../src/services/sandbox-manager.js';

function createConfig() {
  return {
    sandboxSecret: 's'.repeat(32),
    database: {
      host: 'localhost',
      port: 3306,
      accountHost: 'localhost',
      provisioningPassword: 'provisioning'
    }
  };
}

function createConnection() {
  return {
    escape: (value) => `'${value}'`,
    query: jest.fn(async () => undefined),
    changeUser: jest.fn(async () => undefined),
    end: jest.fn(async () => undefined)
  };
}

function createSandboxModel() {
  const records = [];
  return {
    records,
    findOne: jest.fn(async ({ where }) => records.find((item) => item.userId === where.userId && item.datasetId === where.datasetId) ?? null),
    findAll: jest.fn(async ({ where }) => records.filter((item) => item.datasetId === where.datasetId)),
    create: jest.fn(async (attributes) => {
      const record = {
        ...attributes,
        destroy: jest.fn(async () => {
          records.splice(records.indexOf(record), 1);
        })
      };
      records.push(record);
      return record;
    }),
    destroy: jest.fn(async ({ where }) => {
      for (let index = records.length - 1; index >= 0; index -= 1) {
        if (records[index].datasetId === where.datasetId) {
          records.splice(index, 1);
        }
      }
    })
  };
}

describe('SandboxManager', () => {
  const user = { id: 4 };
  const dataset = { id: 7, initScript: 'CREATE TABLE products (id INT);' };

  test('создаёт изолированную песочницу и вызывает CLI только с числовыми идентификаторами', async () => {
    const connection = createConnection();
    const Sandbox = createSandboxModel();
    const grantAccess = jest.fn(async () => undefined);
    const manager = new SandboxManager({
      config: createConfig(),
      Sandbox,
      createConnection: jest.fn(async () => connection),
      grantAccess
    });

    const sandbox = await manager.ensure(user, dataset);

    expect(sandbox.schemaName).toBe('sbx_4_7');
    expect(connection.query).toHaveBeenCalledWith(expect.stringContaining("CREATE USER IF NOT EXISTS 'sbx_4'@'localhost'"));
    expect(connection.query).toHaveBeenCalledWith('CREATE DATABASE `sbx_4_7` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci');
    expect(connection.changeUser).toHaveBeenCalledWith({ database: 'sbx_4_7' });
    expect(connection.query).toHaveBeenCalledWith(dataset.initScript);
    expect(grantAccess).toHaveBeenCalledWith(4, 7);
    expect(Sandbox.create).toHaveBeenCalledWith({ userId: 4, datasetId: 7, schemaName: 'sbx_4_7' });
  });

  test('возвращает существующую песочницу без повторного создания', async () => {
    const Sandbox = createSandboxModel();
    const existing = await Sandbox.create({ userId: 4, datasetId: 7, schemaName: 'sbx_4_7' });
    const manager = new SandboxManager({
      config: createConfig(),
      Sandbox,
      createConnection: jest.fn(),
      grantAccess: jest.fn()
    });

    await expect(manager.ensure(user, dataset)).resolves.toBe(existing);
    expect(manager.createConnection).not.toHaveBeenCalled();
  });

  test('сбрасывает схему и создаёт её заново', async () => {
    const Sandbox = createSandboxModel();
    await Sandbox.create({ userId: 4, datasetId: 7, schemaName: 'sbx_4_7' });
    const connections = [createConnection(), createConnection()];
    const manager = new SandboxManager({
      config: createConfig(),
      Sandbox,
      createConnection: jest.fn(async () => connections.shift()),
      grantAccess: jest.fn(async () => undefined)
    });

    const sandbox = await manager.reset(user, dataset);

    expect(sandbox.schemaName).toBe('sbx_4_7');
    expect(connections).toHaveLength(0);
  });

  test('удаляет все песочницы набора данных', async () => {
    const Sandbox = createSandboxModel();
    await Sandbox.create({ userId: 4, datasetId: 7, schemaName: 'sbx_4_7' });
    await Sandbox.create({ userId: 5, datasetId: 7, schemaName: 'sbx_5_7' });
    const firstConnection = createConnection();
    const secondConnection = createConnection();
    const manager = new SandboxManager({
      config: createConfig(),
      Sandbox,
      createConnection: jest.fn().mockResolvedValueOnce(firstConnection).mockResolvedValueOnce(secondConnection),
      grantAccess: jest.fn()
    });

    await manager.dropAll(dataset);

    expect(firstConnection.query).toHaveBeenCalledWith('DROP DATABASE IF EXISTS `sbx_4_7`');
    expect(secondConnection.query).toHaveBeenCalledWith('DROP DATABASE IF EXISTS `sbx_5_7`');
    expect(Sandbox.records).toHaveLength(0);
  });

  test('последовательно выполняет подготовку одного пользователя', async () => {
    const Sandbox = createSandboxModel();
    const manager = new SandboxManager({ config: createConfig(), Sandbox, createConnection: jest.fn(), grantAccess: jest.fn() });
    const events = [];
    let releaseFirst;
    const first = manager.withUserLock(4, async () => {
      events.push('first-start');
      await new Promise((resolve) => { releaseFirst = resolve; });
      events.push('first-end');
    });
    const second = manager.withUserLock(4, async () => { events.push('second'); });

    await Promise.resolve();
    expect(events).toEqual(['first-start']);
    releaseFirst();
    await Promise.all([first, second]);
    expect(events).toEqual(['first-start', 'first-end', 'second']);
  });

  test('формирует постоянный HMAC-пароль без хранения в базе', () => {
    expect(sandboxPassword('s'.repeat(32), 4)).toBe(sandboxPassword('s'.repeat(32), 4));
    expect(sandboxPassword('s'.repeat(32), 4)).not.toBe(sandboxPassword('s'.repeat(32), 5));
  });
});
