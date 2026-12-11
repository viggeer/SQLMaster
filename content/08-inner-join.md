Данные магазина нормализованы: товар хранит идентификатор категории, а её название лежит в `categories`. `INNER JOIN` соединяет строки только там, где пара найдена в обеих таблицах.

## Синтаксис

```sql
SELECT a.поле, b.поле
FROM таблица_a a
INNER JOIN таблица_b b ON b.id = a.внешний_ключ;
```

Короткие имена `a` и `b` — псевдонимы таблиц. Они делают запрос короче и устраняют неоднозначность одинаковых названий полей, например `id`.

## Пример 1: товар и его категория

```sql demo
SELECT p.id, p.name AS product_name, c.name AS category_name
FROM products p
INNER JOIN categories c ON c.id = p.category_id
WHERE p.id BETWEEN 1 AND 10
ORDER BY p.id;
```

`p.category_id` хранит ссылку на категорию, а `c.id` — её первичный ключ. Условие после `ON` описывает связь, а `WHERE` дополнительно фильтрует товары.

**Ожидаемый результат:** десять товаров с читаемым названием категории вместо одного только идентификатора.

## Пример 2: позиции заказа с названиями товаров

```sql demo
SELECT oi.order_id, p.name AS product_name, oi.quantity
FROM order_items oi
INNER JOIN products p ON p.id = oi.product_id
WHERE oi.order_id = 41
ORDER BY oi.id;
```

Количество лежит в `order_items`, а название — в `products`. Соединение объединяет эти сведения в одну строку результата.

## Пример 3: заказ и покупатель

```sql demo
SELECT o.id AS order_id, o.order_date,
       CONCAT(c.first_name, ' ', c.last_name) AS customer_name
FROM orders o
INNER JOIN customers c ON c.id = o.customer_id
ORDER BY o.id
LIMIT 10;
```

Такой запрос — основа для списка заказов в CRM.

## Типичные ошибки

- Соединять таблицы без `ON`: получится огромное декартово произведение строк.
- Писать `id` без псевдонима, когда такой столбец есть в обеих таблицах.
- Использовать `INNER JOIN`, когда в отчёте должны остаться строки без пары.

## Итог

`INNER JOIN` показывает только связанные данные. Далее рассмотрим `LEFT JOIN`, который сохраняет строки левой таблицы даже без найденной пары.
