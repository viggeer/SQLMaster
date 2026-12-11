# ARCHITECTURE — SQLMaster

Версия 1.2 (окружение: Windows, Node.js 22). Согласован с `PROJECT_SPEC.md` (ФТ/НФТ/UC/P/D); этапы разработки — `DEVELOPMENT_PLAN.md`. Кода здесь нет: описаны решения, алгоритмы и структуры. Диаграммы Mermaid — исходники схем.

---

## 1. Принципы
1. Простота: один сервер Node.js, одна СУБД MySQL 8.0, SPA на React. Никаких очередей, кэшей, микросервисов.
2. Безопасность выполнения чужого SQL обеспечивают **права СУБД**, а не фильтрация текста. Фильтр — дополнительный слой и источник понятных сообщений.
3. Данные приложения и данные для обучения физически разделены (разные схемы и учётные записи).
4. Всё, что можно вычислить из первичных данных, не хранится (прогресс).
5. Всё описанное здесь должно совпадать с кодом; расхождения устраняются сразу — правкой документа или кода.

## 2. Общая архитектура

```mermaid
flowchart LR
  B["Браузер: React SPA"] -->|"HTTP JSON, cookie JWT"| A["Express API"]
  subgraph N["Node.js процесс"]
    A --> MW["Middleware: auth, rate limit, validation"]
    MW --> C["Controllers"]
    C --> S["Services"]
    S --> M["Sequelize models"]
  end
  M -->|"sqlm_app"| DB[("sqlmaster")]
  S -->|"sqlm_ro (SELECT)"| DS[("ds_shop, ...")]
  S -->|"sbx_N (DML)"| SB[("sbx_N_M, ...")]
  S -->|"sqlm_prov (DDL)"| DS
  S -->|"sqlm_prov (DDL)"| SB
```

Паттерн: клиент-сервер, три уровня (представление / логика / данные). На сервере MVC в расширенном виде: Routes → Controllers (тонкие, только HTTP) → Services (бизнес-логика) → Models (Sequelize). «Представление» — React-клиент.

### 2.1 Стек и обоснование
| Компонент | Выбор | Почему |
|---|---|---|
| Frontend | React, React Router, Axios, CSS Modules | зафиксировано в [КР2]; SPA с несколькими ролями |
| Сборка frontend | Vite | быстрый dev-сервер, замена устаревшему CRA; прокси `/api` убирает CORS |
| Редактор SQL | CodeMirror 6 (`@codemirror/lang-sql`) | подсветка синтаксиса (ФТ-3.3), лёгкий |
| Markdown | `react-markdown` | безопасный рендер материалов без сырого HTML; свой рендерер для блоков `sql demo` |
| Backend | Node.js 22 (на машине 22.x), Express | [КР2]; версия определена окружением |
| ORM | Sequelize + `mysql2` | [КР2]; только для БД `sqlmaster` |
| SQL пользователей | `mysql2` напрямую | нужен полный контроль над соединением, сессионными переменными, транзакцией |
| Пароли | `bcrypt` (если нативная сборка на Windows не удалась — `bcryptjs`, API совместим) | ФТ-1.4 |
| Сессия | `jsonwebtoken`, `cookie-parser` | [КР2]: JWT; в httpOnly-cookie вместо `localStorage` (защита от XSS) |
| Валидация входа | `zod` | единый декларативный способ описать тела запросов |
| Лимиты частоты | `express-rate-limit` (память процесса) | защита входа и выполнения SQL |
| Логи | `pino` | структурированный журнал в файл и консоль |
| Тесты | Jest + Supertest | модульные и API-тесты ключевых алгоритмов |
| API-документация | таблица в §7 | НФТ-5 |

### 2.2 Структура репозитория
```
sqlmaster/
  backend/src/{config, routes, controllers, services, models, middleware, utils}
  backend/tests/
  frontend/src/{pages, components, api, context, styles}
  db/schema.sql                 # источник истины по структуре sqlmaster
  db/datasets/shop.sql          # init-скрипт набора данных
  db/accounts.sql.template      # учётные записи и права MySQL (шаблон)
  scripts/                      # CLI: db:accounts, db:schema, datasets:apply, seed:admin, seed:course
  content/                      # курс: course.json + *.md материалов
  docs/                         # PROJECT_SPEC.md, ARCHITECTURE.md, DEVELOPMENT_PLAN.md
  CLAUDE.md                     # инструкции для Claude Code (в корне)
```
Модули backend: `auth`, `users`, `content` (темы/материалы/поиск), `datasets`, `tasks`, `sql` (guard, executor, sandbox manager, comparator), `progress`, `admin`. Модули frontend: соответствуют страницам P-01…P-14; общий Axios-клиент обращается к `/api` с cookie, а `AuthContext` восстанавливает сессию через `/users/me` и используется защищёнными маршрутами.

## 3. Развёртывание (локально, D-11)
Один компьютер (Windows 10/11): MySQL 8.0 (служба Windows), Node.js 22 (backend, порт 3000), Vite dev-сервер (5173, прокси на 3000). Скрипты проекта — на Node.js, без bash; пути через `path`; переводы строк — LF (`.gitattributes`). Продакшн-вариант: `vite build`, статика отдаётся Express. Конфигурация — `.env` (строки подключения четырёх учётных записей, `JWT_SECRET`, `SANDBOX_SECRET`, лимиты). Для локальных хостов MySQL (`localhost`, `127.0.0.1`, `::1`) соединения могут включать `allowPublicKeyRetrieval` для `caching_sha2_password`; для удалённых хостов этот параметр выключен. Первичная настройка (npm-скрипты): `db:accounts` (учётные записи и права, выполняется под административной учётной записью MySQL) → `db:schema` → `datasets:apply shop` → `seed:admin` (логин/пароль администратора из `.env`) → `seed:course`. Адрес сервера и хост учётных записей (`DB_HOST`, `DB_ACCOUNT_HOST`, по умолчанию `localhost`) задаются в `.env`. Docker не обязателен.

