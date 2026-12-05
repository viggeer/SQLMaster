# SQLMaster

Локальная русскоязычная платформа для изучения SQL.

## Требования

- Windows 10/11;
- Node.js 22.x и npm 12.x;
- MySQL Server 8.0, запущенный как служба Windows.

## Первичная настройка

В PowerShell из корня проекта:

```powershell
npm install
Copy-Item .env.example .env
# Заполните .env локальными значениями.
npm run db:accounts
npm run db:schema
npm run datasets:apply -- shop
npm run seed:admin
```

## Команды

| Команда | Назначение |
| --- | --- |
| `npm run db:accounts` | Создать учётные записи MySQL и выдать права. |
| `npm run db:schema` | Создать схему `sqlmaster`. |
| `npm run db:reset` | Пересоздать схему приложения только в окружении `development`. |
| `npm run db:backup` | Создать резервную копию `sqlmaster`. |
| `npm run datasets:apply -- <code>` | Применить учебный набор данных. |
| `npm run seed:admin` | Создать или обновить администратора. |
| `npm run seed:course` | Загрузить демонстрационный курс. |
| `npm test` | Запустить тесты. |
| `npm run lint` | Проверить стиль кода. |
| `npm run dev` | Запустить backend и frontend в режиме разработки. |
| `npm run build` | Собрать frontend. |
| `npm start` | Запустить приложение в production-режиме. |

Команды, связанные с БД и приложением, появятся по мере выполнения этапа 1.

## Учётные записи MySQL

`npm run db:accounts` безопасно выполняется повторно: он создаёт или обновляет три служебные учётные записи. Пароли берутся только из локального `.env` и не попадают в репозиторий.

| Учётная запись | Права | Область |
| --- | --- | --- |
| `sqlm_app` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` | `sqlmaster.*` |
| `sqlm_ro` | `SELECT` | схемы `ds_*` |
| `sqlm_prov` | DDL, DML, `GRANT OPTION` | схемы `ds_*` и `sbx_*`; отдельно — глобальное, непередаваемое `CREATE USER` |
