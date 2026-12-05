import { createSequelize } from '../../src/db/sequelize.js';

const config = {
  database: {
    host: 'localhost',
    port: 3306,
    appPassword: 'test-password'
  }
};

describe('Sequelize connection', () => {
  test('разрешает получение ключа только для локальной базы данных', async () => {
    const local = createSequelize(config);
    const remote = createSequelize({ database: { ...config.database, host: 'db.example.test' } });

    expect(local.options.dialectOptions.allowPublicKeyRetrieval).toBe(true);
    expect(remote.options.dialectOptions.allowPublicKeyRetrieval).toBe(false);

    await local.close();
    await remote.close();
  });
});
