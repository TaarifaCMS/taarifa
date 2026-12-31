# Taarifa CMS

Модульная многоязычная CMS для цифровых медиа, редакций, порталов и контент-проектов, построенная на **Node.js (Express)**, **PostgreSQL** и **EJS** по принципам **Joomla-архитектуры** (изолированные подключаемые модули, открытые контракты провайдеров и сменные темы оформления).

---

## Ключевые возможности

- **Многоязычность из коробки (`en`, `ru`, `sr`, `sr-Latn`):**
  - Единый слой переводов сущностей (`translations.repository.js`), поддержка SEF-префиксов (`/en/`, `/ru/`, `/sr/`, `/sr-latn/`), автоматическая и ручная транслитерация сербской кириллицы и латиницы.
- **Модульная архитектура без жёстких зависимостей:**
  - Ядро (`core/`) способно запускаться и работать **при полном отсутствии модулей** (`modules/`).
  - Любой модуль можно включить/отключить в `module.json` или физически удалить его папку с диска без поломки ядра и соседних модулей.
- **Каталог и менеджер расширений (`modules/extensions`):**
  - Установка модулей и тем из внешнего реестра (`TaarifaCMS/taarifa-extensions`) или из `.zip`-архивов с проверкой манифестов, защитой от Zip Slip, автоматическим исключением из `.git/info/exclude` и сбросом URL каталога до официального.
- **Joomla-подход к расширениям и контрактам:**
  - Расширяемые менеджеры ядра (`CategoryManager`, `MediaManager`, `AiManager`, `LoggerManager`, `TrashManager`) с валидацией контрактов и безопасным откатом (`fallback`) на базовую реализацию при сбое кастомного провайдера или транспорта.
  - Реестр слотов и хуков (`context.registry`): `shellData`, `adminTopbarModules`, `contentTags`.
  - Позиционные модули (`position_modules`) вместо легаси-«виджетов».
  - Сменные темы оформления (`themes/default`, `themes/editorial-clean`, дочерние темы через `fallbackTheme`) с поддержкой переопределения шаблонов модулей (Joomla Template Overrides).
- **Единое структурированное логирование и ретеншен (`core/logger` + `system-logs`):**
  - Уровни логирования (`debug`, `info`, `warn`, `error`), дочерние логгеры модулей (`context.logger.child('scope')`), сквозной `X-Request-Id` для HTTP-запросов и автоматическое маскирование секретов (`password`, `api_key`, `token`, `authorization` и др.).
  - Подключаемые транспорты хранения (`context.logger.registerTransport('elastic' | 'db' | ..., adapter)`) с безопасной изоляцией ошибок и встроенной ежедневной ротацией NDJSON-файлов (`logs/taarifa-YYYY-MM-DD.log`) с автоочисткой по сроку хранения (`log_retention_days`).
- **Contract-First OpenAPI 3.0 & TypeScript DTO:**
  - Ядро и модули описывают свои REST API-эндпоинты в `**/spec/*.openapi.yaml`.
  - Генератор `node core/spec/codegen.js` объединяет спецификации ядра и установленных модулей, валидирует запросы через `express-openapi-validator` и генерирует TypeScript-типы в `generated/`.
- **Встроенный AI-движок (`core/ai` + `ai-translator` + `ai-seo`):**
  - Поддержка OpenAI, Anthropic, Google Gemini, OpenRouter и любых OpenAI-совместимых API.
  - Фоновая очередь переводов (`ai_jobs`) с чанкингом длинного HTML, глоссарием (`ai_glossary`), учётом токенов (`ai_usage`), автопереводом вложенных опросов `[[poll:ID]]` и AI-генерацией SEO-метаданных.

---

## Структура проекта

