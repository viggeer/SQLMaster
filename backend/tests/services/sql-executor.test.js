import { jest } from '@jest/globals';

import { SqlExecutor } from '../../src/services/sql-executor.js';

function createConfig() {
  return {
    database: { host: 'localhost', port: 3306, readonlyPassword: 'readonly' },
    limits: {
      queryTimeMs: 3000,
      resultRows: 2,
      affectedRows: 5,
      sandboxBytes: 1000,
      sandboxRows: 10
    }
  };
}

function createConnection(responses = new Map()) {
  const queries = [];
  return {
    queries,
    changeUser: jest.fn(async () => undefined),
    query: jest.fn(async (sql, values) => {
      queries.push([sql, values]);
      if (responses.has(sql)) {
        return responses.get(sql);
      }
      if (sql.startsWith('SELECT SUM(table_rows)')) {
        return [[{ count: 3 }]];
      }
      if (sql === 'SELECT id, name FROM products') {
        return [[{ id: 1, name: 'Ноутбук' }, { id: 2, name: 'Мышь' }, { id: 3, name: 'Клавиатура' }], [
          { name: 'id', columnType: 3 },
          { name: 'name', columnType: 253 }
        ]];
      }
      if (sql === 'UPDATE products SET stock = stock + 1') {
        return [{ affectedRows: 2 }, []];
      }
      return [[], []];
    }),
    release: jest.fn(),
    end: jest.fn(async () => undefined),
    destroy: jest.fn()
  };
}

describe('SqlExecutor', () => {
  test('в readonly-контуре применяет сессионные лимиты, транзакцию и форматирует результат', async () => {
    const connection = createConnection();
    const pool = { getConnection: jest.fn(async () => connection), end: jest.fn() };
    const executor = new SqlExecutor({
      config: createConfig(),
      createPool: () => pool,
      createConnection: jest.fn(),
      logger: { warn: jest.fn() }
    });

    const result = await executor.run('SELECT id, name FROM products', {
      context: 'readonly', schema: 'ds_shop'
    });

    expect(connection.changeUser).toHaveBeenCalledWith({ database: 'ds_shop' });
    expect(connection.queries).toEqual(expect.arrayContaining([
      ['SET SESSION max_execution_time = ?', [3000]],
      ['SET SESSION sql_select_limit = ?', [3]],
      ['START TRANSACTION READ ONLY', undefined],
      ['ROLLBACK', undefined]
    ]));
    expect(result).toEqual({
      columns: [{ name: 'id', type: 'LONG' }, { name: 'name', type: 'VAR_STRING' }],
      rows: [[1, 'Ноутбук'], [2, 'Мышь']],
      rowCount: 2,
      truncated: true,
      affectedRows: 0,
      executionTimeMs: expect.any(Number)
    });
    expect(connection.release).toHaveBeenCalledTimes(1);
  });

  test('фиксирует DML в своей песочнице и закрывает соединение', async () => {
    const connection = createConnection();
    const createConnectionMock = jest.fn(async () => connection);
    const executor = new SqlExecutor({
      config: createConfig(),
      createPool: () => ({ end: jest.fn() }),
      createConnection: createConnectionMock,
      sandboxUsage: { passwordFor: () => 'password', bytes: jest.fn(async () => 100) }
    });

    const result = await executor.run('UPDATE products SET stock = stock + 1', {
      context: 'sandbox', schema: 'sbx_4_1', userId: 4
    });

    expect(createConnectionMock).toHaveBeenCalledWith(expect.objectContaining({ user: 'sbx_4', database: 'sbx_4_1' }));
    expect(connection.queries).toEqual(expect.arrayContaining([
      ['START TRANSACTION', undefined],
      ['COMMIT', undefined]
    ]));
    expect(result.affectedRows).toBe(2);
    expect(connection.end).toHaveBeenCalledTimes(1);
  });

  test('откатывает изменения при превышении лимита затронутых строк', async () => {
    const connection = createConnection(new Map([['UPDATE products SET stock = 0', [{ affectedRows: 6 }, []]]]));
    const executor = new SqlExecutor({
      config: createConfig(),
      createPool: () => ({ end: jest.fn() }),
      createConnection: async () => connection,
      sandboxUsage: { passwordFor: () => 'password', bytes: async () => 100 }
    });

    await expect(executor.run('UPDATE products SET stock = 0', {
      context: 'sandbox', schema: 'sbx_4_1', userId: 4
    })).rejects.toMatchObject({ code: 'SQL_LIMIT_EXCEEDED' });
    expect(connection.queries).toEqual(expect.arrayContaining([['ROLLBACK', undefined]]));
    expect(connection.queries).not.toEqual(expect.arrayContaining([['COMMIT', undefined]]));
  });

  test('прерывает зависший запрос по сторожевому таймеру', async () => {
    const connection = createConnection();
    connection.query.mockImplementation((sql) => sql === 'SELECT slow' ? new Promise(() => {}) : Promise.resolve([[], []]));
    const executor = new SqlExecutor({
      config: { ...createConfig(), limits: { ...createConfig().limits, queryTimeMs: 1 } },
      createPool: () => ({ end: jest.fn() }),
      createConnection: jest.fn()
    });

    await expect(executor.queryWithTimeout(connection, 'SELECT slow')).rejects.toMatchObject({ code: 'SQL_LIMIT_EXCEEDED' });
    expect(connection.destroy).toHaveBeenCalledTimes(1);
  });

  test('отклоняет чрезмерно большой сериализованный результат', () => {
    const executor = new SqlExecutor({
      config: createConfig(),
      createPool: () => ({ end: jest.fn() }),
      createConnection: jest.fn()
    });
    const value = 'x'.repeat(1024 * 1024);

    expect(() => executor.formatResult([[{ value }], [{ name: 'value', columnType: 253 }]], 1)).toThrow('Размер результата');
  });

  test('не допускает два одновременных запроса одного пользователя в песочнице', async () => {
    let resolveQuery;
    let notifyStarted;
    const started = new Promise((resolve) => { notifyStarted = resolve; });
    const connection = createConnection();
    connection.query.mockImplementation(async (sql, values) => {
      connection.queries.push([sql, values]);
      if (sql === 'SELECT id FROM products') {
        notifyStarted();
        await new Promise((resolve) => { resolveQuery = resolve; });
        return [[], []];
      }
      return [[], []];
    });
    const executor = new SqlExecutor({
      config: createConfig(),
      createPool: () => ({ end: jest.fn() }),
      createConnection: async () => connection,
      sandboxUsage: { passwordFor: () => 'password', bytes: async () => 100 }
    });

    const first = executor.run('SELECT id FROM products', { context: 'sandbox', schema: 'sbx_4_1', userId: 4 });
    await started;
    await expect(executor.run('SELECT id FROM products', {
      context: 'sandbox', schema: 'sbx_4_1', userId: 4
    })).rejects.toMatchObject({ status: 429, code: 'SQL_BUSY' });
    resolveQuery();
    await first;
  });
});
