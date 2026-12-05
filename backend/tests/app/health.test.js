import { createServer } from 'node:http';
import pino from 'pino';

import { createApp } from '../../src/app.js';

async function request(app, path) {
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    return await fetch(`http://127.0.0.1:${port}${path}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

describe('GET /api/health', () => {
  const logger = pino({ enabled: false });

  test('возвращает состояние доступной базы данных', async () => {
    const response = await request(createApp({ logger, sequelize: { authenticate: async () => {} } }), '/api/health');

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: 'ok', database: 'ok' });
  });

  test('скрывает техническую ошибку недоступной базы данных', async () => {
    const response = await request(createApp({
      logger,
      sequelize: { authenticate: async () => { throw new Error('connection refused'); } }
    }), '/api/health');

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'База данных временно недоступна.'
      }
    });
  });
});
