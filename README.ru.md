# Taarifa CMS

> 🌐 **Language / Язык / Језик:** [English](README.md) | **Русский** | [Српски](README.sr.md)

**Taarifa CMS** — модульная многоязычная система управления контентом на **Node.js (Express)**, **PostgreSQL** и **EJS** с архитектурой изолированных модулей, сменными темами и встроенным **AI-помощником** для редакции.

## Встроенный AI-помощник

- **Настройте помощника под себя:** подключите OpenAI, Anthropic, Google Gemini, OpenRouter или любой OpenAI-совместимый API в админ-панели
- **Переводите материалы с помощью AI:** запускайте перевод статей, рубрик, меню и опросов на нужные языки в один клик с фоновой очередью задач, разбивкой длинного HTML и сохранением вложенных опросов.
- **Заполняйте SEO-данные на основе статьи:** автоматически генерируйте `meta_title`, `meta_description` и ключевые слова по тексту материала с учётом лимитов символов и языковых правил.

---

## Оглавление

- [Встроенный AI-помощник](#встроенный-ai-помощник)
- [Ключевые возможности](#ключевые-возможности)
- [Структура проекта](#структура-проекта)
- [Быстрый старт](#быстрый-старт)
- [Переменные окружения](#переменные-окружения)
- [Авторизация читателей и OAuth](#авторизация-читателей-и-oauth)
- [Развёртывание в Production](#развёртывание-в-production)
- [Тестирование](#тестирование)
- [Архитектурные правила](#архитектурные-правила-обязательны-к-соблюдению)
- [Лицензия](#лицензия)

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
│   ├── events/             # Контекст приложения (createCoreContext), реестры сервисов и хуков
│   ├── i18n/               # Загрузчик словарей и репозиторий переводов сущностей
│   ├── languages/          # Управление языками сайта
│   ├── locales/            # Словари переводов ядра (en, ru, sr, sr-Latn)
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
- **Node.js** `>= 22.x` (рекомендуется **Node 24 LTS**)
- **PostgreSQL** `>= 14.x` (или Docker Compose)

### 2. Установка и настройка окружения
```bash
npm install
cp .env.example .env
```
Заполните параметры подключения к PostgreSQL (`PG_HOST`, `PG_PORT`, `PG_DATABASE`, `PG_USER`, `PG_PASSWORD`, `DB_PREFIX=tf_`) и секреты (`SESSION_SECRET`, при необходимости `AI_SECRET_KEY`) в `.env`. При необходимости поднимите PostgreSQL через Docker:
```bash
npm run db:docker:up   # только PostgreSQL для локальной разработки
# остановка: npm run db:docker:down

# Либо полный стек (PostgreSQL + автоприменение миграций + Taarifa CMS):
docker compose --profile full up -d --build
```

### 3. Применение миграций, создание администратора и генерация OpenAPI-типов
```bash
npm run cli -- db:up
npm run cli -- admin:create admin <STRONG_ADMIN_PASSWORD> admin@example.com
node core/spec/codegen.js
```
Дополнительные команды CLI (все поддерживают флаг `--prefix=tf_`):
```bash
npm run cli -- db:down          # откат последней миграции
npm run cli -- db:down --all    # откат всех миграций
npm run cli -- db:reset         # полная пересборка БД (заблокировано в NODE_ENV=production)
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
- Страница входа/регистрации читателей: `http://localhost:3000/auth`
- Healthcheck (для Docker/мониторинга): `http://localhost:3000/health`
- Swagger UI / OpenAPI JSON (только при `NODE_ENV !== 'production'`): `http://localhost:3000/api-docs` (`/api/docs` редиректит сюда) и `http://localhost:3000/api/openapi.json`

---

## Переменные окружения

| Переменная | По умолчанию | Описание |
|---|---|---|
| `PORT` | `3000` | HTTP-порт сервера |
| `NODE_ENV` | `development` | В `production`: требуется непустой сильный `SESSION_SECRET`, отключаются `/api-docs` и `/api/openapi.json`, блокируется `db:reset`, `cookie.secure` переходит в режим `'auto'` |
| `SESSION_SECRET` | — | **Обязателен в `production`.** Секрет подписи Express-сессий (не оставляйте `change_me_to_a_strong_random_secret`) |
| `AI_SECRET_KEY` | fallback на `SESSION_SECRET` | Ключ шифрования (`AES-256-GCM`) для сохранённых AI API-ключей |
| `SITE_URL` | из настройки `site_url` или `req.protocol://host` | Канонический URL сайта (приоритетнее `site_url` из БД); рекомендуется задавать с `https://` для OAuth redirect URI и Telegram Login Widget |
| `PG_HOST` / `PG_PORT` | `localhost` / `5432` | Хост и порт PostgreSQL |
| `PG_DATABASE` | `taarifa_db` | Имя базы данных |
| `PG_USER` / `PG_PASSWORD` | `postgres` / `postgres` | Учётные данные PostgreSQL |
| `DB_PREFIX` | `tf_` | Префикс таблиц (только латиница, цифры и `_`) |
| `DB_POOL_MAX` | `20` | Максимальный размер пула соединений PostgreSQL |
| `LOG_LEVEL` | `info` | Минимальный уровень логирования (`debug`, `info`, `warn`, `error`) |
| `LOG_RETENTION_DAYS` | `14` | Срок хранения ежедневных NDJSON-логов в `logs/` |
| `GITHUB_TOKEN` | — | Опциональный токен для увеличения лимита GitHub API в каталоге расширений (`modules/extensions`) |

> **Примечание для production:** в Express включён `trust proxy = 1` — при запуске за Nginx/Caddy передавайте заголовки `X-Forwarded-Proto` и `X-Forwarded-For`, чтобы корректно работали secure-cookie, `req.protocol` и rate-limiting.

---

## Авторизация читателей и OAuth

На странице `/auth` поддерживаются:
- **E-mail или номер телефона + пароль** (API: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`; поле `phone` необязательно при наличии `email` и наоборот).
- **Google OAuth** (настраивается в **Настройки → Авторизация и соцсети**):
  - Redirect URI: `<SITE_URL>/auth/google/callback`
- **Facebook OAuth (Graph API v27.0)**:
  - Redirect URI: `<SITE_URL>/auth/facebook/callback`
- **Telegram Login Widget**:
  - Укажите домен сайта у `@BotFather` через `/setdomain` и впишите `auth_telegram_bot_username` **без `@`**.
  - Callback URL: `<SITE_URL>/auth/telegram/callback` (на сервере проверяются HMAC-SHA256 подпись и актуальность `auth_date` — не старше 24 ч).

Важные детали:
- **Переключатель `registration_enabled` (`readers_auth` в конфигураторе):** при значении `'0'` отключаются и регистрация, и вход читателей (кнопка входа в шапке скрывается).
- **Защита секретов:** `auth_google_client_secret`, `auth_facebook_app_secret`, `auth_telegram_bot_token`, `smtp_pass` и `ai_api_key` автоматически вырезаются из публичного `res.locals.siteConfig` и маскируются (`••••••••`) в админке и `GET/PUT /api/v1/settings`. При сохранении формы с маской ранее сохранённый секрет не перезаписывается; чтобы удалить его, очистите поле перед сохранением.
- Для защиты от CSRF в OAuth-потоках Google/Facebook `oauthState` явно сохраняется в PostgreSQL-сессии перед редиректом к провайдеру.

- **Исходящая почта (SMTP) и режимы активации (как в Joomla):**
  - Настраивается в **Настройки → Почта (SMTP)** (с проверкой отправки тестового письма) и **Настройки → Авторизация и соцсети**.
  - Режимы активации новых аккаунтов: `none` (мгновенная активация), `self` (подтверждение по ссылке из письма или SMS-коду) и `admin` (подтверждение контакта + активация администратором в **Система → Пользователи**).
  - Поддерживается восстановление пароля (`/auth?reset_token=...`), личный кабинет читателя (`/profile` с загрузкой фото, адресом, личной ссылкой и выбором языка по умолчанию) и подключаемый контракт `context.sms` для внешних SMS-модулей.

---

## Развёртывание в Production

### 1. Reverse Proxy (Nginx / Caddy) и HTTPS
- Запускайте Node.js за reverse proxy (Nginx или Caddy) с терминацией TLS (HTTPS).
- Передавайте заголовки `Host`, `X-Forwarded-Proto` и `X-Forwarded-For` (в Express включён `trust proxy = 1`).
- Обязательно задайте в `.env` сильный `SESSION_SECRET` (не короче 32 символов), `SITE_URL=https://your-domain.example` и сложный `PG_PASSWORD`.

### 2. Резервное копирование (БД и медиафайлы)
```bash
# Бэкап базы данных PostgreSQL
pg_dump -U postgres -d taarifa_db -F c -f backup_taarifa_$(date +%F).dump

# Бэкап загруженных медиафайлов
tar -czf backup_media_$(date +%F).tar.gz public/media/
```

### 3. Обновление Docker-установки
```bash
git pull origin main
docker compose --profile full up -d --build
```
При старте контейнера `bin/docker-sync-assets.js` автоматически обновляет код штатных модулей и тем из образа, сохраняя сторонние модули/темы в томах `taarifa_modules` / `taarifa_themes` и пользовательские стили `assets/css/custom.css`.

### 4. Обновление версии и откат (без Docker)
```bash
# Обновление
git pull origin main
npm ci --omit=dev
npm run cli -- db:up
node core/spec/codegen.js

# Откат последней миграции при необходимости
npm run cli -- db:down
```

---

## Тестирование

```bash
# Полный прогон всех unit- и интеграционных тестов (ядро + все модули + изоляция)
npm test

# Только unit-тесты / только интеграционные / только ядро
npm run test:unit
npm run test:integration
npm run test:core

# Проверка архитектурных границ (отсутствие жёстких импортов)
npm run test:modularity

# Проверка консистентности словарей (en, ru, sr, sr-Latn)
npm run lint:i18n:check
# (без --check: npm run lint:i18n)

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

---

## Лицензия

Проект распространяется под лицензией [Apache-2.0](LICENSE).
