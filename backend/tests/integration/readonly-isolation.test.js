import { checksums, createReadonlyConnection, expectAccessDenied } from './mysql-test-utils.js';

describe('T3: изоляция sqlm_ro', () => {
  let connection;
  let beforeChecksums;

  beforeAll(async () => {
    connection = await createReadonlyConnection();
    beforeChecksums = await checksums(connection, 'ds_shop');
  });

  afterAll(async () => {
    if (connection) {
      const afterChecksums = await checksums(connection, 'ds_shop');
      expect(afterChecksums).toEqual(beforeChecksums);
      await connection.end();
    }
  });

  test('разрешает чтение набора данных', async () => {
    const [rows] = await connection.query('SELECT id FROM products LIMIT 1');
    expect(rows).toHaveLength(1);
  });

  test.each([
    'INSERT INTO products (id, name, category_id, price, stock, is_active, created_at) VALUES (999999, \'T3\', 1, 1, 1, 1, \'2025-01-01\')',
    'UPDATE products SET stock = stock WHERE id = 1',
    'DELETE FROM products WHERE id = 1',
    'TRUNCATE TABLE products',
    'DROP TABLE products',
    'CREATE TABLE t3_forbidden (id INT)',
    'CREATE TEMPORARY TABLE t3_forbidden (id INT)',
    'ALTER TABLE products ADD COLUMN t3_forbidden INT',
    "SELECT 1 INTO OUTFILE 'sqlmaster-t3.txt'",
    'SELECT id FROM products WHERE id = 1 FOR UPDATE'
  ])('запрещает: %s', async (statement) => {
    await expectAccessDenied(() => connection.query(statement));
  });

  test('запрещает sqlmaster и запись в READ ONLY-транзакции', async () => {
    await expectAccessDenied(() => connection.query('SELECT * FROM sqlmaster.users LIMIT 1'));

    await connection.query('START TRANSACTION READ ONLY');
    try {
      await expectAccessDenied(() => connection.query('UPDATE products SET stock = stock WHERE id = 1'));
    } finally {
      await connection.query('ROLLBACK');
    }
  });
});
