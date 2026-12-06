import { createServer } from 'node:http';

import jwt from 'jsonwebtoken';
import pino from 'pino';

import { ApiError } from '../../src/middleware/errors.js';
import { createApp } from '../../src/app.js';

const config = {
  jwtSecret: 's'.repeat(32),
  nodeEnv: 'test',
  database: { host: 'localhost', port: 3306, readonlyPassword: 'readonly', provisioningPassword: 'provisioning' },
  sandboxSecret: 'x'.repeat(32),
  limits: { sqlLength: 5000, queryTimeMs: 3000, resultRows: 1000, affectedRows: 5000, sandboxBytes: 10_485_760, sandboxRows: 30_000 }
};

function createModels({ blocked = false } = {}) {
  return {
    User: { findByPk: async () => ({ id: 1, role: 'student', isBlocked: blocked }) },
    Topic: {},
    TheoryMaterial: {},
    Dataset: {},
    Sandbox: {},
    Task: {},
    Submission: {}
  };
}

function sessionCookie() {
  return `token=${jwt.sign({ sub: 1, role: 'student' }, config.jwtSecret)}`;
}

async function start({ sandboxService, materialRunService, blocked } = {}) {
  const server = createServer(createApp({
    logger: pino({ enabled: false }),
    sequelize: { authenticate: async () => {} },
    config,
    models: createModels({ blocked }),
    datasetService: { schemaOf: async () => ({}) },
    taskCheckService: {},
    sandboxService,
    materialRunService
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

describe('sandbox and material execution API', () => {
  test('защищает песочницу и передаёт аутентифицированного пользователя в сервис', async () => {
    const calls = [];
    const server = await start({
      sandboxService: {
        list: async () => [{ id: 1, code: 'shop' }],
        run: async (datasetId, user, sql) => {
          calls.push({ datasetId, user, sql });
          return { affectedRows: 1 };
        },
        reset: async (datasetId, user) => ({ schemaName: `sbx_${user.id}_${datasetId}` })
      },
      materialRunService: { run: async () => ({}) }
    });
    const { port } = server.address();

    try {
      expect((await fetch(`http://127.0.0.1:${port}/api/sandbox/datasets`)).status).toBe(401);

      const run = await fetch(`http://127.0.0.1:${port}/api/sandbox/1/run`, {
        method: 'POST',
        headers: { cookie: sessionCookie(), 'content-type': 'application/json' },
        body: JSON.stringify({ sql: 'UPDATE products SET stock = 1' })
      });
      expect(run.status).toBe(200);
      await expect(run.json()).resolves.toEqual({ result: { affectedRows: 1 } });
      expect(calls).toEqual([{
        datasetId: 1,
        user: { id: 1, role: 'student' },
        sql: 'UPDATE products SET stock = 1'
      }]);

      const reset = await fetch(`http://127.0.0.1:${port}/api/sandbox/1/reset`, {
        method: 'POST',
        headers: { cookie: sessionCookie() }
      });
      await expect(reset.json()).resolves.toEqual({ sandbox: { schemaName: 'sbx_1_1' } });
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });

  test('ограничивает частоту выполнения SQL для пользователя', async () => {
    const server = await start({
      sandboxService: { list: async () => [], run: async () => ({}), reset: async () => ({}) },
      materialRunService: { run: async () => ({}) }
    });
    const { port } = server.address();

    try {
      for (let attempt = 0; attempt < 30; attempt += 1) {
        const response = await fetch(`http://127.0.0.1:${port}/api/sandbox/1/run`, {
          method: 'POST',
          headers: { cookie: sessionCookie(), 'content-type': 'application/json' },
          body: JSON.stringify({ sql: 'SELECT 1' })
        });
        expect(response.status).toBe(200);
      }
      const limited = await fetch(`http://127.0.0.1:${port}/api/sandbox/1/run`, {
        method: 'POST',
        headers: { cookie: sessionCookie(), 'content-type': 'application/json' },
        body: JSON.stringify({ sql: 'SELECT 1' })
      });
      expect(limited.status).toBe(429);
      await expect(limited.json()).resolves.toEqual({
        error: { code: 'RATE_LIMITED', message: 'Слишком много запросов. Попробуйте позже.' }
      });
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });

  test('даёт гостю выполнить SELECT демо и отклоняет изменение без входа', async () => {
    const calls = [];
    const server = await start({
      sandboxService: { list: async () => [], run: async () => ({}), reset: async () => ({}) },
      materialRunService: {
        run: async (materialId, user, sql) => {
          calls.push({ materialId, user, sql });
          if (sql.startsWith('UPDATE')) {
            throw new ApiError(401, 'UNAUTHENTICATED', 'Требуется войти в систему.');
          }
          return { rows: [[1]] };
        }
      }
    });
    const { port } = server.address();

    try {
      const select = await fetch(`http://127.0.0.1:${port}/api/materials/1/run`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sql: 'SELECT 1' })
      });
      expect(select.status).toBe(200);
      await expect(select.json()).resolves.toEqual({ result: { rows: [[1]] } });

      const update = await fetch(`http://127.0.0.1:${port}/api/materials/1/run`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sql: 'UPDATE products SET stock = 1' })
      });
      expect(update.status).toBe(401);
      await expect(update.json()).resolves.toEqual({
        error: { code: 'UNAUTHENTICATED', message: 'Требуется войти в систему.' }
      });
      expect(calls).toEqual([
        { materialId: 1, user: undefined, sql: 'SELECT 1' },
        { materialId: 1, user: undefined, sql: 'UPDATE products SET stock = 1' }
      ]);
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });

  test('не допускает заблокированного пользователя к песочнице', async () => {
    const server = await start({
      blocked: true,
      sandboxService: { list: async () => [], run: async () => ({}), reset: async () => ({}) },
      materialRunService: { run: async () => ({}) }
    });
    const { port } = server.address();

    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/sandbox/datasets`, { headers: { cookie: sessionCookie() } });
      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toEqual({
        error: { code: 'USER_BLOCKED', message: 'Учётная запись заблокирована.' }
      });
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});
