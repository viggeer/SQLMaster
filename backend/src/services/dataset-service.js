import mysql from 'mysql2/promise';

import { ApiError } from '../middleware/errors.js';

const localDatabaseHosts = new Set(['localhost', '127.0.0.1', '::1']);

function datasetNotFound() {
  return new ApiError(404, 'DATASET_NOT_FOUND', 'Набор данных не найден.');
}

export class DatasetService {
  constructor({ config, Dataset, TheoryMaterial, createPool = mysql.createPool }) {
    this.Dataset = Dataset;
    this.TheoryMaterial = TheoryMaterial;
    this.schemaCache = new Map();
    this.pool = createPool({
      host: config.database.host,
      port: config.database.port,
      user: 'sqlm_ro',
      password: config.database.readonlyPassword,
      waitForConnections: true,
      connectionLimit: 2,
      queueLimit: 0,
      allowPublicKeyRetrieval: localDatabaseHosts.has(config.database.host)
    });
  }

  async close() {
    await this.pool.end();
  }

  async schemaOf(datasetId, user) {
    const dataset = await this.accessibleDataset(datasetId, user);
    const cached = this.schemaCache.get(dataset.id);
    if (cached) {
      return cached;
    }

    const schema = await this.readSchema(`ds_${dataset.code}`);
    const result = { id: dataset.id, code: dataset.code, title: dataset.title, tables: schema };
    this.schemaCache.set(dataset.id, result);
    return result;
  }

  clearSchemaCache(datasetId) {
    this.schemaCache.delete(datasetId);
  }

  async accessibleDataset(datasetId, user) {
    if (!Number.isSafeInteger(datasetId) || datasetId <= 0) {
      throw datasetNotFound();
    }
    const dataset = await this.Dataset.findByPk(datasetId, {
      attributes: ['id', 'code', 'title']
    });
    if (!dataset) {
      throw datasetNotFound();
    }
    if (!user) {
      const material = await this.TheoryMaterial.findOne({
        where: { datasetId, isDemo: true, isPublished: true },
        attributes: ['id']
      });
      if (!material) {
        throw datasetNotFound();
      }
    }
    return dataset;
  }

  async readSchema(schemaName) {
    const [tables] = await this.pool.execute(
      `SELECT TABLE_NAME AS name
       FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'
       ORDER BY TABLE_NAME`,
      [schemaName]
    );
    const [columns] = await this.pool.execute(
      `SELECT TABLE_NAME AS tableName, COLUMN_NAME AS name, COLUMN_TYPE AS type,
              IS_NULLABLE = 'YES' AS nullable, COLUMN_KEY AS columnKey
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = ?
       ORDER BY TABLE_NAME, ORDINAL_POSITION`,
      [schemaName]
    );
    const [foreignKeys] = await this.pool.execute(
      `SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName,
              REFERENCED_TABLE_NAME AS referencedTable, REFERENCED_COLUMN_NAME AS referencedColumn
       FROM information_schema.KEY_COLUMN_USAGE
       WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME IS NOT NULL
       ORDER BY TABLE_NAME, ORDINAL_POSITION`,
      [schemaName]
    );

    return tables.map((table) => ({
      name: table.name,
      columns: columns
        .filter((column) => column.tableName === table.name)
        .map((column) => ({ name: column.name, type: column.type, nullable: Boolean(column.nullable), key: column.columnKey })),
      foreignKeys: foreignKeys
        .filter((key) => key.tableName === table.name)
        .map((key) => ({ column: key.columnName, referencedTable: key.referencedTable, referencedColumn: key.referencedColumn }))
    }));
  }
}
