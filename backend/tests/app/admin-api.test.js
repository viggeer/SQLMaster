import { createServer } from 'node:http';

import jwt from 'jsonwebtoken';
import pino from 'pino';

import { createApp } from '../../src/app.js';

const config = { jwtSecret: 's'.repeat(32), nodeEnv: 'test' };

function cookie(userId) {
  return `token=${jwt.sign({ sub: userId, role: 'student' }, config.jwtSecret)}`;
}

async function start(adminService) {
  const server = createServer(createApp({
    logger: pino({ enabled: false }),
    sequelize: { authenticate: async () => {} },
    config,
    models: {
      User: { findByPk: async (id) => ({ id, role: id === 1 ? 'admin' : 'student', isBlocked: false }) },
      Topic: {},
      TheoryMaterial: {},
      Task: {},
      Submission: {}
    },
    adminService
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

describe('admin API', () => {
  test('доступен только администратору и передаёт данные пользователя сервису', async () => {
    const calls = [];
    const server = await start({
      listUsers: async (filters) => { calls.push(['listUsers', filters]); return { users: [], page: 1, total: 0, totalPages: 0 }; },
      setBlocked: async (userId, isBlocked, actorId) => { calls.push(['setBlocked', userId, isBlocked, actorId]); return { id: userId, isBlocked }; },
      stats: async () => ({ users: { total: 1 } })
    });
    const { port } = server.address();

    try {
      expect((await fetch(`http://127.0.0.1:${port}/api/admin/users`, { headers: { cookie: cookie(2) } })).status).toBe(403);
      await expect((await fetch(`http://127.0.0.1:${port}/api/admin/users?q=student&page=1`, { headers: { cookie: cookie(1) } })).json())
        .resolves.toEqual({ users: [], page: 1, total: 0, totalPages: 0 });
      await expect((await fetch(`http://127.0.0.1:${port}/api/admin/users/2/block`, {
        method: 'PATCH',
        headers: { cookie: cookie(1), 'content-type': 'application/json' },
        body: JSON.stringify({ isBlocked: true })
      })).json()).resolves.toEqual({ user: { id: 2, isBlocked: true } });
      await expect((await fetch(`http://127.0.0.1:${port}/api/admin/stats`, { headers: { cookie: cookie(1) } })).json())
        .resolves.toEqual({ stats: { users: { total: 1 } } });
      expect(calls).toEqual([
        ['listUsers', { q: 'student', page: '1' }],
        ['setBlocked', 2, true, 1]
      ]);
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});
