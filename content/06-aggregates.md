# Агрегаты и GROUP BY

Агрегатные функции сворачивают множество строк в показатель: `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`. Чтобы получить показатель по каждой группе, используйте `GROUP BY`.

```sql
SELECT status, COUNT(*) AS order_count
FROM orders
GROUP BY status;
```

Условие на отдельные строки пишут в `WHERE`, а условие на вычисленную группу — в `HAVING`.
