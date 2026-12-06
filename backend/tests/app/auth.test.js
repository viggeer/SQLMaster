import { createServer } from 'node:http';

import pino from 'pino';

import { createApp } from '../../src/app.js';

function createModels() {
  const users = [];

  return {
    User: {
      create: async (attributes) => {
        if (users.some((user) => user.username === attributes.username || user.email === attributes.email)) {
          const error = new Error('duplicate');
          error.name = 'SequelizeUniqueConstraintError';
          throw error;
        }
        const user = {
          id: users.length + 1,
          role: 'student',
          isBlocked: false,
          ...attributes,
          update: async (values) => Object.assign(user, values)
        };
        users.push(user);
        return user;
      },
      findOne: async ({ where }) => users.find((user) => user.email === where.email) ?? null,
      findByPk: async (id) => users.find((user) => user.id === id) ?? null
    }
  };
}

async function start(app) {
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

describe('authentication API', () => {
  const config = { jwtSecret: 's'.repeat(32), nodeEnv: 'test' };

  test('регистрация создаёт сессию, а выход очищает её', async () => {
    const server = await start(createApp({
      logger: pino({ enabled: false }),
      sequelize: { authenticate: async () => {} },
      config,
      models: createModels()
    }));
    const { port } = server.address();

    try {
      const registration = await fetch(`http://127.0.0.1:${port}/api/auth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'student_1', email: 'STUDENT@example.test', password: 'secure-password' })
      });
      const cookie = registration.headers.get('set-cookie');

      expect(registration.status).toBe(201);
      await expect(registration.json()).resolves.toEqual({
        user: { id: 1, username: 'student_1', email: 'student@example.test', role: 'student' }
      });
      expect(cookie).toMatch(/token=/);
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Lax/);

      const logout = await fetch(`http://127.0.0.1:${port}/api/auth/logout`, {
        method: 'POST',
        headers: { cookie }
      });
      expect(logout.status).toBe(204);
      expect(logout.headers.get('set-cookie')).toMatch(/token=;/);

      const login = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'student@example.test', password: 'secure-password' })
      });
      expect(login.status).toBe(200);
      await expect(login.json()).resolves.toEqual({
        user: { id: 1, username: 'student_1', email: 'student@example.test', role: 'student' }
      });
      expect(login.headers.get('set-cookie')).toMatch(/token=/);
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });

  test('вход не раскрывает блокировку учётной записи', async () => {
    const models = createModels();
    const user = await models.User.create({
      username: 'student_1',
      email: 'student@example.test',
      passwordHash: '$2b$12$MMeGt33YdkOuRA47YhLLM.2rE6iDG2lMFA.wTxdRaSVVLraKjhR0e'
    });
    user.isBlocked = true;
    const server = await start(createApp({
      logger: pino({ enabled: false }),
      sequelize: { authenticate: async () => {} },
      config,
      models
    }));
    const { port } = server.address();

    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'student@example.test', password: 'secure-password' })
      });

      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toEqual({
        error: { code: 'INVALID_CREDENTIALS', message: 'Неверный email или пароль.' }
      });
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});
