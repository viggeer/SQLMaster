import { performance } from 'node:perf_hooks';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const environmentPath = path.resolve(currentDirectory, '../.env');
const baseUrl = process.env.SQLMASTER_API_URL ?? 'http://127.0.0.1:3000';
const concurrentUsers = 50;

process.loadEnvFile(environmentPath);

async function timedRequest(pathname, options, expectedStatuses = [200]) {
  const startedAt = performance.now();
  const response = await fetch(`${baseUrl}${pathname}`, options);
  const durationMs = performance.now() - startedAt;

  if (!expectedStatuses.includes(response.status)) {
    throw new Error(`Запрос ${pathname} завершился со статусом ${response.status}.`);
  }

  return { response, durationMs };
}

function percentile(values, value) {
  const index = Math.ceil(values.length * value) - 1;
  return values.toSorted((left, right) => left - right)[index];
}

async function login() {
  const { response } = await timedRequest('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD
    })
  });
  const cookie = response.headers.get('set-cookie')?.split(';')[0];

  if (!cookie) {
    throw new Error('Сервер не установил сессионную cookie администратора.');
  }

  return cookie;
}

async function run() {
  const noSql = await Promise.all(Array.from(
    { length: concurrentUsers },
    () => timedRequest('/api/not-found', undefined, [404])
  ));
  const noSqlTimes = noSql.map(({ durationMs }) => durationMs);
  const noSqlP95 = percentile(noSqlTimes, 0.95);

  if (noSqlP95 > 500) {
    throw new Error(`95-й перцентиль API без SQL превышает 500 мс: ${noSqlP95.toFixed(1)} мс.`);
  }

  const contentLoad = await Promise.all(Array.from(
    { length: concurrentUsers },
    () => timedRequest('/api/materials/demo')
  ));
  const contentTimes = contentLoad.map(({ durationMs }) => durationMs);
  const cookie = await login();
  const { response } = await timedRequest('/api/tasks/1/run', {
    method: 'POST',
    headers: {
      cookie,
      'content-type': 'application/json'
    },
    body: JSON.stringify({ sql: 'SELECT id FROM products LIMIT 1' })
  });
  const { result } = await response.json();

  if (result.executionTimeMs > Number(process.env.MAX_QUERY_TIME_MS)) {
    throw new Error(`SQL-запрос превысил лимит: ${result.executionTimeMs} мс.`);
  }

  console.log(`API без SQL: p95 ${noSqlP95.toFixed(1)} мс (лимит 500 мс).`);
  console.log(`50 одновременных запросов материалов: максимум ${Math.max(...contentTimes).toFixed(1)} мс, p95 ${percentile(contentTimes, 0.95).toFixed(1)} мс.`);
  console.log(`Контрольный SQL-запрос: ${result.executionTimeMs} мс (лимит ${process.env.MAX_QUERY_TIME_MS} мс).`);
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
