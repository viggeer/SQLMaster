import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import mysql from 'mysql2/promise';

import { loadConfig } from '../../src/config/env.js';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const environmentPath = path.resolve(currentDirectory, '../../../.env');
const localDatabaseHosts = new Set(['localhost', '127.0.0.1', '::1']);

Object.assign(process.env, parseEnv(readFileSync(environmentPath, 'utf8')));

export const config = loadConfig();

function connectionOptions(options) {
  return {
    host: config.database.host,
    port: config.database.port,
    allowPublicKeyRetrieval: localDatabaseHosts.has(config.database.host),
    ...options
  };
}

export function createAppConnection() {
  return mysql.createConnection(connectionOptions({
    user: 'sqlm_app',
    password: config.database.appPassword,
    database: 'sqlmaster'
  }));
}

export function createReadonlyConnection() {
  return mysql.createConnection(connectionOptions({
    user: 'sqlm_ro',
    password: config.database.readonlyPassword,
    database: 'ds_shop'
  }));
}

export function createProvisioningConnection(database, extraOptions = {}) {
  return mysql.createConnection(connectionOptions({
    user: 'sqlm_prov',
    password: config.database.provisioningPassword,
    database,
    ...extraOptions
  }));
}

export async function expectAccessDenied(action) {
  await expect(action()).rejects.toMatchObject({ code: expect.stringMatching(/ACCESS_DENIED|COMMAND_DENIED|TABLEACCESS_DENIED|DBACCESS_DENIED|OPTION_PREVENTS_STATEMENT/) });
}

export async function checksums(connection, schemaName) {
  const [tables] = await connection.query(
    `SELECT TABLE_NAME
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'
     ORDER BY TABLE_NAME`,
    [schemaName]
  );
  const result = {};

  for (const { TABLE_NAME: tableName } of tables) {
    const [rows] = await connection.query(`CHECKSUM TABLE \`${schemaName}\`.\`${tableName}\``);
    result[tableName] = rows[0].Checksum ?? null;
  }

  return result;
}
