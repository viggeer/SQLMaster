import { loadConfig } from '../../src/config/env.js';

const validEnvironment = {
  PORT: '3000',
  NODE_ENV: 'test',
  DB_HOST: 'localhost',
  DB_PORT: '3306',
  DB_ACCOUNT_HOST: 'localhost',
  DB_ROOT_USER: 'root',
  DB_ROOT_PASSWORD: 'root-password',
  DB_APP_PASSWORD: 'app-password',
  DB_RO_PASSWORD: 'readonly-password',
  DB_PROV_PASSWORD: 'provisioning-password',
  JWT_SECRET: 'a'.repeat(32),
  SANDBOX_SECRET: 'b'.repeat(32),
  ADMIN_USERNAME: 'admin',
  ADMIN_EMAIL: 'admin@example.test',
  ADMIN_PASSWORD: 'admin-password',
  MAX_QUERY_TIME_MS: '3000',
  MAX_RESULT_ROWS: '1000',
  MAX_AFFECTED_ROWS: '5000',
  MAX_SANDBOX_BYTES: '10485760',
  MAX_SANDBOX_ROWS: '30000',
  MAX_SQL_LENGTH: '5000'
};

describe('loadConfig', () => {
  test('преобразует числовые значения', () => {
    const config = loadConfig(validEnvironment);

    expect(config.port).toBe(3000);
    expect(config.database.port).toBe(3306);
    expect(config.limits).toEqual({
      queryTimeMs: 3000,
      resultRows: 1000,
      affectedRows: 5000,
      sandboxBytes: 10485760,
      sandboxRows: 30000,
      sqlLength: 5000
    });
  });

  test('отклоняет отсутствующую обязательную переменную', () => {
    const environment = { ...validEnvironment };
    delete environment.JWT_SECRET;

    expect(() => loadConfig(environment)).toThrow('JWT_SECRET');
  });

  test('отклоняет короткий секрет', () => {
    expect(() => loadConfig({ ...validEnvironment, SANDBOX_SECRET: 'short' })).toThrow(
      'SANDBOX_SECRET'
    );
  });
});
