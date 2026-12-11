import { jest } from '@jest/globals';

import { DatasetApplyService } from '../../src/services/dataset-apply-service.js';

describe('DatasetApplyService', () => {
  test('пересоздаёт схему, сбрасывает песочницы и сообщает результат проверки эталонов', async () => {
    const connection = {
      query: jest.fn(async () => []),
      changeUser: jest.fn(async () => {}),
      end: jest.fn(async () => {})
    };
    const sandboxManager = { dropAll: jest.fn(async () => {}) };
    const datasetService = { clearSchemaCache: jest.fn() };
    const service = new DatasetApplyService({
      config: { database: { host: 'localhost', port: 3306, provisioningPassword: 'provisioning' } },
      Dataset: { findByPk: async () => ({ id: 1, code: 'shop', title: 'Магазин', initScript: 'CREATE TABLE products (id INT);' }) },
      Task: { findAll: async () => [{ id: 11, referenceQuery: 'SELECT id FROM products' }, { id: 12, referenceQuery: 'SELECT missing FROM products' }] },
      sandboxManager,
      datasetService,
      sqlExecutor: { run: jest.fn(async (sql) => {
        if (sql.includes('missing')) throw new Error('bad column');
        return { columns: [{ name: 'id' }], rowCount: 1, truncated: false };
      }) },
      createConnection: async () => connection
    });

    await expect(service.apply(1)).resolves.toEqual({
      dataset: { id: 1, code: 'shop', title: 'Магазин' },
      referenceChecks: [{ taskId: 11, valid: true }, { taskId: 12, valid: false }]
    });
    expect(connection.query).toHaveBeenNthCalledWith(1, 'DROP DATABASE IF EXISTS `ds_shop`');
    expect(connection.query).toHaveBeenNthCalledWith(2, 'CREATE DATABASE `ds_shop` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci');
    expect(sandboxManager.dropAll).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
    expect(datasetService.clearSchemaCache).toHaveBeenCalledWith(1);
  });

  test('отклоняет init-скрипт до создания соединения', async () => {
    const createConnection = jest.fn();
    const service = new DatasetApplyService({
      config: { database: {} },
      Dataset: { findByPk: async () => ({ id: 1, code: 'shop', initScript: 'DROP TABLE products;' }) },
      Task: {},
      sandboxManager: {},
      datasetService: {},
      sqlExecutor: {},
      createConnection
    });

    await expect(service.apply(1)).rejects.toMatchObject({ status: 400, code: 'DATASET_APPLY_FAILED' });
    expect(createConnection).not.toHaveBeenCalled();
  });
});
