import { SqlGuard } from '../../src/services/sql-guard.js';

const guard = new SqlGuard({ maxSqlLength: 500 });

function expectRejected(sql, context = 'readonly') {
  expect(() => guard.validate(sql, context)).toThrow(expect.objectContaining({
    status: 400,
    code: 'SQL_NOT_ALLOWED'
  }));
}

describe('SqlGuard', () => {
  test.each([
    ['SELECT id FROM products', 'readonly'],
    ['/* комментарий */ WITH товары AS (SELECT id FROM products) SELECT * FROM товары;', 'readonly'],
    ['INSERT INTO customers (id, first_name) VALUES (101, \'Ирина\')', 'sandbox'],
    ['UPDATE products SET stock = stock - 1 WHERE id = 1', 'sandbox'],
    ['DELETE FROM reviews WHERE id = 1', 'sandbox']
  ])('принимает допустимый запрос: %s', (sql, context) => {
    expect(guard.validate(sql, context).tokens).not.toHaveLength(0);
  });

  test('не считает ключевые слова в строках и комментариях конструкциями', () => {
    expect(guard.validate("SELECT 'SLEEP(10); INTO OUTFILE' AS text -- FOR UPDATE\nFROM products", 'readonly')).toEqual(expect.objectContaining({ tokens: expect.any(Array) }));
  });

  test.each([
    ['SELECT 1; SELECT 2', 'readonly'],
    ['SELECT 1;;', 'readonly'],
    ['INSERT INTO products (id) VALUES (1)', 'readonly'],
    ['DROP TABLE products', 'sandbox'],
    ['SELECT * INTO OUTFILE \'file.txt\' FROM products', 'readonly'],
    ['SELECT LOAD_FILE(\'/etc/passwd\')', 'readonly'],
    ['SELECT SLEEP(1)', 'readonly'],
    ['SELECT GET_LOCK(\'lock\', 1)', 'readonly'],
    ['SELECT * FROM products FOR UPDATE', 'readonly'],
    ['SELECT * FROM products LOCK IN SHARE MODE', 'readonly'],
    ['SELECT @@version', 'readonly'],
    ['SELECT * FROM mysql.user', 'readonly'],
    ['SELECT * FROM `performance_schema`.`users`', 'readonly'],
    ['SELECT * FROM products /* незавершённый', 'readonly'],
    ["SELECT 'незавершённая строка", 'readonly'],
    [`SELECT '${'а'.repeat(501)}'`, 'readonly']
  ])('отклоняет небезопасный или недопустимый запрос: %s', (sql, context) => {
    expectRejected(sql, context);
  });

  test('отклоняет неразрешённый контур', () => {
    expect(() => guard.validate('SELECT 1', 'provisioning')).toThrow('Неизвестный контур SQL');
  });
});
