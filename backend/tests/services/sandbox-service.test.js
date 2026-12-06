import { SandboxService } from '../../src/services/sandbox-service.js';

function createService() {
  const calls = [];
  const service = new SandboxService({
    Dataset: {
      findAll: async () => [{ id: 1, code: 'shop', title: 'Магазин', description: 'Учебный магазин' }],
      findByPk: async (id) => id === 1 ? { id, code: 'shop', initScript: 'CREATE TABLE products (id INT)' } : null
    },
    sandboxManager: {
      ensure: async () => ({ schemaName: 'sbx_4_1' }),
      reset: async () => ({ schemaName: 'sbx_4_1' })
    },
    sqlGuard: { validate: (sql, context) => calls.push({ sql, context }) },
    sqlExecutor: { run: async (sql, options) => ({ sql, options }) }
  });
  return { service, calls };
}

describe('SandboxService', () => {
  test('возвращает доступные наборы без init-скрипта', async () => {
    const { service } = createService();

    await expect(service.list()).resolves.toEqual([{
      id: 1, code: 'shop', title: 'Магазин', description: 'Учебный магазин'
    }]);
  });

  test('проверяет SQL и запускает его только в схеме пользователя', async () => {
    const { service, calls } = createService();

    await expect(service.run(1, { id: 4 }, 'UPDATE products SET stock = 1')).resolves.toEqual({
      sql: 'UPDATE products SET stock = 1',
      options: { context: 'sandbox', schema: 'sbx_4_1', userId: 4 }
    });
    expect(calls).toEqual([{ sql: 'UPDATE products SET stock = 1', context: 'sandbox' }]);
  });

  test('отклоняет неизвестный набор перед созданием песочницы', async () => {
    const { service } = createService();

    await expect(service.run(2, { id: 4 }, 'SELECT 1')).rejects.toMatchObject({
      status: 404,
      code: 'DATASET_NOT_FOUND'
    });
  });
});
