import { createAppConnection, expectAccessDenied } from './mysql-test-utils.js';

describe('T2: права sqlm_app', () => {
  let connection;
  const email = 't2-sqlm-app@example.test';

  beforeAll(async () => {
    connection = await createAppConnection();
  });

  afterAll(async () => {
    if (connection) {
      await connection.query('DELETE FROM users WHERE email = ?', [email]);
      await connection.end();
    }
  });

  test('разрешает CRUD только в sqlmaster', async () => {
    const [insert] = await connection.execute(
      `INSERT INTO users (username, email, password_hash)
       VALUES (?, ?, ?)`,
      ['t2-sqlm-app', email, '$2b$12$test-hash']
    );

    const [rows] = await connection.execute('SELECT username FROM users WHERE id = ?', [insert.insertId]);
    expect(rows).toEqual([{ username: 't2-sqlm-app' }]);

    await connection.execute('UPDATE users SET username = ? WHERE id = ?', ['t2-sqlm-app-updated', insert.insertId]);
    await connection.execute('DELETE FROM users WHERE id = ?', [insert.insertId]);
  });

  test('запрещает DDL и доступ к наборам данных', async () => {
    await expectAccessDenied(() => connection.query('CREATE TABLE t2_forbidden (id INT)'));
    await expectAccessDenied(() => connection.query('SELECT * FROM ds_shop.products LIMIT 1'));
  });
});