```text
taarifa/
├── admin/                  # Базовый каркас и общие partials админ-панели
├── bin/
│   ├── www.js              # Точка входа HTTP-сервера
│   ├── cli.js              # CLI-утилиты (db:up, db:down, db:reset, admin:create)
│   ├── lint-i18n.js        # Проверка консистентности локалей
│   └── test.js             # Единый раннер unit- и интеграционных тестов
├── core/                   # Автономное ядро системы (НЕ зависит от modules/)
│   ├── ai/                 # AiManager, LLM-клиент, очередь задач, реестр провайдеров
│   ├── auth/               # Аутентификация, сессии, RBAC (admin, moderator, author, reader)
│   ├── categories/         # CategoryManager и базовый провайдер дерева категорий
│   ├── database/           # Пул PostgreSQL (db.t('table')), мигратор node-pg-migrate
│   ├── i18n/               # Загрузчик словарей и репозиторий переводов сущностей
│   ├── logger/             # LoggerManager, маскирование секретов, Console/File транспорты
│   ├── media/              # MediaManager и локальный адаптер загрузки файлов
│   ├── module-loader/      # Автообнаружение и монтирование модулей
│   ├── server/             # Express-приложение, обработка ошибок (AppError), asyncHandler
│   ├── trash/              # TrashManager и реестр провайдеров корзины
│   ├── settings/           # Глобальные настройки сайта
│   ├── spec/               # Базовая OpenAPI-спецификация ядра и codegen.js
│   ├── tests/              # Тесты ядра, страж модульности и тесты изоляции модулей
│   ├── theme-engine/       # Рендерер тем, конструктор сеток и админ-страниц модулей
│   └── utils/              # Slugify, транслитерация, шифрование секретов
├── generated/              # Автогенерируемые OpenAPI-спецификация и TypeScript DTO
├── logs/                   # Ежедневные файлы логов NDJSON (игнорируются в Git)
├── modules/                # Подключаемые функциональные модули
│   ├── ai-seo/             # AI-аудит и генерация SEO-метаданных
│   ├── ai-translator/      # AI-переводчик контента, настройки LLM и очередь задач
│   ├── articles/           # Статьи, редактор с вкладками переводов, расписание (publish_up/down), полнотекстовый поиск, RSS
│   ├── banners/            # Рекламные слоты и баннеры
│   ├── comments/           # Комментарии читателей и модерация
│   ├── extensions/         # Каталог и менеджер расширений (установка модулей и тем из реестра или ZIP)
│   ├── configurator/       # Конфигуратор позиционных модулей, пресетов (presets/) и ZIP-экспорт/импорт
│   ├── issues/             # Выпуски / номера издания
│   ├── menus/              # Многоуровневые навигационные меню
│   ├── polls/              # Опросы читателей и голосование
│   ├── stats/              # Аналитика просмотров и экспорт в CSV
│   ├── system-logs/        # Просмотр системных логов, фильтрация и политика хранения
│   └── trash/              # Единая корзина удалённых материалов с восстановлением и очисткой
├── public/                 # Публичная статика (ассеты админки, медиафайлы, vendor)
└── themes/                 # Сменные темы оформления публичной части сайта (default, editorial-clean)
```

---

## Быстрый старт

### 1. Требования
- **Node.js** `>= 20.x`
- **PostgreSQL** `>= 14.x` (или Docker Compose)

### 2. Установка и настройка окружения
```bash
npm install
cp .env.example .env
```
Заполните параметры подключения к PostgreSQL (`PG_HOST`, `PG_PORT`, `PG_DATABASE`, `PG_USER`, `PG_PASSWORD`, `DB_PREFIX=tf_`) и секреты (`SESSION_SECRET`, `APP_ENCRYPTION_KEY`) в `.env`. При необходимости поднимите PostgreSQL через Docker:
```bash
docker compose up -d
```

### 3. Применение миграций, создание администратора и генерация OpenAPI-типов
```bash
npm run cli -- db:up
npm run cli -- admin:create admin Admin12345! admin@example.com
node core/spec/codegen.js
```

### 4. Запуск сервера
```bash
# Режим разработки (с автоперезапуском)
npm run dev

# Продакшн-режим
npm start
```
После запуска:
- Публичный сайт: `http://localhost:3000`
- Панель администратора: `http://localhost:3000/admin`

---

## Тестирование

```bash
# Полный прогон всех unit- и интеграционных тестов (ядро + все модули + изоляция)
npm test

# Проверка архитектурных границ (отсутствие жёстких импортов)
npm run test:modularity

# Проверка консистентности словарей (en, ru, sr, sr-Latn)
npm run lint:i18n:check

# Тесты отдельного модуля
npm run test:module -- articles
```

---

## Архитектурные правила (обязательны к соблюдению)

