import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

import { loadConfig } from '../backend/src/config/env.js';
import { validateDatasetInitScript } from '../backend/src/services/dataset-init-script.js';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const environmentPath = path.resolve(currentDirectory, '../.env');
const datasetsDirectory = path.resolve(currentDirectory, '../db/datasets');
const localDatabaseHosts = new Set(['localhost', '127.0.0.1', '::1']);
const datasets = {
  shop: {
    title: 'Интернет-магазин',
    description: 'Учебный набор данных интернет-магазина.',
    scriptPath: path.resolve(datasetsDirectory, 'shop.sql')
  }
};

export function getDatasetDefinition(code) {
  const dataset = datasets[code];

  if (!dataset) {
    throw new Error('Неизвестный набор данных.');
  }

  return { code, ...dataset, schemaName: `ds_${code}` };
}

export const validateInitScript = validateDatasetInitScript;

function createConnectionOptions(config, extraOptions = {}) {
  return {
    host: config.database.host,
    port: config.database.port,
    allowPublicKeyRetrieval: localDatabaseHosts.has(config.database.host),
    ...extraOptions
  };
}

async function createProvisioningConnection(config, database, multipleStatements = false) {
  return mysql.createConnection(createConnectionOptions(config, {
    user: 'sqlm_prov',
    password: config.database.provisioningPassword,
    database,
    multipleStatements
  }));
}

async function createRootConnection(config) {
  return mysql.createConnection(createConnectionOptions(config, {
    user: config.database.root.user,
    password: config.database.root.password,
    database: 'sqlmaster'
  }));
}

export async function applyDataset(config, code) {
  const dataset = getDatasetDefinition(code);
  const script = await readFile(dataset.scriptPath, 'utf8');
  validateInitScript(script);
  const provisioningConnection = await createProvisioningConnection(config);

  try {
    await provisioningConnection.query(`DROP DATABASE IF EXISTS \`${dataset.schemaName}\``);
    await provisioningConnection.query(`CREATE DATABASE \`${dataset.schemaName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
  } finally {
    await provisioningConnection.end();
  }

  const datasetConnection = await createProvisioningConnection(config, dataset.schemaName, true);

  try {
    await datasetConnection.query(script);
  } finally {
    await datasetConnection.end();
  }

  const rootConnection = await createRootConnection(config);

  try {
    await rootConnection.execute(
      `INSERT INTO datasets (code, title, description, init_script)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         title = VALUES(title),
         description = VALUES(description),
         init_script = VALUES(init_script),
         updated_at = CURRENT_TIMESTAMP`,
      [dataset.code, dataset.title, dataset.description, script]
    );
  } finally {
    await rootConnection.end();
  }
}

async function runCommand(code) {
  process.loadEnvFile(environmentPath);
  await applyDataset(loadConfig(), code);
  console.log(`Набор данных ${code} применён.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCommand(process.argv[2])
    .catch(() => {
      console.error('Не удалось применить набор данных. Проверьте параметры подключения и код набора.');
      process.exitCode = 1;
    });
}
