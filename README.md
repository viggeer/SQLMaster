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
| `npm run dev` | Запустить backend в режиме разработки. |
| `npm run dev:frontend` | Запустить frontend-прототип на `http://127.0.0.1:5173`. |
| `npm run build` | Собрать frontend. |
| `npm start` | Запустить приложение в production-режиме. |

## Frontend (задачи 4.1–4.2)

Frontend запускается отдельно от backend. Сначала подготовьте БД и запустите backend, затем во втором окне PowerShell запустите Vite:

```powershell
npm run dev
# В другом окне PowerShell:
npm run dev:frontend
```

Откройте `http://127.0.0.1:5173`. Vite проксирует `/api` на backend `http://localhost:3000`. Главная, регистрация и вход подключены к API; остальные учебные страницы до следующих задач этапа 4 ещё используют mock-данные. Утверждённые визуальные правила, маршруты, адаптивность и границы последующей реализации описаны в `docs/DESIGN_SYSTEM.md`.

## Учётные записи MySQL

`npm run db:accounts` безопасно выполняется повторно: он создаёт или обновляет три служебные учётные записи. Пароли берутся только из локального `.env` и не попадают в репозиторий. Права на конкретную песочницу выдаёт отдельный ограниченный root-скрипт; Express и будущий `SandboxManager` не используют root-подключение.

| Учётная запись | Права | Область |
| --- | --- | --- |
| `sqlm_app` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` | `sqlmaster.*` |
| `sqlm_ro` | `SELECT` | схемы `ds_*` |
| `sqlm_prov` | DDL и DML, `CREATE USER` | схемы `ds_*` и `sbx_*`; без `GRANT OPTION` и без доступа к `sqlmaster` |
| `sandbox-grant` | `GRANT SELECT`, `INSERT`, `UPDATE`, `DELETE` | одна вычисленная схема `sbx_<userId>_<datasetId>`; отдельный ограниченный root-скрипт |
