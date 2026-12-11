import mysql from 'mysql2/promise';

import { ApiError } from '../middleware/errors.js';
import { validateDatasetInitScript } from './dataset-init-script.js';

const localDatabaseHosts = new Set(['localhost', '127.0.0.1', '::1']);

function datasetNotFound() {
  return new ApiError(404, 'DATASET_NOT_FOUND', 'Набор данных не найден.');
}

function applyFailed() {
  return new ApiError(400, 'DATASET_APPLY_FAILED', 'Не удалось применить набор данных. Проверьте скрипт инициализации.');
}

function schemaName(code) {
  if (!/^[a-z][a-z0-9_]{1,29}$/.test(code)) {
    throw applyFailed();
  }
  return `ds_${code}`;
}

function quoteIdentifier(identifier) {
  return `\`${identifier.replaceAll('`', '``')}\``;
}

export class DatasetApplyService {
  constructor({ config, Dataset, Task, sandboxManager, datasetService, sqlExecutor, createConnection = mysql.createConnection }) {
    Object.assign(this, { config, Dataset, Task, sandboxManager, datasetService, sqlExecutor, createConnection });
  }

  async apply(datasetId) {
    const dataset = await this.Dataset.findByPk(datasetId);
    if (!dataset) throw datasetNotFound();
    try {
      validateDatasetInitScript(dataset.initScript);
      const database = schemaName(dataset.code);
      await this.recreate(database, dataset.initScript);
      await this.sandboxManager.dropAll(dataset);
      this.datasetService.clearSchemaCache(dataset.id);
      const referenceChecks = await this.checkReferences(dataset, database);
      return { dataset: { id: dataset.id, code: dataset.code, title: dataset.title }, referenceChecks };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw applyFailed();
    }
  }

  async recreate(database, initScript) {
    const connection = await this.createConnection({
      host: this.config.database.host,
      port: this.config.database.port,
      user: 'sqlm_prov',
      password: this.config.database.provisioningPassword,
      multipleStatements: true,
      allowPublicKeyRetrieval: localDatabaseHosts.has(this.config.database.host)
    });
    try {
      await connection.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(database)}`);
      await connection.query(`CREATE DATABASE ${quoteIdentifier(database)} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
      await connection.changeUser({ database });
      await connection.query(initScript);
    } finally {
      await connection.end();
    }
  }

  async checkReferences(dataset, database) {
    const tasks = await this.Task.findAll({ where: { datasetId: dataset.id }, attributes: ['id', 'referenceQuery'] });
    return Promise.all(tasks.map(async (task) => {
      try {
        const result = await this.sqlExecutor.run(task.referenceQuery, { context: 'readonly', schema: database });
        return { taskId: task.id, valid: !result.truncated && result.columns.length > 0 && result.rowCount >= 1 && result.rowCount <= 100 };
      } catch {
        return { taskId: task.id, valid: false };
      }
    }));
  }
}
