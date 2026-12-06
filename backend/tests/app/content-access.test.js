import { createServer } from 'node:http';

import jwt from 'jsonwebtoken';
import pino from 'pino';

import { createApp } from '../../src/app.js';

const config = { jwtSecret: 's'.repeat(32), nodeEnv: 'test' };

function record(attributes) {
  return { ...attributes, get: () => ({ ...attributes }) };
}

function createModels({ blocked = false } = {}) {
  const users = [{ id: 1, role: 'student', isBlocked: blocked }];
  const materials = [
    record({ id: 1, topicId: 1, datasetId: 1, title: 'Демо SELECT', content: 'SELECT * FROM products', orderIndex: 1, isDemo: true, isPublished: true }),
    record({ id: 2, topicId: 1, datasetId: 1, title: 'Полный JOIN', content: 'JOIN order_items', orderIndex: 2, isDemo: false, isPublished: true }),
    record({ id: 3, topicId: 1, datasetId: 1, title: 'Скрытый демо', content: 'SELECT secret', orderIndex: 3, isDemo: true, isPublished: false })
  ];
  const searches = [];

  return {
    searches,
    User: {
      findByPk: async (id) => users.find((user) => user.id === id) ?? null,
      findOne: async () => null
    },
    Topic: {
      findAll: async () => [record({ id: 1, title: 'Выборка', description: 'Основы', orderIndex: 1 })],
      findOne: async ({ where }) => where.id === 1 && where.isPublished ? record({ id: 1, title: 'Выборка', description: 'Основы', orderIndex: 1 }) : null
    },
    TheoryMaterial: {
      count: async ({ where }) => materials.filter((material) => material.topicId === where.topicId && material.isPublished).length,
      findOne: async ({ where }) => materials.find((material) => Object.entries(where).every(([key, value]) => material[key] === value)) ?? null,
      findAll: async ({ where }) => {
        searches.push(where);
        return materials.filter((material) => Object.entries(where).every(([key, value]) => {
          if (typeof key === 'symbol') {
            return true;
          }
          return material[key] === value;
        }));
      }
    },
    Task: {
      count: async () => 2,
      findAll: async () => []
    }
  };
}

async function start(models) {
  const server = createServer(createApp({
    logger: pino({ enabled: false }),
    sequelize: { authenticate: async () => {} },
    config,
    models
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

function sessionCookie() {
  return `token=${jwt.sign({ sub: 1, role: 'student' }, config.jwtSecret)}`;
}

describe('content API access', () => {
  test('защищает темы и запрещает заблокированному пользователю доступ', async () => {
    const server = await start(createModels());
    const { port } = server.address();

    try {
      const guest = await fetch(`http://127.0.0.1:${port}/api/topics`);
      expect(guest.status).toBe(401);

      const student = await fetch(`http://127.0.0.1:${port}/api/topics`, { headers: { cookie: sessionCookie() } });
      expect(student.status).toBe(200);
      await expect(student.json()).resolves.toEqual({
        topics: [{ id: 1, title: 'Выборка', description: 'Основы', orderIndex: 1, materialCount: 2, taskCount: 2 }]
      });
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }

    const blockedServer = await start(createModels({ blocked: true }));
    const { port: blockedPort } = blockedServer.address();
    try {
      const blocked = await fetch(`http://127.0.0.1:${blockedPort}/api/topics`, { headers: { cookie: sessionCookie() } });
      expect(blocked.status).toBe(403);
      await expect(blocked.json()).resolves.toEqual({
        error: { code: 'USER_BLOCKED', message: 'Учётная запись заблокирована.' }
      });
    } finally {
      await new Promise((resolve, reject) => blockedServer.close((error) => error ? reject(error) : resolve()));
    }
  });

  test('гость получает только опубликованные демо-материалы', async () => {
    const server = await start(createModels());
    const { port } = server.address();

    try {
      const demos = await fetch(`http://127.0.0.1:${port}/api/materials/demo`);
      expect(demos.status).toBe(200);
      await expect(demos.json()).resolves.toEqual({ materials: [expect.objectContaining({ id: 1, title: 'Демо SELECT' })] });

      const hidden = await fetch(`http://127.0.0.1:${port}/api/materials/2`);
      expect(hidden.status).toBe(404);

      const student = await fetch(`http://127.0.0.1:${port}/api/materials/2`, { headers: { cookie: sessionCookie() } });
      expect(student.status).toBe(200);
      await expect(student.json()).resolves.toEqual({ material: expect.objectContaining({ id: 2, title: 'Полный JOIN' }) });
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });

  test('поиск гостя ограничен демо-материалами', async () => {
    const models = createModels();
    const server = await start(models);
    const { port } = server.address();

    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/materials/search?q=SELECT`);
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ materials: [expect.objectContaining({ id: 1 })] });
      expect(models.searches.at(-1)).toMatchObject({ isPublished: true, isDemo: true });
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});

describe('login API rate limit', () => {
  test('отклоняет одиннадцатый запрос к маршруту входа', async () => {
    const server = await start(createModels());
    const { port } = server.address();

    try {
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const response = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: 'student@example.test', password: 'secure-password' })
        });
        expect(response.status).toBe(401);
      }

      const limited = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'student@example.test', password: 'secure-password' })
      });
      expect(limited.status).toBe(429);
      await expect(limited.json()).resolves.toEqual({
        error: { code: 'RATE_LIMITED', message: 'Слишком много запросов. Попробуйте позже.' }
      });
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});
