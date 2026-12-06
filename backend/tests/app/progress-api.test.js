import { createServer } from 'node:http';

import jwt from 'jsonwebtoken';
import pino from 'pino';

import { createApp } from '../../src/app.js';

const config = { jwtSecret: 's'.repeat(32), nodeEnv: 'test' };

function cookie(userId = 1) {
  return `token=${jwt.sign({ sub: userId, role: 'student' }, config.jwtSecret)}`;
}

async function start(progressService) {
  const server = createServer(createApp({
    logger: pino({ enabled: false }),
    sequelize: { authenticate: async () => {} },
    config,
    models: {
      User: { findByPk: async (id) => ({ id, role: 'student', isBlocked: false }) },
      Topic: {}, TheoryMaterial: {}, Task: {}, Submission: {}
    },
    progressService
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

describe('progress API', () => {
  test('требует вход и возвращает прогресс и историю только пользователя', async () => {
    const calls = [];
    const server = await start({
      summary: async (userId) => { calls.push(['summary', userId]); return { overall: { solved: 1 } }; },
      history: async (userId, filters) => { calls.push(['history', userId, filters]); return { submissions: [], page: 1, total: 0, totalPages: 0 }; },
      submission: async (submissionId, userId) => { calls.push(['submission', submissionId, userId]); return { id: submissionId, code: 'SELECT 1' }; }
    });
    const { port } = server.address();

    try {
      expect((await fetch(`http://127.0.0.1:${port}/api/progress`)).status).toBe(401);
      await expect((await fetch(`http://127.0.0.1:${port}/api/progress`, { headers: { cookie: cookie() } })).json()).resolves.toEqual({ progress: { overall: { solved: 1 } } });
      await expect((await fetch(`http://127.0.0.1:${port}/api/submissions?taskId=2&page=1`, { headers: { cookie: cookie() } })).json()).resolves.toEqual({ submissions: [], page: 1, total: 0, totalPages: 0 });
      await expect((await fetch(`http://127.0.0.1:${port}/api/submissions/7`, { headers: { cookie: cookie() } })).json()).resolves.toEqual({ submission: { id: 7, code: 'SELECT 1' } });
      expect(calls).toEqual([
        ['summary', 1],
        ['history', 1, { taskId: '2', page: '1' }],
        ['submission', 7, 1]
      ]);
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});