Резервное копирование: `npm run db:backup` (`mysqldump sqlmaster`, запуск по расписанию — Планировщик заданий Windows); схемы `ds_*` восстанавливаются из `datasets.init_script`, `sbx_*` — одноразовые, не копируются.

## 4. Подсистема выполнения SQL

### 4.1 Три контура
| Контур | Для чего | Схема | Учётная запись MySQL | Операторы | Что может записать |
|---|---|---|---|---|---|
| `readonly` | запуск и проверка заданий; `SELECT`-демо; демо гостя | `ds_<code>` (одна на набор данных) | `sqlm_ro` — только `SELECT` на `` `ds\_%`.* `` | `SELECT`, `WITH` | ничего |
| `sandbox` | песочница; не-`SELECT` демо (только для вошедших) | `sbx_<userId>_<datasetId>` (копия набора на пользователя) | `sbx_<userId>` — `SELECT, INSERT, UPDATE, DELETE` только на **свои** схемы | + `INSERT`, `UPDATE`, `DELETE` | только свои данные |
| `provisioning` | создание/пересоздание `ds_*`, `sbx_*`, учётных записей, применение `init_script` | оба типа | `sqlm_prov` — DDL на `ds\_%`/`sbx\_%`, `CREATE USER`; **без доступа к `sqlmaster`** | DDL из `init_script` | только служебные схемы |
| `sandbox-grant` | выдача прав готовой песочницы | одна конкретная `sbx_<userId>_<datasetId>` | отдельный ограниченный root-CLI, запускаемый дочерним процессом | только фиксированный `GRANT SELECT, INSERT, UPDATE, DELETE` для вычисленных числовых идентификаторов | только права на одну песочницу |

Дополнительно: приложение подключается к `sqlmaster` учётной записью `sqlm_app` (`SELECT, INSERT, UPDATE, DELETE` только на `sqlmaster`). Ни одна учётная запись контуров `readonly`/`sandbox` не видит `sqlmaster`.

**Общая схема для заданий (D-15, подтверждено).** Запросы заданий и `SELECT`-демо выполняются в одной общей схеме `ds_<code>`, копий на пользователя нет. Обоснование: запрос задания — только `SELECT`, а учётная запись `sqlm_ro` не имеет права записи, поэтому изменить данные физически невозможно; отдельная копия не прибавила бы изоляции, но потребовала бы создавать и хранить схемы для каждого пользователя. Пользовательские изменения (D-14) происходят только в песочнице и не затрагивают ни задания, ни других пользователей. Чтобы общая схема оставалась неизменной, действуют шесть независимых барьеров: (1) у `sqlm_ro` только `SELECT`; (2) нет `CREATE TEMPORARY`, `FILE`, `LOCK TABLES`, а блокирующее чтение (`FOR UPDATE`, `FOR SHARE`) требует прав на запись, которых нет; (3) сеанс контура выполняется в `START TRANSACTION READ ONLY`; (4) `SqlGuard` пропускает только `SELECT`/`WITH`; (5) схема `ds_<code>` пересоздаётся только учётной записью `sqlm_prov` и только по команде администратора; (6) автотест проверяет неизменность данных (`CHECKSUM TABLE` до и после серии атакующих запросов). Остаточные риски — §4.5.

Имена схем и пользователей MySQL формируются сервером из числовых идентификаторов; текст пользователя в них не попадает. Пароль учётной записи `sbx_<userId>` вычисляется как `HMAC-SHA256(SANDBOX_SECRET, userId)` — хранить не нужно. Права на конкретную песочницу выдаёт отдельный ограниченный root-CLI: `SandboxManager` запускает его как дочерний процесс и передаёт только положительные числовые `userId` и `datasetId`. CLI сам читает root-конфигурацию из `.env`; секреты не передаются через аргументы процесса или окружение дочернего процесса. Он сам строит имя `sbx_<userId>_<datasetId>` и выполняет только фиксированный `GRANT SELECT, INSERT, UPDATE, DELETE`. Этот CLI не импортируется Express, `SandboxManager` или пользовательскими SQL-контурами; root-конфигурация остаётся доступна лишь процессам `scripts/`.

### 4.2 Эшелоны защиты
| Уровень | Мера |
|---|---|
| 1. Права СУБД | см. таблицу 4.1; нет `FILE`, `CREATE TEMPORARY`, `PROCESS`, `SUPER`; чужие схемы недоступны даже при обращении по полному имени |
| 2. Фильтр SQL (`SqlGuard`) | одна инструкция; первое ключевое слово из разрешённого набора контура; запрет `INTO` в запросе (`OUTFILE`, `DUMPFILE`, переменные), `LOAD_FILE`, `SLEEP`, `BENCHMARK`, `GET_LOCK`, `RELEASE_LOCK`, `IS_FREE_LOCK`, `FOR UPDATE`, `FOR SHARE`, `LOCK IN SHARE MODE`; запрет чтения системных переменных (`@@…`) и обращений к схемам `mysql`, `performance_schema`, `sys`; длина ≤ 5000 символов. Токенизатор учитывает кавычки и комментарии |
| 3. Лимиты сеанса | ограничения СУБД и приложения по времени, строкам, памяти, сложности соединений — §4.3 |
| 4. Лимиты записи (sandbox) | DML в транзакции с откатом при превышении лимитов — §4.3 |
| 5. Приложение | ограничение частоты (30 выполнений/мин на пользователя, 20/мин на IP для гостя); не более одного выполняемого запроса на пользователя; JWT + проверка блокировки; сообщения об ошибках СУБД очищаются от внутренних сведений (пути, хосты) |
| 6. Журнал | ошибки выполнения и срабатывания лимитов пишутся в журнал |

