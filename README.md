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
npm run seed:course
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
| `npm run test:load` | Проверить время API, SQL-лимит и 50 одновременных запросов. |
| `npm run lint` | Проверить стиль кода. |
| `npm run dev` | Запустить backend в режиме разработки. |
| `npm run dev:frontend` | Запустить Vite frontend на `http://127.0.0.1:5173`. |
| `npm run build` | Собрать frontend. |
| `npm start` | Запустить приложение в production-режиме. |

## Запуск

Для разработки сначала подготовьте БД и запустите backend, затем во втором окне PowerShell — Vite:

```powershell
npm run dev
# В другом окне PowerShell:
npm run dev:frontend
```

Откройте `http://127.0.0.1:5173`. Vite проксирует `/api` на backend `http://localhost:3000`.

Для production-сборки Express раздаёт собранный frontend и API с одного адреса:

```powershell
npm run build
$env:NODE_ENV = 'production'
npm start
```

Откройте `http://127.0.0.1:3000`.

## Резервное копирование

`npm run db:backup` создаёт файл `backups/sqlmaster-<timestamp>.sql`; каталог не попадает в Git. Утилита `mysqldump` должна быть доступна в `PATH`. Если MySQL установлен, но его каталог `bin` не добавлен в `PATH`, укажите путь только для текущего окна PowerShell:

```powershell
$env:MYSQLDUMP_PATH = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe'
npm run db:backup
```

## Учётные записи MySQL

`npm run db:accounts` безопасно выполняется повторно: он создаёт или обновляет три служебные учётные записи. Пароли берутся только из локального `.env` и не попадают в репозиторий. Права на конкретную песочницу выдаёт отдельный ограниченный root-скрипт; Express и будущий `SandboxManager` не используют root-подключение.

| Учётная запись | Права | Область |
| --- | --- | --- |
| `sqlm_app` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` | `sqlmaster.*` |
| `sqlm_ro` | `SELECT` | схемы `ds_*` |
| `sqlm_prov` | DDL и DML, `CREATE USER` | схемы `ds_*` и `sbx_*`; без `GRANT OPTION` и без доступа к `sqlmaster` |
| `sandbox-grant` | `GRANT SELECT`, `INSERT`, `UPDATE`, `DELETE` | одна вычисленная схема `sbx_<userId>_<datasetId>`; отдельный root-скрипт |
