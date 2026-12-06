import { jest } from '@jest/globals';

import { DatasetService } from '../../src/services/dataset-service.js';

function record(attributes) {
  return { ...attributes, get: () => ({ ...attributes }) };
}

function createService({ hasDemo = true } = {}) {
  const pool = {
    execute: jest.fn(async (sql) => {
      if (sql.includes('information_schema.TABLES')) {
        return [[{ name: 'products' }]];
      }
      if (sql.includes('information_schema.COLUMNS')) {
        return [[
          { tableName: 'products', name: 'id', type: 'int unsigned', nullable: false, columnKey: 'PRI' },
          { tableName: 'products', name: 'category_id', type: 'int unsigned', nullable: false, columnKey: 'MUL' }
        ]];
      }
      return [[{ tableName: 'products', columnName: 'category_id', referencedTable: 'categories', referencedColumn: 'id' }]];
    }),
    end: jest.fn()
  };
  const service = new DatasetService({
    config: { database: { host: 'localhost', port: 3306, readonlyPassword: 'readonly' } },
    Dataset: { findByPk: jest.fn(async (id) => id === 1 ? record({ id: 1, code: 'shop', title: 'Магазин' }) : null) },
    TheoryMaterial: { findOne: jest.fn(async () => hasDemo ? record({ id: 1 }) : null) },
    createPool: () => pool
  });
  return { service, pool };
}

describe('DatasetService', () => {
  test('возвращает структуру набора данных и кэширует её', async () => {
    const { service, pool } = createService();

    const first = await service.schemaOf(1, { id: 4, role: 'student' });
    const second = await service.schemaOf(1, { id: 4, role: 'student' });

    expect(first).toEqual({
      id: 1,
      code: 'shop',
      title: 'Магазин',
      tables: [{
        name: 'products',
        columns: [
          { name: 'id', type: 'int unsigned', nullable: false, key: 'PRI' },
          { name: 'category_id', type: 'int unsigned', nullable: false, key: 'MUL' }
        ],
        foreignKeys: [{ column: 'category_id', referencedTable: 'categories', referencedColumn: 'id' }]
      }]
    });
    expect(second).toBe(first);
    expect(pool.execute).toHaveBeenCalledTimes(3);
  });

  test('пускает гостя только к набору опубликованного демо-материала', async () => {
    const { service } = createService();
    await expect(service.schemaOf(1, undefined)).resolves.toEqual(expect.objectContaining({ code: 'shop' }));

    const { service: unavailable } = createService({ hasDemo: false });
    await expect(unavailable.schemaOf(1, undefined)).rejects.toMatchObject({ status: 404, code: 'DATASET_NOT_FOUND' });
  });

  test('не возвращает отсутствующий набор данных', async () => {
    const { service } = createService();
    await expect(service.schemaOf(2, { id: 4 })).rejects.toMatchObject({ status: 404, code: 'DATASET_NOT_FOUND' });
  });
});
