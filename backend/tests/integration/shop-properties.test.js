import { checksums, createProvisioningConnection } from './mysql-test-utils.js';

const schemaName = 'ds_t5_verification';

async function applyShopScript(connection, script) {
  await connection.query(`DROP DATABASE IF EXISTS \`${schemaName}\``);
  await connection.query(`CREATE DATABASE \`${schemaName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`);
  const target = await createProvisioningConnection(schemaName, { multipleStatements: true });

  try {
    await target.query(script);
  } finally {
    await target.end();
  }
}

describe('T5: свойства набора shop', () => {
  let provisioningConnection;
  let datasetConnection;
  let script;

  beforeAll(async () => {
    const { readFile } = await import('node:fs/promises');
    script = await readFile(new URL('../../../db/datasets/shop.sql', import.meta.url), 'utf8');
    provisioningConnection = await createProvisioningConnection();
    await applyShopScript(provisioningConnection, script);
    datasetConnection = await createProvisioningConnection(schemaName);
  });

  afterAll(async () => {
    await datasetConnection?.end();

    if (provisioningConnection) {
      await provisioningConnection.query(`DROP DATABASE IF EXISTS \`${schemaName}\``);
      await provisioningConnection.end();
    }
  });

  test('содержит требуемые данные и не имеет висячих ссылок', async () => {
    const [counts] = await datasetConnection.query(`
      SELECT
        (SELECT COUNT(*) FROM categories) AS categories,
        (SELECT COUNT(*) FROM suppliers) AS suppliers,
        (SELECT COUNT(*) FROM products) AS products,
        (SELECT COUNT(*) FROM customers) AS customers,
        (SELECT COUNT(*) FROM employees) AS employees,
        (SELECT COUNT(*) FROM orders) AS ordersCount,
        (SELECT COUNT(*) FROM order_items) AS orderItems,
        (SELECT COUNT(*) FROM reviews) AS reviews
    `);
    expect(counts[0]).toEqual({ categories: 12, suppliers: 8, products: 60, customers: 50, employees: 12, ordersCount: 120, orderItems: 320, reviews: 100 });

    const [properties] = await datasetConnection.query(`
      SELECT
        (SELECT COUNT(*) FROM customers WHERE city IS NULL) AS nullCities,
        (SELECT COUNT(*) FROM customers WHERE birth_date IS NULL) AS nullBirthDates,
        (SELECT COUNT(*) FROM products WHERE supplier_id IS NULL) AS nullSuppliers,
        (SELECT COUNT(*) FROM orders WHERE employee_id IS NULL) AS nullEmployees,
        (SELECT COUNT(*) FROM reviews WHERE comment IS NULL) AS nullComments,
        (SELECT COUNT(*) FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id)) AS customersWithoutOrders,
        (SELECT COUNT(*) FROM products p WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.product_id = p.id)) AS productsWithoutSales,
        (SELECT COUNT(*) FROM categories c WHERE c.parent_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.id)) AS emptyChildCategories,
        (SELECT COUNT(*) FROM categories c WHERE c.parent_id IS NULL AND EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.id)) AS rootCategoriesWithProducts,
        (SELECT COUNT(DISTINCT status) FROM orders) AS orderStatuses,
        (SELECT MIN(itemCount) FROM (SELECT COUNT(*) AS itemCount FROM order_items GROUP BY order_id) AS groupedItems) AS minItems,
        (SELECT MAX(itemCount) FROM (SELECT COUNT(*) AS itemCount FROM order_items GROUP BY order_id) AS groupedItems) AS maxItems,
        (SELECT MIN(quantity) FROM order_items) AS minQuantity,
        (SELECT MAX(quantity) FROM order_items) AS maxQuantity,
        (SELECT COUNT(*) FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.unit_price <> p.price) AS historicalPrices,
        (SELECT COUNT(*) FROM products WHERE price BETWEEN 150 AND 150000) AS pricedProducts,
        (SELECT COUNT(DISTINCT rating) FROM reviews) AS ratingValues,
        (SELECT COUNT(*) FROM (SELECT product_id FROM reviews GROUP BY product_id HAVING COUNT(*) >= 3) AS groupedReviews) AS reviewedProducts,
        (SELECT COUNT(*) FROM categories WHERE parent_id IS NULL) AS rootCategories,
        (SELECT COUNT(*) FROM categories WHERE parent_id IS NOT NULL) AS childCategories,
        (SELECT COUNT(*) FROM employees e JOIN employees m ON m.id = e.manager_id JOIN employees topManager ON topManager.id = m.manager_id) AS thirdLevelEmployees,
        (SELECT COUNT(DISTINCT city) FROM customers WHERE city IS NOT NULL) AS distinctCities,
        (SELECT COUNT(*) FROM (SELECT city FROM customers WHERE city IS NOT NULL GROUP BY city HAVING COUNT(*) >= 2) AS repeatedCities) AS repeatedCities,
        (SELECT DATE_FORMAT(MIN(order_date), '%Y-%m-%d') FROM orders) AS firstOrderDate,
        (SELECT DATE_FORMAT(MAX(order_date), '%Y-%m-%d') FROM orders) AS lastOrderDate,
        (SELECT MIN(price) FROM products) AS minimumPrice,
        (SELECT MAX(price) FROM products) AS maximumPrice
    `);
    expect(properties[0]).toMatchObject({
      nullCities: expect.any(Number), nullBirthDates: expect.any(Number), nullSuppliers: expect.any(Number), nullEmployees: expect.any(Number), nullComments: expect.any(Number),
      customersWithoutOrders: expect.any(Number), productsWithoutSales: expect.any(Number), emptyChildCategories: expect.any(Number), rootCategoriesWithProducts: 0,
      orderStatuses: 5, minItems: 1, maxItems: 6, minQuantity: 1, maxQuantity: 10, pricedProducts: 60, ratingValues: 5
    });
    expect(properties[0].nullCities).toBeGreaterThanOrEqual(4);
    expect(properties[0].nullBirthDates).toBeGreaterThanOrEqual(7);
    expect(properties[0].nullSuppliers).toBeGreaterThanOrEqual(3);
    expect(properties[0].nullEmployees).toBeGreaterThanOrEqual(30);
    expect(properties[0].nullComments).toBeGreaterThanOrEqual(35);
    expect(properties[0].customersWithoutOrders).toBeGreaterThanOrEqual(5);
    expect(properties[0].productsWithoutSales).toBeGreaterThanOrEqual(6);
    expect(properties[0].emptyChildCategories).toBeGreaterThanOrEqual(1);
    expect(properties[0].historicalPrices).toBeGreaterThanOrEqual(40);
    expect(properties[0].reviewedProducts).toBeGreaterThanOrEqual(10);
    expect(properties[0].rootCategories).toBe(3);
    expect(properties[0].childCategories).toBe(9);
    expect(properties[0].thirdLevelEmployees).toBeGreaterThan(0);
    expect(properties[0].distinctCities).toBeGreaterThanOrEqual(8);
    expect(properties[0].repeatedCities).toBe(properties[0].distinctCities);
    expect(properties[0].firstOrderDate >= '2025-01-01').toBe(true);
    expect(properties[0].lastOrderDate <= '2026-06-30').toBe(true);
    expect(Number(properties[0].minimumPrice)).toBeGreaterThanOrEqual(150);
    expect(Number(properties[0].maximumPrice)).toBeLessThanOrEqual(150000);

    const [orphanRows] = await datasetConnection.query(`
      SELECT
        (SELECT COUNT(*) FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE c.id IS NULL) +
        (SELECT COUNT(*) FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE p.supplier_id IS NOT NULL AND s.id IS NULL) +
        (SELECT COUNT(*) FROM orders o LEFT JOIN customers c ON c.id = o.customer_id WHERE c.id IS NULL) +
        (SELECT COUNT(*) FROM orders o LEFT JOIN employees e ON e.id = o.employee_id WHERE o.employee_id IS NOT NULL AND e.id IS NULL) +
        (SELECT COUNT(*) FROM order_items oi LEFT JOIN orders o ON o.id = oi.order_id WHERE o.id IS NULL) +
        (SELECT COUNT(*) FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id WHERE p.id IS NULL) +
        (SELECT COUNT(*) FROM reviews r LEFT JOIN products p ON p.id = r.product_id WHERE p.id IS NULL) +
        (SELECT COUNT(*) FROM reviews r LEFT JOIN customers c ON c.id = r.customer_id WHERE c.id IS NULL) AS orphanCount
    `);
    expect(orphanRows[0].orphanCount).toBe(0);
  });

  test('повторное применение init-скрипта даёт те же контрольные суммы', async () => {
    const firstChecksums = await checksums(provisioningConnection, schemaName);
    await applyShopScript(provisioningConnection, script);
    const secondChecksums = await checksums(provisioningConnection, schemaName);

    expect(secondChecksums).toEqual(firstChecksums);
  });
});