Соединения: для `readonly` — небольшой пул (10); для `sandbox` — короткоживущее соединение на запрос; для `provisioning` — отдельное соединение на операцию, `multipleStatements` включён только здесь и только для `init_script`.

### 4.3 Лимиты (D-18)
Значения настраиваются в `.env`; перечисленные по умолчанию подтверждены заказчиком (помечены ✔), остальные добавлены для защиты от тяжёлых запросов **(+)**.

| Параметр | Значение | Как обеспечивается |
|---|---|---|
| ✔ Время одного запроса | 3 с (`MAX_QUERY_TIME_MS=3000`) | сессионная `max_execution_time = 3000` (действует для `SELECT`) + сторожевой таймер приложения 3,5 с с уничтожением соединения (для DML и прочего) |
| ✔ Строк в результате | 1000 (`MAX_RESULT_ROWS`) | `sql_select_limit = 1001`; пришло 1001 → результат усечён до 1000 с пометкой `truncated`; при проверке задания усечение считается ошибкой («слишком много строк») |
| ✔ Затронуто строк (DML) | 5000 (`MAX_AFFECTED_ROWS`) | сравнение `affectedRows` до `COMMIT`; превышение → `ROLLBACK` |
| ✔ Размер песочницы | 10 МБ (`MAX_SANDBOX_BYTES`) | два механизма: (а) оценка `data_length + index_length` из `information_schema.TABLES` при `information_schema_stats_expiry = 0` — проверяется перед DML и после `COMMIT`, при превышении новые DML отклоняются; (б) точный предел `MAX_SANDBOX_ROWS = 30 000` строк суммарно по таблицам (`COUNT(*)` в транзакции до `COMMIT`). Оценка из `information_schema` приблизительна, поэтому (б) делает предел жёстким |
| (+) Длина SQL | 5000 символов (`MAX_SQL_LENGTH`) | `SqlGuard` |
| (+) Сложность соединений | `max_join_size = 1 000 000` при `sql_big_selects = 0` | отклоняются запросы с заведомо огромным числом комбинаций (например, декартово произведение больших таблиц) |
| (+) Размер ответа | ≤ 1 МБ в сериализованном виде | проверка после чтения строк; превышение → ошибка |
| (+) Временные таблицы | `tmp_table_size = max_heap_table_size = 16M` | сессионные переменные |
| (+) Рекурсия `WITH RECURSIVE` | `cte_max_recursion_depth = 1000` | сессионная переменная |
| (+) `GROUP_CONCAT` | `group_concat_max_len = 4096` | сессионная переменная |
| (+) Read-only | `START TRANSACTION READ ONLY` в контуре `readonly` | дополнительный барьер к правам |
| (+) Параллелизм | 1 выполняемый запрос на пользователя (иначе HTTP 429); пул `readonly` — 10 соединений; `MAX_USER_CONNECTIONS 2` у `sbx_*` | мьютекс пользователя; настройка пула; параметр учётной записи |
| (+) Частота | 30 выполнений/мин на пользователя; 20/мин на IP для гостя; 10 попыток входа за 15 мин на IP | `express-rate-limit` |

Сообщения при превышении лимитов — на русском, без технических деталей СУБД («Запрос выполняется дольше 3 секунд», «Результат больше 1000 строк», «Изменено слишком много строк (максимум 5000)», «Достигнут предел размера песочницы — нажмите «Сбросить»»).

### 4.4 Жизненный цикл песочницы
1. Пользователь открывает песочницу или запускает не-`SELECT` демо для набора данных D.
2. `SandboxManager` ищет запись в `sandboxes (user_id, D)`. Если нет — блокирует операцию мьютексом на пользователя (один процесс Node), создаёт учётную запись `sbx_<userId>` (`IF NOT EXISTS`), схему `sbx_<userId>_<D>`, выполняет `init_script` через `sqlm_prov`, запускает root-CLI с числовыми идентификаторами для выдачи прав и затем добавляет запись. `SandboxManager` не создаёт root-подключение и не читает root-конфигурацию.
3. Выполнение запроса — контур `sandbox`.
4. «Сбросить» — `DROP SCHEMA` + шаг 2 без создания записи.
5. При повторном применении набора данных (админ) все его песочницы удаляются и создаются заново при следующем обращении.
6. Блокировка пользователя схемы не трогает. Удаление пользователей в MVP не предусмотрено.

### 4.5 Ограничения и остаточные риски общей схемы
**Гарантируется:** данные `ds_<code>` не могут быть изменены, удалены или заблокированы пользовательскими запросами; пользователь не видит `sqlmaster` и чужие песочницы.

