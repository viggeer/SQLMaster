import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  allowsLocalPublicKeyRetrieval,
  applyAccountStatements,
  createAccountStatements
} from '../../../scripts/db-accounts.js';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const templatePath = path.resolve(currentDirectory, '../../../db/accounts.sql.template');

const values = {
  DB_ACCOUNT_HOST: 'localhost',
  DB_APP_PASSWORD: "app'password",
  DB_RO_PASSWORD: 'readonly-password',
  DB_PROV_PASSWORD: 'provisioning-password'
};

describe('db:accounts', () => {
  test('разрешает получение ключа только от локальной службы MySQL', () => {
    expect(allowsLocalPublicKeyRetrieval('localhost')).toBe(true);
    expect(allowsLocalPublicKeyRetrieval('127.0.0.1')).toBe(true);
    expect(allowsLocalPublicKeyRetrieval('db.example.test')).toBe(false);
  });

  test('экранирует значения и формирует все SQL-инструкции', async () => {
    const template = await readFile(templatePath, 'utf8');
    const statements = createAccountStatements(template, values, (value) => `'${value.replaceAll("'", "''")}'`);

    expect(statements).toHaveLength(11);
    expect(statements.join('\n')).toContain("'app''password'");
    expect(statements.join('\n')).toContain('`ds\\_%`.*');
    expect(statements.join('\n')).not.toContain('{{');
  });

  test('выполняет инструкции последовательно', async () => {
    const queries = [];
    const connection = {
      query: async (statement) => {
        queries.push(statement);
      }
    };

    await applyAccountStatements(connection, ['FIRST', 'SECOND']);

    expect(queries).toEqual(['FIRST', 'SECOND']);
  });
});
