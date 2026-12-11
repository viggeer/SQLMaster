Один бизнес-вопрос часто затрагивает несколько сущностей: заказ, покупателя, позицию заказа и товар. Несколько `JOIN` добавляют данные шаг за шагом. Самосоединение использует одну таблицу в двух ролях — например, сотрудник и его руководитель.

## Пример 1: детализация заказа

```sql demo
SELECT o.id AS order_id, o.order_date,
       CONCAT(c.first_name, ' ', c.last_name) AS customer_name
FROM orders o
JOIN customers c ON c.id = o.customer_id
ORDER BY o.id
LIMIT 10;
```

Каждая строка описывает один заказ. Соединение с `customers` добавляет имя покупателя, не меняя уровень детализации.

## Пример 2: товарные позиции заказа

```sql demo
SELECT o.id AS order_id, p.name AS product_name,
       oi.quantity, oi.unit_price
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
JOIN products p ON p.id = oi.product_id
WHERE o.id = 41
ORDER BY oi.id;
```

Теперь одна строка описывает **позицию** заказа, а не заказ целиком: у одного заказа может быть несколько товаров. Это нормальный результат, если нужен состав заказа.

**Ожидаемый результат:** несколько строк с одинаковым `order_id` и разными товарами из заказа 41.

## Пример 3: сотрудник и руководитель

```sql demo
SELECT CONCAT(e.first_name, ' ', e.last_name) AS employee_name,
       CONCAT(m.first_name, ' ', m.last_name) AS manager_name
FROM employees e
JOIN employees m ON m.id = e.manager_id
ORDER BY e.id;
```

`employees e` и `employees m` — одна таблица в разных ролях. `e.manager_id` ссылается на строку руководителя `m`.

## Типичные ошибки

- Не определить, что должна означать одна строка отчёта до добавления `JOIN`.
- Суммировать данные после соединения, не проверив, не размножились ли строки.
- Использовать одну таблицу дважды без разных псевдонимов.

## Итог

Вы можете собирать многотабличные отчёты и читать иерархии. Следующая тема научит получать ответ из одного запроса и использовать его в другом.
