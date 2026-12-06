import { Buffer } from 'node:buffer';
import { performance } from 'node:perf_hooks';
import { clearTimeout, setTimeout } from 'node:timers';

import mysql from 'mysql2';
import mysqlPromise from 'mysql2/promise';

import { ApiError } from '../middleware/errors.js';
import { sandboxPassword } from './sandbox-manager.js';

const localDatabaseHosts = new Set(['localhost', '127.0.0.1', '::1']);
const resultSizeLimit = 1024 * 1024;

function executionError(message) {
  return new ApiError(400, 'SQL_EXECUTION_ERROR', message);
}

function limitError(message) {
  return new ApiError(400, 'SQL_LIMIT_EXCEEDED', message);
}

function mapColumnType(field) {
  return mysql.Types[field.columnType] ?? String(field.columnType ?? 'UNKNOWN');
}

export class SqlExecutor {
  constructor({ config, logger, createPool = mysqlPromise.createPool, createConnection = mysqlPromise.createConnection, sandboxUsage }) {
    this.config = config;
    this.logger = logger;
    this.createConnection = createConnection;
    this.sandboxUsage = {
      passwordFor: sandboxUsage?.passwordFor ?? ((userId) => sandboxPassword(config.sandboxSecret, userId)),
      bytes: sandboxUsage?.bytes ?? ((connection, schema) => this.sandboxBytes(connection, schema))
    };
    this.sandboxLocks = new Set();
    this.readonlyPool = createPool({
      host: config.database.host,
      port: config.database.port,
      user: 'sqlm_ro',
      password: config.database.readonlyPassword,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      enableKeepAlive: true,
      allowPublicKeyRetrieval: localDatabaseHosts.has(config.database.host)
    });
  }

  async close() {
    await this.readonlyPool.end();
  }

  async run(sql, { context, schema, userId }) {
    const isSandbox = context === 'sandbox';
    if (isSandbox && !Number.isSafeInteger(userId)) {
      throw new Error('Для песочницы нужен числовой идентификатор пользователя.');
    }
    if (isSandbox && this.sandboxLocks.has(userId)) {
      throw new ApiError(429, 'SQL_BUSY', 'Предыдущий запрос в песочнице ещё выполняется.');
    }

    if (isSandbox) {
      this.sandboxLocks.add(userId);
    }

    const startedAt = performance.now();
    let connection;
    let pooled = false;
    try {
      ({ connection, pooled } = await this.connectionFor(context, schema, userId));
      await this.configureSession(connection);
      if (context === 'readonly') {
        await connection.query('START TRANSACTION READ ONLY');
      } else if (context === 'sandbox') {
        await this.assertSandboxHasCapacity(connection, schema);
        await connection.query('START TRANSACTION');
      } else {
        throw new Error(`Неизвестный контур SQL: ${context}`);
      }

      const result = await this.queryWithTimeout(connection, sql);
      const formatted = this.formatResult(result, performance.now() - startedAt);

      if (context === 'sandbox' && formatted.affectedRows > 0) {
        await this.assertAffectedRows(formatted.affectedRows);
        await this.assertSandboxRows(connection, schema);
        await connection.query('COMMIT');
        await this.assertSandboxSize(connection, schema);
      }
      if (context === 'readonly') {
        await connection.query('ROLLBACK');
      }

      return formatted;
    } catch (error) {
      if (connection) {
        await connection.query('ROLLBACK').catch(() => undefined);
      }
      if (error instanceof ApiError) {
        throw error;
      }
      this.logger?.warn({ err: error, context, userId, sql: sql.slice(0, 200) }, 'Ошибка выполнения SQL.');
      throw executionError('Не удалось выполнить SQL-запрос. Проверьте синтаксис и доступные таблицы.');
    } finally {
      if (connection) {
        if (pooled) {
          connection.release();
        } else {
          await connection.end().catch(() => undefined);
        }
      }
      if (isSandbox) {
        this.sandboxLocks.delete(userId);
      }
    }
  }

  async connectionFor(context, schema, userId) {
    if (context === 'readonly') {
      const connection = await this.readonlyPool.getConnection();
      await connection.changeUser({ database: schema });
      return { connection, pooled: true };
    }

    const connection = await this.createConnection({
      host: this.config.database.host,
      port: this.config.database.port,
      user: `sbx_${userId}`,
      password: this.sandboxPassword(userId),
      database: schema,
      allowPublicKeyRetrieval: localDatabaseHosts.has(this.config.database.host)
    });
    return { connection, pooled: false };
  }

