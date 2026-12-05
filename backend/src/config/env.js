import { z } from 'zod';

const requiredText = z.string().trim().min(1);
const positiveInteger = z.coerce.number().int().positive();

const environmentSchema = z.object({
  PORT: positiveInteger,
  NODE_ENV: z.enum(['development', 'test', 'production']),
  DB_HOST: requiredText,
  DB_PORT: positiveInteger,
  DB_ACCOUNT_HOST: requiredText,
  DB_ROOT_USER: requiredText,
  DB_ROOT_PASSWORD: requiredText,
  DB_APP_PASSWORD: requiredText,
  DB_RO_PASSWORD: requiredText,
  DB_PROV_PASSWORD: requiredText,
  JWT_SECRET: z.string().min(32),
  SANDBOX_SECRET: z.string().min(32),
  ADMIN_USERNAME: requiredText,
  ADMIN_EMAIL: z.string().email(),
  ADMIN_PASSWORD: z.string().min(8),
  MAX_QUERY_TIME_MS: positiveInteger,
  MAX_RESULT_ROWS: positiveInteger,
  MAX_AFFECTED_ROWS: positiveInteger,
  MAX_SANDBOX_BYTES: positiveInteger,
  MAX_SANDBOX_ROWS: positiveInteger,
  MAX_SQL_LENGTH: positiveInteger
});

export function loadConfig(environment = process.env) {
  const result = environmentSchema.safeParse(environment);

  if (!result.success) {
    const names = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Некорректная конфигурация: ${names}`);
  }

  return {
    port: result.data.PORT,
    nodeEnv: result.data.NODE_ENV,
    database: {
      host: result.data.DB_HOST,
      port: result.data.DB_PORT,
      accountHost: result.data.DB_ACCOUNT_HOST,
      root: {
        user: result.data.DB_ROOT_USER,
        password: result.data.DB_ROOT_PASSWORD
      },
      appPassword: result.data.DB_APP_PASSWORD,
      readonlyPassword: result.data.DB_RO_PASSWORD,
      provisioningPassword: result.data.DB_PROV_PASSWORD
    },
    jwtSecret: result.data.JWT_SECRET,
    sandboxSecret: result.data.SANDBOX_SECRET,
    admin: {
      username: result.data.ADMIN_USERNAME,
      email: result.data.ADMIN_EMAIL,
      password: result.data.ADMIN_PASSWORD
    },
    limits: {
      queryTimeMs: result.data.MAX_QUERY_TIME_MS,
      resultRows: result.data.MAX_RESULT_ROWS,
      affectedRows: result.data.MAX_AFFECTED_ROWS,
      sandboxBytes: result.data.MAX_SANDBOX_BYTES,
      sandboxRows: result.data.MAX_SANDBOX_ROWS,
      sqlLength: result.data.MAX_SQL_LENGTH
    }
  };
}