Для сохранения модульности, предсказуемости и чистоты кодовой базы при разработке новых функций и модулей необходимо строго соблюдать следующие правила:

### 1. Запрет жёстких импортов (`Modularity Guard`)
- **Ядро (`core/`) НИКОГДА не импортирует из `modules/`.**
- **Модули (`modules/<A>/`) НИКОГДА не импортируют напрямую из соседних модулей (`modules/<B>/`).**
- Любое взаимодействие между ядром и модулями или между двумя модулями происходит **исключительно через контракты и реестры `context`**:
  - Сервисы: `context.services.register('name', service)` / `context.services.get('name')` (с обязательной проверкой на `null`/`undefined`, так как целевой модуль может быть отключён).
  - Хуки и слоты UI: `context.registry.add('shellData' | 'adminTopbarModules' | 'contentTags', 'moduleName', fn)`.
  - Логирование и внешние хранилища логов: `context.logger.child('moduleName')` и `context.logger.registerTransport('elastic' | 'db', adapter)` (с методами `write(entry)`, опциональными `query(filters)` и `cleanup(retentionDays)`).
  - AI-обработчики: `context.ai.registerHandler(entityType, fn)`, `hasHandler(entityType)`, `translateEntity(...)`.
  - Провайдеры категорий, медиа и корзины: `context.categories.registerProvider(...)`, `context.media.registerAdapter(...)`, `context.trash.registerProvider(...)`.

### 2. Единая Joomla-терминология
- В коде, БД, API и UI **не используется** слово «виджет» (`widget`).
- Блоки, размещаемые в слотах шаблона, называются **позиционными модулями (`position_modules`)**.
- Расширения верхней панели админки регистрируются через слот **`adminTopbarModules`**.