**Остаточные риски и допущения:**
1. Общий пул `readonly`: тяжёлый запрос занимает соединение до 3,5 с. Смягчается лимитами, ограничением «один запрос на пользователя» и частотой запросов. Для учебной нагрузки допустимо.
2. Ресурсы сервера MySQL не изолированы на уровне ОС (нет cgroup/квот на процессы). При росте нагрузки — вынести `ds_*` и песочницы на отдельный сервер MySQL.
3. Данные общей схемы видны всем пользователям; набор данных должен быть синтетическим и не содержать персональных данных (`shop` генерируется вручную).
4. `information_schema` показывает метаданные доступных схем (имена `ds_*`); это не считается секретом.
5. Лимит размера песочницы: оценка по `information_schema` приблизительна, жёсткую границу даёт лимит строк (§4.3).
6. Мьютекс пользователя и подготовка песочницы рассчитаны на один процесс Node. При запуске нескольких процессов потребуется блокировка на стороне СУБД (`GET_LOCK` из контура `provisioning`).

## 5. База данных

### 5.1 Таблицы `sqlmaster` (MySQL 8.0, InnoDB, utf8mb4)
**users:** `id` PK; `username` VARCHAR(50) UQ; `email` VARCHAR(100) UQ (хранится в нижнем регистре); `password_hash` VARCHAR(255); `role` ENUM(`student`,`admin`) default `student`; `is_blocked` TINYINT(1) default 0; `created_at`; `updated_at`; `last_login_at` NULL.

**topics:** `id` PK; `title` VARCHAR(100); `description` TEXT; `order_index` INT; `is_published` TINYINT(1) default 1.

**datasets:** `id` PK; `code` VARCHAR(30) UQ (`^[a-z][a-z0-9_]{1,29}$`); `title` VARCHAR(100); `description` TEXT; `init_script` MEDIUMTEXT; `created_at`; `updated_at`.

**theory_materials:** `id` PK; `topic_id` FK→topics; `dataset_id` FK→datasets NULL (набор для демо-блоков); `title` VARCHAR(200); `content` TEXT (Markdown); `order_index` INT; `is_demo` TINYINT(1) default 0; `is_published` TINYINT(1) default 1; `created_at`; `updated_at`.

**tasks:** `id` PK; `topic_id` FK→topics; `dataset_id` FK→datasets NOT NULL; `title` VARCHAR(200); `description` TEXT; `difficulty` ENUM(`beginner`,`intermediate`,`advanced`); `reference_query` TEXT NOT NULL; `is_order_significant` TINYINT(1) default 0; `order_index` INT; `is_published` TINYINT(1) default 1; `created_at`; `updated_at`.

**task_hints:** `id` PK; `task_id` FK→tasks; `step` TINYINT UNSIGNED (1–3); `content` TEXT; UQ(`task_id`,`step`). Подсказки возвращаются в порядке шага; их открытие — локальное состояние интерфейса и не влияет на попытки или прогресс.

**submissions:** `id` PK; `user_id` FK→users; `task_id` FK→tasks; `code` TEXT; `status` ENUM(`correct`,`incorrect`,`error`); `feedback` TEXT NULL; `execution_time_ms` INT UNSIGNED NULL; `submitted_at`.

**sandboxes:** `id` PK; `user_id` FK→users; `dataset_id` FK→datasets; `schema_name` VARCHAR(64) UQ; `created_at`; UQ(`user_id`,`dataset_id`).

### 5.2 Связи и правила удаления
| Связь | ON DELETE | Комментарий |
|---|---|---|
| users → submissions | CASCADE | удаление пользователей в UI нет; правило оставлено из [П] |
| users → sandboxes | CASCADE | службы заранее удаляют схемы |
| topics → theory_materials | CASCADE | материалы — только контент |
| topics → tasks | RESTRICT | защита истории попыток; для скрытия — `is_published` |
| tasks → task_hints | CASCADE | подсказки существуют только вместе с заданием |
| datasets → tasks | RESTRICT | |
| datasets → theory_materials | RESTRICT | |
| datasets → sandboxes | CASCADE | схемы удаляются сервисом |
| tasks → submissions | RESTRICT | [П] |

Индексы: `users(username)`, `users(email)` — уникальные; `theory_materials(topic_id, order_index)`; `tasks(topic_id, order_index)`; `tasks(difficulty)`; `task_hints(task_id, step)` — уникальный; `submissions(user_id, submitted_at)`; `submissions(task_id)`; `submissions(user_id, task_id, status)`; `sandboxes(user_id, dataset_id)`, `sandboxes(schema_name)`.

### 5.3 Изменения относительно [П]/[КР2]
| Таблица | Изменение | Причина |
|---|---|---|
| users | + `is_blocked`, `updated_at`, `last_login_at` | ФТ-1.6, ФТ-1.3, ФТ-6.1/6.3 |
| topics | + `is_published` | D-17 |
| theory_materials | + `dataset_id`, `is_demo`, `is_published`, `updated_at` | D-08, D-05, D-17 |
| tasks | − `expected_result`, − `database_schema`; + `dataset_id`, `reference_query`, `is_order_significant`, `order_index`, `is_published`, `updated_at` | D-03; противоречия 6–7 |
| task_hints | **новая** | D-21: до трёх прогрессивных подсказок на задание |
| submissions | `status`: `pending` → `error`; + `execution_time_ms` | противоречия 3, 8 |
| progress | **удалена** | D-13 |
| datasets, sandboxes | **новые** | D-02, D-12 |
| FK topics→tasks | CASCADE → RESTRICT | противоречие 9 |

