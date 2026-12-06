import { createReadonlyConnection } from './mysql-test-utils.js';

const courseQueries = [
  {
    topic: 'тема 1: SELECT',
    sql: 'SELECT id, name AS product_name, price FROM products ORDER BY id LIMIT 10'
  },
  {
    topic: 'тема 2: фильтрация и сортировка',
    sql: "SELECT id, name, price FROM products WHERE supplier_id IS NULL OR name LIKE '%тел%' ORDER BY price DESC LIMIT 20"
  },
  {
    topic: 'тема 3: выражения и функции',
    sql: "SELECT CONCAT(name, ' — ', price) AS product_label, CASE WHEN stock > 0 THEN 'в наличии' ELSE 'нет в наличии' END AS availability, COALESCE(supplier_id, 0) AS supplier_id FROM products ORDER BY id LIMIT 10"
  },
  {
    topic: 'тема 4: агрегаты и группировка',
    sql: 'SELECT o.status, COUNT(*) AS item_count, SUM(oi.quantity) AS total_quantity FROM orders o JOIN order_items oi ON oi.order_id = o.id GROUP BY o.status HAVING COUNT(*) >= 1 ORDER BY o.status'
  },
  {
    topic: 'тема 5: соединения',
    sql: 'SELECT e.id, e.first_name, e.last_name, m.first_name AS manager_first_name FROM employees e LEFT JOIN employees m ON m.id = e.manager_id ORDER BY e.id'
  },
  {
    topic: 'тема 6: подзапросы',
    sql: 'WITH customer_orders AS (SELECT customer_id, COUNT(*) AS order_count FROM orders GROUP BY customer_id) SELECT c.id, c.email, co.order_count FROM customers c JOIN customer_orders co ON co.customer_id = c.id WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id) UNION SELECT c.id, c.email, 0 AS order_count FROM customers c WHERE NOT EXISTS (SELECT 1 FROM customer_orders co WHERE co.customer_id = c.id) ORDER BY id'
  }
];

describe('T9: контрольные запросы курса', () => {
  let connection;

  beforeAll(async () => {
    connection = await createReadonlyConnection();
  });

  afterAll(async () => {
    await connection?.end();
  });

  test.each(courseQueries)('$topic возвращает от 1 до 100 строк', async ({ sql }) => {
    const [rows, fields] = await connection.query(sql);

    expect(fields.length).toBeGreaterThan(0);
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows.length).toBeLessThanOrEqual(100);
  });
});
