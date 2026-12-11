# Условия WHERE

`WHERE` отбирает строки до сортировки и группировки. Условия объединяются `AND`, `OR` и `NOT`; текстовые шаблоны проверяются через `LIKE`.

```sql demo
SELECT id, name, price
FROM products
WHERE price BETWEEN 30000 AND 70000
ORDER BY price, id;
```

Проверяйте границы диапазонов и помните: сравнение с `NULL` выполняют конструкциями `IS NULL` и `IS NOT NULL`.