### 5.4 ER-диаграмма
```mermaid
erDiagram
  USERS ||--o{ SUBMISSIONS : makes
  USERS ||--o{ SANDBOXES : owns
  TOPICS ||--o{ THEORY_MATERIALS : contains
  TOPICS ||--o{ TASKS : contains
  DATASETS ||--o{ TASKS : "data for"
  DATASETS ||--o{ SANDBOXES : "template of"
  DATASETS |o--o{ THEORY_MATERIALS : "demo data"
  TASKS ||--o{ TASK_HINTS : guides
  TASKS ||--o{ SUBMISSIONS : receives
  USERS { int id PK
    string username UK
    string email UK
    string password_hash
    enum role
    bool is_blocked }
  TOPICS { int id PK
    string title
    int order_index
    bool is_published }
  DATASETS { int id PK
    string code UK
    text init_script }
  THEORY_MATERIALS { int id PK
    int topic_id FK
    int dataset_id FK
    bool is_demo
    text content }
  TASKS { int id PK
    int topic_id FK
    int dataset_id FK
    enum difficulty
    text reference_query
    bool is_order_significant }
  TASK_HINTS { int id PK
    int task_id FK
    int step
    text content }
  SUBMISSIONS { int id PK
    int user_id FK
    int task_id FK
    enum status
    text code }
  SANDBOXES { int id PK
    int user_id FK
    int dataset_id FK
    string schema_name UK }
```

### 5.5 Набор данных `shop`
Интернет-магазин. InnoDB, utf8mb4, данные на русском языке, значения зафиксированы в `init_script` (никаких `RAND()`/`NOW()`), дата-диапазон заказов 2025-01-01…2026-06-30. Скрипт не содержит `USE` и имён схем.

| Таблица | Поля | Связи |
|---|---|---|
| `categories` | id PK; name VARCHAR(100); parent_id INT NULL | parent_id → categories.id (самосвязь); 3 корневые + 9 дочерних |
| `suppliers` | id PK; name VARCHAR(100); country VARCHAR(50); contact_email VARCHAR(100) NULL | |
| `products` | id PK; name VARCHAR(150); category_id NOT NULL; supplier_id NULL; price DECIMAL(10,2); stock INT; is_active TINYINT(1); created_at DATE | → categories, suppliers |
| `customers` | id PK; first_name; last_name; email UQ; city VARCHAR(80) NULL; birth_date DATE NULL; registered_at DATE | |
| `employees` | id PK; first_name; last_name; position VARCHAR(80); hire_date DATE; salary DECIMAL(10,2); manager_id INT NULL | manager_id → employees.id (3 уровня иерархии) |
| `orders` | id PK; customer_id NOT NULL; employee_id NULL (NULL — оформлен онлайн); order_date DATE; status ENUM(`new`,`paid`,`shipped`,`delivered`,`cancelled`) | → customers, employees |
| `order_items` | id PK; order_id; product_id; quantity INT; unit_price DECIMAL(10,2); UQ(order_id, product_id) | → orders, products |
| `reviews` | id PK; product_id; customer_id; rating TINYINT (1–5, CHECK); comment VARCHAR(500) NULL; created_at DATE; UQ(product_id, customer_id) | → products, customers |

Индексы — по всем внешним ключам. Объём: ≈ 12 / 8 / 60 / 50 / 12 / 120 / 320 / 100 строк.

```mermaid
erDiagram
  CATEGORIES ||--o{ CATEGORIES : parent
  CATEGORIES ||--o{ PRODUCTS : has
  SUPPLIERS |o--o{ PRODUCTS : supplies
  CUSTOMERS ||--o{ ORDERS : places
  EMPLOYEES |o--o{ ORDERS : processes
  EMPLOYEES |o--o{ EMPLOYEES : manages
  ORDERS ||--o{ ORDER_ITEMS : contains
  PRODUCTS ||--o{ ORDER_ITEMS : "sold in"
  PRODUCTS ||--o{ REVIEWS : "reviewed in"
  CUSTOMERS ||--o{ REVIEWS : writes
```

**Свойства данных (обязательны для набора):**
- NULL: `customers.city` (≈ 5), `customers.birth_date` (≈ 8), `products.supplier_id` (≈ 4), `orders.employee_id` (≈ 35), `reviews.comment` (≈ 40 %).
- ≥ 5 клиентов без заказов; ≥ 6 товаров без продаж; ≥ 1 дочерняя категория без товаров; у корневых категорий товаров нет.
- Заказы во всех пяти статусах, в том числе отменённые; в заказе 1–6 позиций; `quantity` 1–10.
- `order_items.unit_price` отличается от `products.price` у ≈ 15 % позиций.
- Города клиентов повторяются (≥ 8 различных, у каждого ≥ 2 клиента); есть ничьи в агрегатах.
- Цены товаров от 150 до 150 000 ₽; названия содержат повторяющиеся слова (для `LIKE`).
- Не менее 10 товаров имеют ≥ 3 отзывов; рейтинги распределены по всем значениям 1–5.
- Нет ссылок на несуществующие строки; повторное применение скрипта даёт идентичные данные.

**Матрица покрытия тем:**

