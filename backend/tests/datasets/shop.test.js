import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const datasetPath = path.resolve(currentDirectory, '../../../db/datasets/shop.sql');

function insertedRowCount(sql, tableName) {
  const expression = new RegExp(`INSERT INTO ${tableName}[^;]+VALUES\\n([\\s\\S]*?);`);
  const block = sql.match(expression)?.[1];

  if (!block) {
    throw new Error(`Не найдены данные для таблицы ${tableName}.`);
  }

  return block.split('\n').filter((line) => line.startsWith('(')).length;
}

describe('shop dataset', () => {
  test('создаёт восемь связанных таблиц без выбора схемы', async () => {
    const sql = await readFile(datasetPath, 'utf8');

    expect(sql.match(/CREATE TABLE /g)).toHaveLength(8);
    expect(sql).not.toMatch(/\bUSE\b/i);
    expect(sql).not.toMatch(/\b(RAND|NOW|UUID)\s*\(/i);
    expect(sql).toContain("status ENUM('new', 'paid', 'shipped', 'delivered', 'cancelled')");
    expect(sql).toContain('CHECK (rating BETWEEN 1 AND 5)');
    expect(sql).toContain('UNIQUE KEY uq_order_items_order_product (order_id, product_id)');
    expect(sql).toContain('FOREIGN KEY (manager_id) REFERENCES employees (id)');
  });

  test('содержит согласованные объёмы фиксированных данных', async () => {
    const sql = await readFile(datasetPath, 'utf8');

    expect(insertedRowCount(sql, 'categories')).toBe(12);
    expect(insertedRowCount(sql, 'suppliers')).toBe(8);
    expect(insertedRowCount(sql, 'products')).toBe(60);
    expect(insertedRowCount(sql, 'customers')).toBe(50);
    expect(insertedRowCount(sql, 'employees')).toBe(12);
    expect(insertedRowCount(sql, 'orders')).toBe(120);
    expect(insertedRowCount(sql, 'order_items')).toBe(320);
    expect(insertedRowCount(sql, 'reviews')).toBe(100);
  });
});
