import { createServer } from 'node:http';

import pino from 'pino';

import { createApp } from '../../src/app.js';

async function start(datasetService) {
  const server = createServer(createApp({
    logger: pino({ enabled: false }),
    sequelize: { authenticate: async () => {} },
    config: {
      jwtSecret: 's'.repeat(32),
      nodeEnv: 'test',
      database: { host: 'localhost', port: 3306, readonlyPassword: 'readonly' }
    },
    models: {
      User: { findByPk: async () => null },
      Topic: {},
      TheoryMaterial: {},
      Task: {}
    },
    datasetService
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

describe('dataset schema API', () => {
  test('передаёт необязательного пользователя в проверку доступа к схеме', async () => {
    const datasetService = {
      schemaOf: async (datasetId, user) => {
        expect(datasetId).toBe(1);
        expect(user).toBeUndefined();
        return { id: 1, code: 'shop', title: 'Магазин', tables: [] };
      }
    };
    const server = await start(datasetService);
    const { port } = server.address();

    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/datasets/1/schema`);
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ dataset: { id: 1, code: 'shop', title: 'Магазин', tables: [] } });
    } finally {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});