| Тема курса | Конструкции | Таблицы |
|---|---|---|
| 1 `SELECT` | столбцы, `*`, псевдонимы, `DISTINCT` | products, categories, customers |
| 2 Фильтрация и сортировка | `WHERE`, `AND/OR/NOT`, `IN`, `BETWEEN`, `LIKE`, `IS NULL`, `ORDER BY`, `LIMIT/OFFSET` | products, customers, orders |
| 3 Выражения и функции | арифметика, `CASE`, `CONCAT`, `UPPER`, `LENGTH`, `SUBSTRING`, `YEAR/MONTH/DATEDIFF`, `ROUND`, `COALESCE` | products, customers, orders, employees |
| 4 Агрегаты | `COUNT/SUM/AVG/MIN/MAX`, `COUNT(DISTINCT)`, `GROUP BY`, `HAVING` | order_items, orders, reviews, products |
| 5 Соединения | `INNER/LEFT JOIN`, поиск «без связи», несколько `JOIN`, самосоединение (employees↔manager, categories↔parent) | все |
| 6 Подзапросы | скалярные, `IN`, `EXISTS/NOT EXISTS`, коррелированные, производные таблицы, `WITH`, `UNION` | все |
| 7 Изменение данных | `INSERT`, `UPDATE`, `DELETE` с учётом внешних ключей | customers, products, orders, reviews |

### 5.6 Добавление нового набора данных (D-20)
Код менять не требуется:
1. Написать `init_script` (только `CREATE TABLE`, `CREATE INDEX`, `ALTER TABLE`, `INSERT`; без `USE` и имён схем) и выбрать `code` (`^[a-z][a-z0-9_]{1,29}$`).
2. Добавить набор — через админ-страницу P-12 или `npm run datasets:apply <code>`: создаётся `ds_<code>`, запись в `datasets`; права `sqlm_ro` покрыты шаблоном `` `ds\_%`.* ``.
3. Создать задания, ссылающиеся на набор (`tasks.dataset_id`), и при необходимости материалы с демо (`theory_materials.dataset_id`).
4. Песочница для набора появляется в `/sandbox/datasets` автоматически; схема пользователя создаётся лениво при первом обращении.
Рекомендации: набор синтетический, ≤ 15 таблиц, ≤ 5000 строк в сумме (иначе создание песочницы замедляется и приближается к лимиту строк).

## 6. Классы
Модели (Sequelize) хранят данные, логика — в сервисах. Методы из диаграммы [КР2] распределены так: `User.register/login/updateProfile` → `AuthService`/`UserService`; `User.checkPermission` → middleware `requireRole`; `Task.checkSolution`, `Submission.evaluate` → `TaskCheckService`; `TheoryMaterial.search` → `ContentService`; `Progress.*` → `ProgressService` (класса-сущности `Progress` нет).

```mermaid
classDiagram
  class User { +id +username +email +role +isBlocked +lastLoginAt }
  class Topic { +id +title +orderIndex +isPublished }
  class TheoryMaterial { +id +title +content +isDemo +isPublished }
  class Dataset { +id +code +initScript }
  class Task { +id +title +difficulty +referenceQuery +isOrderSignificant }
  class TaskHint { +id +step +content }
  class Submission { +id +code +status +feedback +executionTimeMs }
  class Sandbox { +id +schemaName }
  class AuthService { +register() +login() +logout() }
  class ContentService { +listTopics() +getMaterial() +searchMaterials() }
  class SqlGuard { +validate(sql, context) }
  class SqlExecutor { +run(sql, context, schema) }
  class SandboxManager { +ensure(user, dataset) +reset() +dropAll(dataset) }
  class ResultComparator { +compare(actual, expected, ordered) }
  class TaskCheckService { +run() +submit() }
  class ProgressService { +summary(user) +history(user) }
  class AdminService { +listUsers() +setBlocked() +stats() }
  class DatasetService { +apply(dataset) +schemaOf(dataset) }
  User "1" --> "*" Submission
  User "1" --> "*" Sandbox
  Topic "1" --> "*" TheoryMaterial
  Topic "1" --> "*" Task
  Dataset "1" --> "*" Task
  Dataset "1" --> "*" Sandbox
  Task "1" --> "*" TaskHint
  Task "1" --> "*" Submission
  TaskCheckService ..> SqlGuard
  TaskCheckService ..> SqlExecutor
  TaskCheckService ..> ResultComparator
  SqlExecutor ..> SandboxManager
  DatasetService ..> SandboxManager
```

## 7. REST API
Префикс `/api`, JSON, ошибки — `{ "error": { "code", "message" } }`. Доступ: **Г** — гость, **С** — вошедший, **А** — админ.

