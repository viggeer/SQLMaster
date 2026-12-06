import { createServer } from 'node:http';

import express from 'express';
import pino from 'pino';

import { createApp } from '../../src/app.js';
import { errorHandler } from '../../src/middleware/errors.js';
import { createLoginRateLimiter, executionGuestKey, executionUserKey } from '../../src/middleware/rate-limit.js';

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

describe('API error handling', () => {
  test('возвращает неизвестный API-маршрут в едином формате', async () => {
    const response = await request(createApp({
      logger: pino({ enabled: false }),
      sequelize: { authenticate: async () => {} }
    }), '/api/missing');

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Запрашиваемый ресурс не найден.'
      }
    });
  });
});

describe('login rate limit', () => {
  test('отклоняет одиннадцатую попытку за 15 минут', async () => {
    const app = express();
    app.use(createLoginRateLimiter());
    app.post('/login', (request, response) => response.status(204).end());
    app.use(errorHandler);
    const server = createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    try {
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const response = await fetch(`http://127.0.0.1:${port}/login`, { method: 'POST' });
        expect(response.status).toBe(204);
      }

      const limited = await fetch(`http://127.0.0.1:${port}/login`, { method: 'POST' });
      expect(limited.status).toBe(429);
      await expect(limited.json()).resolves.toEqual({
        error: {
          code: 'RATE_LIMITED',
          message: 'Слишком много запросов. Попробуйте позже.'
        }
      });
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});

describe('execution rate limit keys', () => {
  test('разделяет пользователей независимо от IPv4-адреса', () => {
    expect(executionUserKey({ user: { id: 7 }, ip: '192.0.2.10' })).toBe('user:7');
    expect(executionUserKey({ user: { id: 8 }, ip: '192.0.2.10' })).toBe('user:8');
  });

  test('нормализует IPv4 и IPv6-адреса через ipKeyGenerator', () => {
    expect(executionGuestKey({ ip: '192.0.2.10' })).toBe('ip:192.0.2.10');
    expect(executionGuestKey({ ip: '2001:db8:1234:5678::1' })).toBe('ip:2001:db8:1234:5600::/56');
  });
});
