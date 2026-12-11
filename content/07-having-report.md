`WHERE` и `HAVING` оба фильтруют данные, но работают в разные моменты. `WHERE` отбирает исходные строки **до** группировки, а `HAVING` оставляет или исключает уже готовые группы.

## Синтаксис

```sql
SELECT поле_группы, АГРЕГАТ(...) AS показатель
FROM таблица
WHERE условие_для_строк
GROUP BY поле_группы
HAVING условие_для_показателя;
```

## Пример 1: товары с несколькими отзывами

```sql demo
SELECT product_id, COUNT(*) AS review_count
FROM reviews
GROUP BY product_id
HAVING COUNT(*) >= 5
ORDER BY product_id;
```

Сначала отзывы собираются по товару, затем `HAVING` оставляет только товары с пятью или более отзывами.

**Ожидаемый результат:** одна строка на товар, удовлетворяющий порогу; `review_count` — число его отзывов.

## Пример 2: почему условие на строки — в WHERE

```sql demo
SELECT status, COUNT(*) AS order_count
FROM orders
WHERE status <> 'cancelled'
GROUP BY status
ORDER BY status;
```

Отменённые заказы не должны участвовать в рабочей сводке. `WHERE` исключает их до подсчёта, поэтому они не влияют на число строк групп.

## Пример 3: мини-отчёт о продажах по товарам

```sql demo
SELECT oi.product_id,
       SUM(oi.quantity) AS sold_quantity,
       ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
WHERE o.status <> 'cancelled'
GROUP BY oi.product_id
HAVING SUM(oi.quantity) >= 10
ORDER BY revenue DESC, oi.product_id;
```

`JOIN` связывает позиции с заказами, `WHERE` исключает отменённые заказы, а `HAVING` оставляет товары с достаточным объёмом продаж. Одна строка результата — один товар.

## Типичные ошибки

- Писать `WHERE COUNT(*) >= 5`: агрегат доступен после группировки, поэтому нужен `HAVING`.
- Фильтровать отменённые заказы в `HAVING`: это меняет смысл расчёта.
- Считать выручку как `SUM(unit_price)`: количество позиции тоже должно участвовать в выражении.

## Итог

Вы построили первый отчёт по продажам. Далее соединения помогут добавить к техническим идентификаторам читаемые названия и сведения из связанных таблиц.