| Метод и путь | Доступ | Назначение | ФТ |
|---|---|---|---|
| POST `/auth/register` | Г | регистрация, устанавливает cookie | 1.1 |
| POST `/auth/login` | Г | вход по email и паролю | 1.2, 1.6 |
| POST `/auth/logout` | С | выход | 1.5 |
| GET `/users/me` | С | профиль | 1.3 |
| PATCH `/users/me` | С | изменить username/email | 1.3 |
| PUT `/users/me/password` | С | сменить пароль | 1.3 |
| GET `/topics` | С | опубликованные темы с числом материалов и заданий | 2.1 |
| GET `/topics/:id` | С | тема, материалы, задания (с флагом «решено») | 2.2 |
| GET `/materials/demo` | Г | список демо-материалов | 2.5 |
| GET `/materials/:id` | Г (если `is_demo`) / С | материал, соседние материалы | 2.2, 2.5 |
| GET `/materials/search?q=` | Г (только демо) / С | поиск (`LIKE` по названию и тексту) | 2.4 |
| POST `/materials/:id/run` | Г (`SELECT`) / С | запуск демо: `SELECT` → `readonly`, иначе → `sandbox` | 2.3 |
| GET `/tasks?topicId&difficulty&status` | С | список заданий | 3.7 |
| GET `/tasks/:id` | С | условие, схема набора, ожидаемый результат, упорядоченные подсказки | 3.2, 3.8 |
| POST `/tasks/:id/run` | С | выполнить без записи | 3.4 |
| POST `/tasks/:id/submit` | С | проверить, записать попытку | 3.5, 3.6 |
| GET `/datasets/:id/schema` | Г (только если набор связан с опубликованным демо-материалом) / С | схема набора данных | 4.3 |
| GET `/sandbox/datasets` | С | наборы данных для песочницы | 4.1 |
| POST `/sandbox/:datasetId/run` | С | выполнить в песочнице | 4.1, 4.2, 4.4 |
| POST `/sandbox/:datasetId/reset` | С | сбросить песочницу | 4.5 |
| GET `/progress` | С | решено/всего, % по темам и уровням | 5.1–5.3 |
| GET `/submissions?taskId&page` | С | история своих попыток | 5.4 |
| GET `/submissions/:id` | С (своя) | код и обратная связь | 5.4 |
| GET `/admin/users?q&page` | А | список пользователей | 6.1 |
| PATCH `/admin/users/:id/block` | А | блокировка/разблокировка | 6.2 |
| GET `/admin/stats` | А | статистика | 6.3 |
| GET/POST/PUT/DELETE `/admin/topics[/:id]` | А | темы | 6.4 |
| GET/POST/PUT/DELETE `/admin/materials[/:id]` | А | материалы | 6.4 |
| GET/POST/PUT/DELETE `/admin/tasks[/:id]` | А | задания и их подсказки; при сохранении проверка эталона | 6.4, 6.5 |
| GET/POST/PUT/DELETE `/admin/datasets[/:id]` | А | наборы данных | 6.4 |
| POST `/admin/datasets/:id/apply` | А | (пере)создать `ds_<code>`, сбросить песочницы, перепроверить эталоны | 6.4 |
| GET `/health` | Г | состояние сервера и БД | НФТ-5 |

Формат результата выполнения: `{ columns:[{name,type}], rows:[[...]], rowCount, truncated, affectedRows, executionTimeMs }` (строки передаются массивами, чтобы поддерживать одинаковые имена столбцов).

## 8. Ключевые алгоритмы

**A-01. Регистрация и вход.** Регистрация: проверка `zod` → нормализация email → проверка уникальности → bcrypt → запись → JWT `{sub, role}` в httpOnly-cookie (`SameSite=Lax`, 24 ч). Вход: поиск по email → `is_blocked`? → bcrypt-сравнение → `last_login_at` → JWT. Сообщения об ошибке не раскрывают, что именно неверно. Каждый защищённый запрос: проверка JWT → загрузка пользователя по `sub` → `is_blocked`? → роль берётся из БД.

**A-02. Проверка SQL (`SqlGuard`).** (1) длина; (2) токенизация с учётом строк, идентификаторов в обратных кавычках и комментариев; (3) несколько инструкций → отказ (допустима одна завершающая `;`); (4) первое ключевое слово ∈ набору контура (`readonly`: `SELECT`, `WITH`, `(`; `sandbox`: + `INSERT`, `UPDATE`, `DELETE`); (5) запрещённые конструкции; (6) возврат понятной причины отказа. Решающая защита остаётся на правах СУБД.

**A-03. Выполнение (`SqlExecutor`).**
1. Определить учётную запись и схему по контуру. Для `sandbox` занять мьютекс пользователя (занято → HTTP 429).
2. Открыть соединение; задать сессионные ограничения §4.3: `max_execution_time`, `sql_big_selects`/`max_join_size`, `sql_select_limit`, `tmp_table_size`, `max_heap_table_size`, `group_concat_max_len`, `cte_max_recursion_depth`, `information_schema_stats_expiry = 0`.
3. `readonly`: `START TRANSACTION READ ONLY`. `sandbox`, DML: оценка размера песочницы (≥ лимита → отказ), затем `START TRANSACTION`.
4. Выполнить запрос под сторожевым таймером 3,5 с (по истечении — `destroy()` соединения, ошибка «время выполнения превышено»).
5. DML: `affectedRows` ≤ 5000 и суммарное число строк (`COUNT(*)` по таблицам схемы) ≤ 30 000, иначе `ROLLBACK` и ошибка; иначе `COMMIT`.
6. Сформировать результат (строки массивами): 1001 строка → усечь до 1000 и пометить `truncated`; сериализованный размер > 1 МБ → ошибка.
7. `readonly`: завершить транзакцию (`ROLLBACK`); вернуть/закрыть соединение; освободить мьютекс; записать в журнал контур, пользователя, статус, время и начало запроса (до 200 символов).

**A-04. Подготовка песочницы** — §4.4.

**A-05. Сравнение результатов (`ResultComparator`).** Входы: результат пользователя, результат эталона, флаг порядка.
1. Если любой из результатов усечён → `error` («слишком много строк»).
2. Число столбцов различается → `incorrect`: «ожидалось N столбцов, получено M». Имена столбцов не сравниваются (допустимы любые псевдонимы), порядок столбцов значим.
3. Число строк различается → `incorrect`: «ожидалось X строк, получено Y».
4. Нормализация значений: `NULL` — отдельный маркер; числа (по типу столбца или значению) приводятся к числу с точностью до 6 знаков; даты — ISO-строка; прочее — строка как есть.
5. Если `is_order_significant = 0` — строки сортируются как мультимножество; иначе сравниваются позиционно.
6. Совпало → `correct`; иначе `incorrect`: «данные не совпадают с ожидаемым результатом». Эталонные строки пользователю не показываются.

