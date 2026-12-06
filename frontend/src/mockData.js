export const topics = [
  { id: 1, title: 'Введение в БД и SELECT', description: 'Освойте первый запрос и научитесь выбирать нужные данные.', completed: 4, total: 4, color: 'blue' },
  { id: 2, title: 'Фильтрация и сортировка', description: 'Отбирайте, упорядочивайте и ограничивайте результаты.', completed: 3, total: 5, color: 'orange' },
  { id: 3, title: 'Выражения и функции', description: 'Преобразуйте и вычисляйте значения прямо в запросе.', completed: 0, total: 3, color: 'violet' },
  { id: 4, title: 'Агрегаты и группировка', description: 'Находите итоги и закономерности в данных.', completed: 0, total: 5, color: 'green' }
];

export const tasks = [
  { id: 1, topic: 'Введение в БД и SELECT', title: 'Каталог активных товаров', level: 'Начальный', status: 'Решено', description: 'Выведите названия и цены всех активных товаров. Отсортируйте результат по цене по возрастанию.', sql: 'SELECT name, price\nFROM products\nWHERE is_active = 1\nORDER BY price;', expected: [['Кабель USB-C', '390.00'], ['Мышь беспроводная', '1290.00'], ['Ноутбук Air 14', '89990.00']] },
  { id: 2, topic: 'Фильтрация и сортировка', title: 'Товары без поставщика', level: 'Начальный', status: 'Не решено', description: 'Найдите товары, для которых не указан поставщик.', sql: 'SELECT name, price\nFROM products\nWHERE supplier_id IS NULL;', expected: [['Кабель USB-C', '390.00'], ['Кресло офисное', '12490.00']] },
  { id: 3, topic: 'Фильтрация и сортировка', title: 'Последние заказы', level: 'Начальный', status: 'Не решено', description: 'Выведите пять последних оформленных заказов.', sql: 'SELECT id, order_date, status\nFROM orders\nORDER BY order_date DESC\nLIMIT 5;', expected: [['120', '2026-06-30', 'delivered'], ['119', '2026-06-29', 'paid']] },
  { id: 4, topic: 'Агрегаты и группировка', title: 'Средняя оценка товара', level: 'Средний', status: 'Не решено', description: 'Посчитайте среднюю оценку для каждого товара с отзывами.', sql: 'SELECT product_id, AVG(rating) AS avg_rating\nFROM reviews\nGROUP BY product_id;', expected: [['3', '4.67'], ['5', '4.00']] }
];

export const schema = [
  { name: 'products', fields: ['id INT PK', 'name VARCHAR(150)', 'category_id INT FK', 'supplier_id INT NULL', 'price DECIMAL(10,2)', 'stock INT', 'is_active TINYINT'] },
  { name: 'categories', fields: ['id INT PK', 'name VARCHAR(100)', 'parent_id INT NULL'] },
  { name: 'orders', fields: ['id INT PK', 'customer_id INT FK', 'employee_id INT NULL', 'order_date DATE', 'status ENUM'] }
];

export const demoRows = [['1', 'Ноутбук Air 14', '89990.00'], ['2', 'Мышь беспроводная', '1290.00'], ['3', 'Кабель USB-C', '390.00']];
