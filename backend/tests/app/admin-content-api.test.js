import { createServer } from 'node:http';

import jwt from 'jsonwebtoken';
import pino from 'pino';

import { createApp } from '../../src/app.js';
import { ApiError } from '../../src/middleware/errors.js';

const config = {
  jwtSecret: 's'.repeat(32),
  nodeEnv: 'test',
  sandboxSecret: 'sandbox-secret',
  database: { host: 'localhost', port: 3306, readonlyPassword: 'ro', provisioningPassword: 'prov', accountHost: 'localhost' },
  limits: { sqlLength: 5000, queryTimeMs: 3000, resultRows: 1000, affectedRows: 5000, sandboxBytes: 10485760, sandboxRows: 30000 }
};

function cookie(userId) {
  return `token=${jwt.sign({ sub: userId, role: 'student' }, config.jwtSecret)}`;
}

async function start(contentService) {
  const models = {
    User: { findByPk: async (id) => ({ id, role: id === 1 ? 'admin' : 'student', isBlocked: false }) },
    Topic: {}, TheoryMaterial: {}, Task: {}, TaskHint: {}, Dataset: {}, Submission: {}, Sandbox: {}
  };
  const server = createServer(createApp({
    logger: pino({ enabled: false }),
    sequelize: { authenticate: async () => {} },
    config,
    models,
    adminContentService: contentService,
    datasetApplyService: { apply: async () => ({ dataset: { id: 1 }, referenceChecks: [] }) }
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

const validTask = {
  topicId: 1,
  datasetId: 1,
  title: 'Товары',
  description: 'Выведите товары.',
  difficulty: 'beginner',
  referenceQuery: 'SELECT id FROM products',
  isOrderSignificant: false,
  orderIndex: 1,
  isPublished: true,
  hints: [{ step: 1, content: 'Начните с таблицы товаров.' }]
};

describe('admin content API', () => {
  test('не пускает студента к управлению контентом', async () => {
    const server = await start({});
    const { port } = server.address();
    try {
      expect((await fetch(`http://127.0.0.1:${port}/api/admin/topics`, { headers: { cookie: cookie(2) } })).status).toBe(403);
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });

  test('возвращает 409 для зависимого объекта и проверяет ошибки задания', async () => {
    const calls = [];
    const server = await start({
      deleteDataset: async () => { throw new ApiError(409, 'DEPENDENCY_EXISTS', 'Невозможно удалить объект, пока на него есть ссылки.'); },
      createTask: async (attributes) => {
        calls.push(attributes);
        throw new ApiError(400, 'VALIDATION_ERROR', 'Эталонный запрос содержит ошибку.');
      }
    });
    const { port } = server.address();
    try {
      const remove = await fetch(`http://127.0.0.1:${port}/api/admin/datasets/1`, { method: 'DELETE', headers: { cookie: cookie(1) } });
      expect(remove.status).toBe(409);
      await expect(remove.json()).resolves.toEqual({ error: { code: 'DEPENDENCY_EXISTS', message: 'Невозможно удалить объект, пока на него есть ссылки.' } });

      const invalidHints = await fetch(`http://127.0.0.1:${port}/api/admin/tasks`, { method: 'POST', headers: { cookie: cookie(1), 'content-type': 'application/json' }, body: JSON.stringify({ ...validTask, hints: [] }) });
      expect(invalidHints.status).toBe(400);
      await expect(invalidHints.json()).resolves.toEqual({ error: { code: 'VALIDATION_ERROR', message: 'Некорректные данные запроса.' } });

      const invalidReference = await fetch(`http://127.0.0.1:${port}/api/admin/tasks`, { method: 'POST', headers: { cookie: cookie(1), 'content-type': 'application/json' }, body: JSON.stringify(validTask) });
      expect(invalidReference.status).toBe(400);
      await expect(invalidReference.json()).resolves.toEqual({ error: { code: 'VALIDATION_ERROR', message: 'Эталонный запрос содержит ошибку.' } });
      expect(calls).toEqual([validTask]);
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});
