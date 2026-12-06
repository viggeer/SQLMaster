import { ApiError } from '../../src/middleware/errors.js';
import { MaterialRunService } from '../../src/services/material-run-service.js';

function createService() {
  const calls = [];
  const service = new MaterialRunService({
    TheoryMaterial: {
      findOne: async ({ where }) => where.id === 1 && where.isPublished && (where.isDemo || !where.isDemo)
        ? { id: 1, datasetId: 3, isDemo: true }
        : null
    },
    Dataset: { findByPk: async (id) => id === 3 ? { id, code: 'shop' } : null },
    sandboxManager: { ensure: async () => ({ schemaName: 'sbx_4_3' }) },
    sqlGuard: {
      validate: (sql, context) => {
        if (context === 'readonly' && sql !== 'SELECT id') {
          throw new ApiError(400, 'SQL_NOT_ALLOWED', 'Оператор не разрешён.');
        }
      }
    },
    sqlExecutor: {
      run: async (sql, options) => {
        calls.push({ sql, options });
        return { rows: [] };
      }
    }
  });
  return { service, calls };
}

describe('MaterialRunService', () => {
  test('выполняет SELECT из демо-материала в readonly-контуре для гостя', async () => {
    const { service, calls } = createService();

    await expect(service.run(1, undefined, 'SELECT id')).resolves.toEqual({ rows: [] });
    expect(calls).toEqual([{ sql: 'SELECT id', options: { context: 'readonly', schema: 'ds_shop' } }]);
  });

  test('выполняет изменение только в песочнице авторизованного пользователя', async () => {
    const { service, calls } = createService();

    await expect(service.run(1, { id: 4 }, 'UPDATE products SET stock = 1')).resolves.toEqual({ rows: [] });
    expect(calls).toEqual([{
      sql: 'UPDATE products SET stock = 1',
      options: { context: 'sandbox', schema: 'sbx_4_3', userId: 4 }
    }]);
  });

  test('не создаёт песочницу для гостя при запросе на изменение', async () => {
    const { service } = createService();

    await expect(service.run(1, undefined, 'DELETE FROM products')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED'
    });
  });
});