**A-06. Проверка задания.**
```mermaid
sequenceDiagram
  participant U as Студент
  participant API as TaskCheckService
  participant G as SqlGuard
  participant E as SqlExecutor
  participant DS as ds_shop (sqlm_ro)
  participant C as ResultComparator
  participant DB as sqlmaster
  U->>API: POST /tasks/:id/submit {sql}
  API->>DB: загрузить задание (опубликовано?)
  API->>G: validate(sql, readonly)
  G-->>API: ok / отказ
  API->>E: run(sql)
  E->>DS: запрос пользователя
  API->>E: run(reference_query)
  E->>DS: эталонный запрос
  API->>C: compare(actual, expected, ordered)
  C-->>API: correct / incorrect + отзыв
  API->>DB: INSERT submissions
  API-->>U: статус, отзыв, результат
```
Ошибка валидации или выполнения → попытка записывается со статусом `error` и текстом ошибки.

**A-07. Расчёт прогресса.** «Решено» — существует `submissions` со статусом `correct` для пары (пользователь, задание). По темам и уровням: число решённых опубликованных заданий / число опубликованных заданий группы; общий итог и число попыток — агрегаты по `submissions`. Темы без заданий в расчёт процентов не входят.

**A-08. Применение набора данных.** Проверка `init_script` (допустимы только `CREATE TABLE`, `CREATE INDEX`, `ALTER TABLE`, `INSERT`; без `USE` и `CREATE DATABASE`) → `DROP/CREATE SCHEMA ds_<code>` → выполнение скрипта → выдача `SELECT` для `sqlm_ro` (покрыта шаблоном) → удаление песочниц набора → выполнение `reference_query` всех его заданий; провалившиеся помечаются в ответе администратору.

**A-09. Сохранение задания.** Валидация полей и от одной до трёх непустых подсказок с уникальными шагами 1–3 → `SqlGuard` для эталона (контур `readonly`) → выполнение → ошибка/пустой столбец → отказ; успех → сохранение задания и подсказок, возврат предпросмотра результата.

## 9. Безопасность: угрозы и меры
| Угроза | Мера |
|---|---|
| SQL-инъекция в данные приложения | Sequelize (параметризация); пользовательский SQL уходит только в изолированные схемы |
| Доступ к `sqlmaster` из пользовательского SQL | учётные записи контуров не имеют прав на `sqlmaster` |
| Чтение чужой песочницы по полному имени (`sbx_2_1.t`) | права `sbx_<id>` выданы только на свою схему |
| Запись в данные заданий | `sqlm_ro` только `SELECT` |
| Чтение файлов, `OUTFILE` | нет `FILE`; фильтр |
| Бесконечные/тяжёлые запросы | `max_execution_time`, `max_join_size`, жёсткий таймаут, ограничение частоты |
| Разрастание песочницы | лимиты затронутых строк и размера схемы; сброс |
| Подбор пароля | bcrypt, ограничение 10 попыток/15 мин на IP |
| Кража токена (XSS) | httpOnly-cookie; Markdown без сырого HTML |
| CSRF | `SameSite=Lax`, JSON-запросы, один origin через прокси |
| Повышение роли | роль читается из БД на каждом запросе; `requireRole` |
| Вредоносный `init_script` админа | белый список операторов; `sqlm_prov` не имеет доступа к `sqlmaster` |

## 10. Журналирование и наблюдаемость
`pino`: запросы (метод, путь, статус, время), ошибки с трассировкой, события безопасности (неудачные входы, срабатывания лимитов и фильтра). Файлы ротируются внешними средствами. `/api/health` — «жив» и проверка соединения с БД. Метрики использования — `/admin/stats`.

## 11. Тестирование
Автоматические (Jest/Supertest): `SqlGuard` (разрешённые/запрещённые запросы, кавычки, комментарии), `ResultComparator` (порядок, `NULL`, числа, псевдонимы), `ProgressService`, прогрессивные подсказки заданий (1–3 шага, уникальность, порядок выдачи, отсутствие влияния на попытки и прогресс), регистрация/вход/блокировка, права доступа по ролям, ограничения контуров (попытка записи из `readonly` в любой форме — `INSERT/UPDATE/DELETE/TRUNCATE/DROP/CREATE`, `SELECT … INTO`, блокирующее чтение; доступ к `sqlmaster` и чужой схеме; каждый из лимитов §4.3; неизменность `ds_shop` после серии атакующих запросов — `CHECKSUM TABLE` до и после), а также проверки набора `shop` (§5.5): объём, свойства данных, повторное применение даёт те же данные. Контрольные запросы для тем 1–6 исполняются под `sqlm_ro` и возвращают от 1 до 100 строк. Ручные сценарии — по UC-01…UC-15.

## 12. Соответствие требованиям
| Блок ФТ | Реализуют |
|---|---|
| 1.x Пользователи | `AuthService`, `UserService`, middleware auth; P-02, P-03, P-10 |
| 2.x Теория | `ContentService`, `/materials`, `/topics`; P-04…P-06 |
| 3.x Задания | `TaskCheckService`, `SqlGuard`, `SqlExecutor`, `ResultComparator`; P-07, P-08 |
| 4.x Песочница | `SandboxManager`, `SqlExecutor`, `DatasetService.schemaOf`; P-09 |
| 5.x Прогресс | `ProgressService`; P-10, P-04 |
| 6.x Админ | `AdminService`, `DatasetService`; P-11…P-13 |
| 7.x Интерфейс | React, CSS Modules; все страницы |