### 3. Стандартная структура модуля
Каждый модуль в `modules/<name>/` обязан быть самодостаточным (включая собственные пресеты, словари и шаблоны) и содержать:
- `module.json` — манифест модуля (`name`, `version`, `enabled`, `order`, `adminMenu` как массив пунктов меню).
- `index.js` — точка входа с экспортом `{ init(app, context), adminRouter?, publicRouter? }`.
- `spec/<name>.openapi.yaml` — описание всех REST API маршрутов и DTO-схем модуля.
- `migrations/<13-digit-timestamp>_<name>.js` — идемпотентные SQL-миграции (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`) с использованием префикса `env.db.prefix` и `db.t('table')`.
- `locales/{en,ru,sr,sr-Latn}.json` — полные словари переводов без дублирования ключей ядра.
- `views/` — EJS-шаблоны модуля.
- `tests/unit/*.test.js` — модульные тесты.

### 4. Работа с базой данных и миграциями
- Все имена таблиц в SQL-запросах обязаны оборачиваться в `db.t('table_name')` для поддержки настраиваемого префикса (`tf_`).
- Имена файлов миграций обязаны начинаться с **13-значного Unix-timestamp** (например, `1766397600120_my_feature.js`), иначе `node-pg-migrate` проигнорирует файл.
- Все DDL-операции в миграциях должны быть идемпотентными (`IF NOT EXISTS` / `IF EXISTS`).

### 5. Contract-First API и локализация
- Любой новый API-эндпоинт сначала описывается в `spec/*.openapi.yaml` с указанием `x-eov-operation-handler` и `x-roles`, после чего запускается `node core/spec/codegen.js`.
- Запрещено хардкодить пользовательские строки в контроллерах и шаблонах — все тексты должны быть вынесены в словари `locales/{en,ru,sr,sr-Latn}.json` с идентичным набором ключей во всех 4 локалях.

---

## Быстрый старт

### 1. Требования
- **Node.js** `>= 20.x`
- **PostgreSQL** `>= 14.x` (или Docker Compose)

### 2. Установка и настройка окружения
```bash
npm install
cp .env.example .env
```
Заполните параметры подключения к PostgreSQL (`PG_HOST`, `PG_PORT`, `PG_DATABASE`, `PG_USER`, `PG_PASSWORD`, `DB_PREFIX=tf_`) и секреты (`SESSION_SECRET`, `APP_ENCRYPTION_KEY`) в `.env`. При необходимости поднимите PostgreSQL через Docker:
```bash
docker compose up -d
```

### 3. Применение миграций, создание администратора и генерация OpenAPI-типов
```bash
npm run cli -- db:up
npm run cli -- admin:create admin Admin12345! admin@example.com
node core/spec/codegen.js
```

### 4. Запуск сервера
```bash
# Режим разработки (с автоперезапуском)
npm run dev

# Продакшн-режим
npm start
```
После запуска:
- Публичный сайт: `http://localhost:3000`
- Панель администратора: `http://localhost:3000/admin`

---

## Тестирование

```bash
# Полный прогон всех unit- и интеграционных тестов (ядро + все модули + изоляция)
npm test

# Проверка архитектурных границ (отсутствие жёстких импортов)
npm run test:modularity

# Проверка консистентности словарей (en, ru, sr, sr-Latn)
npm run lint:i18n:check

# Тесты отдельного модуля
npm run test:module -- articles
```

---

## Архитектурные правила (обязательны к соблюдению)

Для сохранения модульности, предсказуемости и чистоты кодовой базы при разработке новых функций и модулей необходимо строго соблюдать следующие правила:

### 1. Запрет жёстких импортов (`Modularity Guard`)
- **Ядро (`core/`) НИКОГДА не импортирует из `modules/`.**
- **Модули (`modules/<A>/`) НИКОГДА не импортируют напрямую из соседних модулей (`modules/<B>/`).**
- Любое взаимодействие между ядром и модулями или между двумя модулями происходит **исключительно через контракты и реестры `context`**:
  - Сервисы: `context.services.register('name', service)` / `context.services.get('name')` (с обязательной проверкой на `null`/`undefined`, так как целевой модуль может быть отключён).
  - Хуки и слоты UI: `context.registry.add('shellData' | 'adminTopbarModules' | 'contentTags', 'moduleName', fn)`.
  - Логирование и внешние хранилища логов: `context.logger.child('moduleName')` и `context.logger.registerTransport('elastic' | 'db', adapter)` (с методами `write(entry)`, опциональными `query(filters)` и `cleanup(retentionDays)`).
  - AI-обработчики: `context.ai.registerHandler(entityType, fn)`, `hasHandler(entityType)`, `translateEntity(...)`.
  - Провайдеры категорий, медиа и корзины: `context.categories.registerProvider(...)`, `context.media.registerAdapter(...)`, `context.trash.registerProvider(...)`.

### 2. Единая Joomla-терминология
- В коде, БД, API и UI **не используется** слово «виджет» (`widget`).
- Блоки, размещаемые в слотах шаблона, называются **позиционными модулями (`position_modules`)**.
- Расширения верхней панели админки регистрируются через слот **`adminTopbarModules`**.

### 3. Стандартная структура модуля
Каждый модуль в `modules/<name>/` обязан быть самодостаточным (включая собственные пресеты, словари и шаблоны) и содержать:
- `module.json` — манифест модуля (`name`, `version`, `enabled`, `order`, `adminMenu` как массив пунктов меню).
- `index.js` — точка входа с экспортом `{ init(app, context), adminRouter?, publicRouter? }`.
- `spec/<name>.openapi.yaml` — описание всех REST API маршрутов и DTO-схем модуля.
- `migrations/<13-digit-timestamp>_<name>.js` — идемпотентные SQL-миграции (`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`) с использованием префикса `env.db.prefix` и `db.t('table')`.
- `locales/{en,ru,sr,sr-Latn}.json` — полные словари переводов без дублирования ключей ядра.
- `views/` — EJS-шаблоны модуля.
- `tests/unit/*.test.js` — модульные тесты.

### 4. Работа с базой данных и миграциями
- Все имена таблиц в SQL-запросах обязаны оборачиваться в `db.t('table_name')` для поддержки настраиваемого префикса (`tf_`).
- Имена файлов миграций обязаны начинаться с **13-значного Unix-timestamp** (например, `1766397600120_my_feature.js`), иначе `node-pg-migrate` проигнорирует файл.
- Все DDL-операции в миграциях должны быть идемпотентными (`IF NOT EXISTS` / `IF EXISTS`).

### 5. Contract-First API и локализация
- Любой новый API-эндпоинт сначала описывается в `spec/*.openapi.yaml` с указанием `x-eov-operation-handler` и `x-roles`, после чего запускается `node core/spec/codegen.js`.
- Запрещено хардкодить пользовательские строки в контроллерах и шаблонах — все тексты должны быть вынесены в словари `locales/{en,ru,sr,sr-Latn}.json` с идентичным набором ключей во всех 4 локалях.

---

### 6. Разработка внешних расширений для каталога (`TaarifaCMS/taarifa-extensions`)

Каждый внешний модуль или тема оформляется как **отдельный публичный GitHub-репозиторий** (например, `taarifa-module-<name>` или `taarifa-theme-<name>`) и публикуется в общем реестре `TaarifaCMS/taarifa-extensions`.

#### Требования к репозиторию внешнего модуля
1. **Файлы в корне репозитория:** при установке из реестра (`github:owner/repo@vX.Y.Z`) CMS копирует содержимое корня репозитория в `modules/<name>/` (автоматически игнорируя `.git/`, `.github/`, `tests/`, `README.md`, `LICENSE` и `package-lock.json`).
2. **Манифест `module.json`:**
   - Обязательные поля: `name`, `title`, `version` (строгий SemVer `X.Y.Z`), `enabled: true`, `order`, `adminMenu` (массив объектов `{ section, tab, href, labelKey, icon, roles, order }`).
   - Если у модуля есть миграции БД, укажите `"hasMigrations": true`.
3. **Точка входа `index.js`:**
   - Должна экспортировать `{ init(app, context), adminRouter?, publicRouter? }`.
   - Запрещено импортировать `express` или соседние модули напрямую — используйте переданный `context` (`db`, `services`, `apiControllers`, `logger`, `registry`) и опциональный `try { express = require('express'); } catch {}` для автономных тестов без `node_modules`.
4. **Contract-First OpenAPI (`spec/<name>.openapi.yaml`):**
   - Загрузчик OpenAPI автоматически добавляет префикс `/api/v1` ко всем путям из спеки — описывайте пути начиная с `/<name>` (например, `/redirects`, а не `/api/v1/redirects`).
   - Каждый эндпоинт **обязан** содержать `operationId`, `x-eov-operation-handler` (например, `<name>.api.controller`) и `x-roles`.
   - Контроллер регистрируется в `init()` через `context.apiControllers.register('<name>.api.controller', controller)`.
5. **База данных и миграции (`migrations/<13-digit-timestamp>_<name>.js`):**
   - Не переопределяйте и не удаляйте базовые таблицы ядра (`core_schema.js`). Если расширяете таблицу ядра, используйте идемпотентные `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
   - Используйте `db.t('table_name')` в SQL-запросах и префикс `(pgm.options && pgm.options.prefix) || process.env.DB_PREFIX || 'tf_'` в миграциях.
6. **Локализация (`locales/{en,ru,sr,sr-Latn}.json`) и тесты (`tests/*.test.js`):**
   - Все 4 словаря обязаны иметь идентичный набор ключей.
   - Настройте GitHub Actions (`.github/workflows/release.yml`) для прогона `node --test` и автоматической сборки релизного `.zip`-архива при пуше тега `vX.Y.Z`.

#### Требования к репозиторию внешней темы
1. **Манифест `theme.json`:** обязательные поля `name`, `version`, `title`, `category: "Themes"`, `description`, `author`, `fallbackTheme`, `layoutRows`, `primaryColor`, `accentColor`, `bgColor`.
2. **Шаблоны и стили:** папка темы должна содержать `layouts/main.ejs`, `pages/`, `partials/` и `assets/` (при наследовании от `default` можно скопировать базовые шаблоны и переопределить нужные partials, например `partials/header.ejs`).

#### Публикация в реестре `TaarifaCMS/taarifa-extensions`
1. Создайте публичный репозиторий в организации `TaarifaCMS` и опубликуйте релизный тег `vX.Y.Z`.
2. Автоматический сканер `scripts/discover-extensions.js` в `TaarifaCMS/taarifa-extensions` (запускается по расписанию каждые 6 часов и вручную через **Actions -> Build Extensions Catalog -> Run workflow**) сам обнаружит новый репозиторий, создаст/обновит карточку `entries/<id>.json` и пересоберёт `CATALOG.md` и `catalog.json`.
3. Сторонние разработчики могут добавить своё расширение через Pull Request с новым файлом `entries/<id>.json`.
