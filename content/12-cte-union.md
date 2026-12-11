Длинный запрос легче читать, если разделить его на смысловые шаги. CTE задаётся словом `WITH` и существует только во время одного запроса. Производная таблица похожа на CTE, но записывается внутри `FROM`. `UNION` объединяет совместимые результаты.

## Синтаксис CTE

```sql
WITH имя_шага AS (
  SELECT ...
)
SELECT ...
FROM имя_шага;
```

## Пример 1: продажи по товарам как именованный шаг

```sql demo
WITH sales AS (
  SELECT product_id, SUM(quantity) AS sold_quantity
  FROM order_items
  GROUP BY product_id
)
SELECT product_id, sold_quantity
FROM sales
ORDER BY sold_quantity DESC, product_id
LIMIT 5;
```

CTE `sales` сначала рассчитывает количество проданных единиц для каждого товара. Внешний запрос сортирует уже готовую сводку и выбирает лидеров.

**Ожидаемый результат:** пять товаров с наибольшим проданным количеством.

## Пример 2: тот же промежуточный результат в FROM

```sql demo
SELECT sales.product_id, sales.sold_quantity
FROM (
  SELECT product_id, SUM(quantity) AS sold_quantity
  FROM order_items
  GROUP BY product_id
) AS sales
ORDER BY sales.sold_quantity DESC, sales.product_id
LIMIT 5;
```

Это производная таблица. Результат совпадает с предыдущим примером, но CTE обычно удобнее, когда шагов несколько или имя должно объяснять смысл расчёта.

## Пример 3: общий список контактов

```sql demo
SELECT email
FROM customers
UNION
SELECT contact_email AS email
FROM suppliers
WHERE contact_email IS NOT NULL
ORDER BY email;
```

Обе части возвращают один совместимый столбец `email`. `UNION` автоматически убирает повторяющиеся адреса.

## Типичные ошибки

- Забыть псевдоним после производной таблицы.
- Пытаться объединить через `UNION` запросы с разным числом столбцов.
- Ожидать сохранения повторов от `UNION`: для этого нужен `UNION ALL`.

## Итог

Вы умеете разбивать итоговый отчёт на этапы и объединять однотипные данные. Теперь перейдём к изменению данных — только в личной песочнице.
