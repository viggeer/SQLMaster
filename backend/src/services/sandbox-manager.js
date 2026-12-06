import { createHmac } from 'node:crypto';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import mysql from 'mysql2/promise';

const executeFile = promisify(execFile);
const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const grantScriptPath = path.resolve(currentDirectory, '../../../scripts/sandbox-grants.js');
const localDatabaseHosts = new Set(['localhost', '127.0.0.1', '::1']);

function assertIdentifier(value, name) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${name} должен быть положительным целым числом.`);
  }
}

function sandboxIdentity(userId, datasetId) {
  assertIdentifier(userId, 'Идентификатор пользователя');
  assertIdentifier(datasetId, 'Идентификатор набора данных');
  return { accountName: `sbx_${userId}`, schemaName: `sbx_${userId}_${datasetId}` };
}

function quoteIdentifier(value) {
  return `\`${value.replaceAll('`', '``')}\``;
}

export function sandboxPassword(secret, userId) {
  assertIdentifier(userId, 'Идентификатор пользователя');
  return createHmac('sha256', secret).update(String(userId)).digest('hex');
}

export async function grantSandboxAccess(userId, datasetId) {
  assertIdentifier(userId, 'Идентификатор пользователя');
  assertIdentifier(datasetId, 'Идентификатор набора данных');
  await executeFile(process.execPath, [grantScriptPath, String(userId), String(datasetId)], {
    env: {
      PATH: process.env.PATH ?? '',
      SystemRoot: process.env.SystemRoot ?? process.env.SYSTEMROOT ?? ''
    },
    windowsHide: true
  });
}

export class SandboxManager {
  constructor({ config, Sandbox, createConnection = mysql.createConnection, grantAccess = grantSandboxAccess }) {
    this.config = config;
    this.Sandbox = Sandbox;
    this.createConnection = createConnection;
    this.grantAccess = grantAccess;
    this.locks = new Map();
  }

  passwordFor(userId) {
    return sandboxPassword(this.config.sandboxSecret, userId);
  }

  async ensure(user, dataset) {
    return this.withUserLock(user.id, () => this.ensureUnlocked(user, dataset));
  }

  async reset(user, dataset) {
    return this.withUserLock(user.id, async () => {
      const { schemaName } = sandboxIdentity(user.id, dataset.id);
      const sandbox = await this.Sandbox.findOne({ where: { userId: user.id, datasetId: dataset.id } });
      if (sandbox) {
        await this.dropSchema(schemaName);
        await sandbox.destroy();
      }
      return this.ensureUnlocked(user, dataset);
    });
  }

  async dropAll(dataset) {
    assertIdentifier(dataset.id, 'Идентификатор набора данных');
    const sandboxes = await this.Sandbox.findAll({ where: { datasetId: dataset.id } });
    for (const sandbox of sandboxes) {
      await this.dropSchema(sandbox.schemaName);
    }
    await this.Sandbox.destroy({ where: { datasetId: dataset.id } });
  }

  async ensureUnlocked(user, dataset) {
    const { accountName, schemaName } = sandboxIdentity(user.id, dataset.id);
    const existing = await this.Sandbox.findOne({ where: { userId: user.id, datasetId: dataset.id } });
    if (existing) {
      return existing;
    }

    try {
      await this.createSandbox(accountName, schemaName, user.id, dataset.id, dataset.initScript);
      return await this.Sandbox.create({ userId: user.id, datasetId: dataset.id, schemaName });
    } catch (error) {
      await this.dropSchema(schemaName).catch(() => undefined);
      throw error;
    }
  }

  async createSandbox(accountName, schemaName, userId, datasetId, initScript) {
    if (typeof initScript !== 'string' || !initScript.trim()) {
      throw new Error('Скрипт инициализации набора данных отсутствует.');
    }
    const connection = await this.provisioningConnection();
    try {
      const account = `${connection.escape(accountName)}@${connection.escape(this.config.database.accountHost)}`;
      await connection.query(
        `CREATE USER IF NOT EXISTS ${account} IDENTIFIED BY ${connection.escape(this.passwordFor(userId))} WITH MAX_USER_CONNECTIONS 2`
      );
      await connection.query(`CREATE DATABASE ${quoteIdentifier(schemaName)} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
      await connection.changeUser({ database: schemaName });
      await connection.query(initScript);
      await this.grantAccess(userId, datasetId);
    } finally {
      await connection.end();
    }
  }

  async dropSchema(schemaName) {
    const connection = await this.provisioningConnection();
    try {
      await connection.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(schemaName)}`);
    } finally {
      await connection.end();
    }
  }

  async provisioningConnection() {
    return this.createConnection({
      host: this.config.database.host,
      port: this.config.database.port,
      user: 'sqlm_prov',
      password: this.config.database.provisioningPassword,
      multipleStatements: true,
      allowPublicKeyRetrieval: localDatabaseHosts.has(this.config.database.host)
    });
  }

  async withUserLock(userId, action) {
    assertIdentifier(userId, 'Идентификатор пользователя');
    const previous = this.locks.get(userId) ?? Promise.resolve();
    let release;
    const current = new Promise((resolve) => { release = resolve; });
    const queued = previous.then(() => current);
    this.locks.set(userId, queued);
    await previous;
    try {
      return await action();
    } finally {
      release();
      if (this.locks.get(userId) === queued) {
        this.locks.delete(userId);
      }
    }
  }
}