  sandboxPassword(userId) {
    if (!this.sandboxUsage?.passwordFor) {
      throw new Error('Не настроен генератор паролей песочницы.');
    }
    return this.sandboxUsage.passwordFor(userId);
  }

  async configureSession(connection) {
    const { queryTimeMs, resultRows } = this.config.limits;
    await connection.query('SET SESSION max_execution_time = ?', [queryTimeMs]);
    await connection.query('SET SESSION sql_big_selects = 0');
    await connection.query('SET SESSION max_join_size = 1000000');
    await connection.query('SET SESSION sql_select_limit = ?', [resultRows + 1]);
    await connection.query('SET SESSION tmp_table_size = 16777216');
    await connection.query('SET SESSION max_heap_table_size = 16777216');
    await connection.query('SET SESSION group_concat_max_len = 4096');
    await connection.query('SET SESSION cte_max_recursion_depth = 1000');
    await connection.query('SET SESSION information_schema_stats_expiry = 0');
  }

  queryWithTimeout(connection, sql) {
    return new Promise((resolve, reject) => {
      const timeoutMs = this.config.limits.queryTimeMs + 500;
      const timer = setTimeout(() => {
        connection.destroy();
        reject(limitError(`Запрос выполняется дольше ${this.config.limits.queryTimeMs / 1000} секунд.`));
      }, timeoutMs);

      connection.query(sql)
        .then((result) => {
          clearTimeout(timer);
          resolve(result);
        })
        .catch((error) => {
          clearTimeout(timer);
          reject(error);
        });
    });
  }

  formatResult([result, fields], executionTime) {
    const executionTimeMs = Math.round(executionTime);
    if (!Array.isArray(result)) {
      return {
        columns: [],
        rows: [],
        rowCount: 0,
        truncated: false,
        affectedRows: result.affectedRows ?? 0,
        executionTimeMs
      };
    }

    const truncated = result.length > this.config.limits.resultRows;
    const visibleRows = result.slice(0, this.config.limits.resultRows);
    const columns = fields.map((field) => ({ name: field.name, type: mapColumnType(field) }));
    const rows = visibleRows.map((row) => fields.map((field) => row[field.name]));
    const response = { columns, rows, rowCount: visibleRows.length, truncated, affectedRows: 0, executionTimeMs };
    if (Buffer.byteLength(JSON.stringify(response), 'utf8') > resultSizeLimit) {
      throw limitError('Размер результата превышает допустимый предел.');
    }
    return response;
  }

  async assertAffectedRows(affectedRows) {
    if (affectedRows > this.config.limits.affectedRows) {
      throw limitError(`Изменено слишком много строк (максимум ${this.config.limits.affectedRows}).`);
    }
  }

  async sandboxBytes(connection, schema) {
    const [rows] = await connection.query(
      `SELECT COALESCE(SUM(data_length + index_length), 0) AS bytes
       FROM information_schema.tables
       WHERE table_schema = ? AND table_type = 'BASE TABLE'`,
      [schema]
    );
    return Number(rows[0].bytes ?? 0);
  }

  async assertSandboxHasCapacity(connection, schema) {
    if (!this.sandboxUsage) {
      return;
    }
    const bytes = await this.sandboxUsage.bytes(connection, schema);
    if (bytes >= this.config.limits.sandboxBytes) {
      throw limitError('Достигнут предел размера песочницы — нажмите «Сбросить».');
    }
  }

  async assertSandboxRows(connection, schema) {
    const [rows] = await connection.query(
      `SELECT SUM(table_rows) AS count FROM information_schema.tables WHERE table_schema = ? AND table_type = 'BASE TABLE'`,
      [schema]
    );
    if (Number(rows[0].count ?? 0) > this.config.limits.sandboxRows) {
      throw limitError('Достигнут предел числа строк в песочнице — нажмите «Сбросить».');
    }
  }

  async assertSandboxSize(connection, schema) {
    if (!this.sandboxUsage) {
      return;
    }
    const bytes = await this.sandboxUsage.bytes(connection, schema);
    if (bytes > this.config.limits.sandboxBytes) {
      throw limitError('Достигнут предел размера песочницы — нажмите «Сбросить».');
    }
  }
}
