import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  getDatasetDefinition,
  validateInitScript
} from '../../../scripts/datasets-apply.js';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const shopScriptPath = path.resolve(currentDirectory, '../../../db/datasets/shop.sql');

describe('datasets:apply', () => {
  test('использует белый список наборов и безопасное имя схемы', () => {
    expect(getDatasetDefinition('shop')).toMatchObject({
      code: 'shop',
      schemaName: 'ds_shop'
    });
    expect(() => getDatasetDefinition('shop; DROP DATABASE sqlmaster')).toThrow('Неизвестный набор');
  });

  test('принимает init-скрипт shop только из разрешённых инструкций', async () => {
    const script = await readFile(shopScriptPath, 'utf8');

    expect(validateInitScript(script)).toHaveLength(16);
  });

  test.each([
    'USE ds_shop;',
    'CREATE DATABASE ds_evil;',
    'DROP DATABASE ds_shop;',
    'DROP TABLE products;',
    'GRANT SELECT ON *.* TO user;',
    'UPDATE products SET name = \'Изменено\';',
    'CREATE VIEW products_view AS SELECT * FROM products;',
    'CREATE TABLE other_schema.products (id INT);',
    'INSERT INTO other_schema.products (id) VALUES (1);'
  ])('отклоняет запрещённую инструкцию: %s', (script) => {
    expect(() => validateInitScript(script)).toThrow();
  });
});
