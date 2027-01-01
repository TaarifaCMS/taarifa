# Taarifa CMS: план перехода на модульную архитектуру (Feature-based + Spec-First)

Дата: 2026-12-29. **Версия 3 (Финальная).**
Исключены из публичной версии: тема `ym-penza_theme` (и её тест), а также модуль `joomla-migration` (и зависимость `mysql2`).

---

## 0. Согласованные архитектурные решения

| № | Вопрос | Решение |
|---|--------|-------------|
| 1 | Категории | В `core/categories/`, по принципу `com_categories` в Joomla: одна таблица, поле `extension`, доступ через контракт `context.categories` (п. 2.3) |
| 2 | Контракты ядра и модулей | По принципу Joomla 4/5 (DIC + Service Providers + Filesystem Adapters): все системные сервисы (`media`, `categories`, `settings`, `languages`) и публичные API модулей (`context.services`) работают строго через валидируемые контракты с безопасным откатом на стандартный провайдер ядра (п. 2.3) |
| 3 | Зависимости модулей | `requires` в `module.json`. Если удалить `articles`, то `comments` и `issues` не загружаются (предупреждение в логе), сервер работает |
| 4 | `users`, `settings`, `languages`, `media` | В `core/` (системные функции ядра) |
| 5 | Языки | `ru`, `en`, `sr`, `sr-Latn` |
| 6 | БД | Пересоздаётся с нуля, чистые миграции по модулям |
| 7 | Корневая структура | Без папки `src/`: `core/`, `modules/`, `admin/`, `themes/` в корне |
| 8 | Исключения из релиза | `ym-penza_theme` и `joomla-migration` (с `mysql2`) не переносятся в публичный репозиторий |

---

## 1. Аудит и обязательные исправления до релиза

### 1.1. Жёсткие связи, которые устраняем при переносе
* **Ядро знает о модулях:** `app.js` импортирует `siteConfig.middleware`; `auth.middleware` импортирует `presets.service`; `moduleRegistry` хардкодит списки модулей и префиксов; `adminMenu.js` хардкодит все пункты меню; `ai-queue` и `ai-translation-handlers` делают прямые SQL-запросы по таблицам статей, категорий, меню и опросов; `www.js` запускает воркер из `ai-translator`.
* **Модули знают друг о друге:** `sidebarComposer` делает статические `require` 10 модулей; `articles` напрямую обновляет таблицу `polls`; `seo` и `ai-seo` делают прямой SQL по статьям и категориям; `configurator` импортирует `banners` и пишет названия пресетов прямо в файлы `locales/`.

### 1.2. Исправления безопасности и конфигурации (Этап 1)
* `seo.routes.js`: исправить XML namespace в sitemap на `http://sitemaps.org` и `http://w3.org`.
* `bin/cli.js`: убрать дефолтный пароль `admin123` в команде `admin:create` (сделать пароль обязательным аргументом).
* `swagger.js`: перевести маршруты без `x-roles` и `x-public` в режим **«закрыто по умолчанию» (Default-Deny)** и разметить все операции.
* `.gitignore`: исключить `public/media/*` (кроме `.gitkeep`), `.env*` и `themes/ym-penza_theme/`.
* `package.json`: имя `taarifa-cms`, версия `0.1.0`, лицензия `Apache-2.0`, обновить `multer` до `2.x`, убрать `mysql2`, добавить `supertest`.
* Добавить `LICENSE` (Apache 2.0) и `.env.example`.

---

## 2. Целевая архитектура

```text
core/
  server/        app.js, middleware, errors, upload
  database/      pool, migrator, core-миграции, сиды
  auth/          вход, OAuth-провайдеры, RBAC, users
  i18n/          движок + core/locales/
  settings/      единый реестр настроек
  languages/     управление языками (ru, en, sr, sr-Latn)
  media/         MediaManager, CoreLocalAdapter, реестр адаптеров, API, админка
  categories/    дерево категорий, CoreCategoryProvider, реестр провайдеров, API, админка
  module-loader/ загрузчик модулей, проверка requires, сборка adminMenu
  events/        EventBus + реестры расширений
  theme-engine/  themes, renderer, shell, 403/404/500, заглушка главной
  spec/          base.openapi.yaml, schemas/, docs-loader.js, validator.js
  ai-client/     только HTTP-клиент LLM и реестр провайдеров (без знания о сущностях)
  tests/         unit, integration, modularity.test.js

modules/
  articles/      статьи и публичная страница /category/:alias
  issues/        выпуски / номера
  comments/      комментарии и модерация
  menus/         конструктор меню
  polls/         опросы и виджеты
  banners/       баннеры
  stats/         статистика
  seo/           sitemap, robots, мета-теги
  configurator/  пресеты и настройки внешнего вида
  ai-assistant/  AI-переводчик и AI-генератор SEO

admin/           общий layout, partials, общие JS/CSS
themes/default/  базовая тема (единственная в публичной версии)
```

### 2.1. Манифест `module.json`
```json
{
  "name": "polls",
  "version": "0.1.0",
  "enabled": true,
  "routePrefixes": ["/polls", "/poll"],
  "requires": [],
  "categoryExtensions": [],
  "adminMenu": [
    {
      "section": "audience",
      "tab": "polls",
      "href": "/admin/polls",
      "labelKey": "admin.polls_manager",
      "icon": "📊",
      "roles": ["admin", "moderator", "author"],
      "order": 20
    }
  ]
}
```

### 2.2. События и реестры расширений (`context.events` и `context.registry`)
* **События (`context.events`):** `article.saved`, `article.deleted`, `category.deleted`, `menu.changed`, `media.deleted`.
* **Реестры расширений (`context.registry`):**
  * `shellData` — заменяет статические импорты в `sidebarComposer`
  * `widgets` — заменяет цепочку `if (w.code === ...)` в шаблонах
  * `contentTags` — заменяет жёсткий вызов парсера опросов внутри `articles`
  * `translatable` — заменяет ветки `entityType` в AI-обработчиках
  * `seoTargets`, `sitemap` — заменяют прямой SQL в `seo` и `ai-seo`
  * `menuLinkTypes` — заменяет жёсткий `resolveMenuLink`
  * `jobs` — заменяет запуск фонового воркера из `bin/www.js`

### 2.3. Контракты и Провайдеры по принципу Joomla 4/5 (`context`)
Ни один модуль не делает прямые SQL-запросы к таблицам ядра/других модулей и не использует относительные `require('../../другой-модуль/...')`. Работа идёт строго через валидируемые контракты в `context`:

1. **Медиа-менеджер (`context.media` — аналог `com_media` + `Filesystem Adapter`):**
   * **Обязательный контракт:** `upload(file, { scope, ownerId })`, `getById(id)`, `getByIds(ids)`, `delete(id)`, `getPublicUrl(fileRecord)`.
   * **Адаптеры:** По умолчанию в `core/media` работает `CoreLocalAdapter` (`public/media/`). Внешний модуль (например, `modules/media-s3`) регистрирует свой адаптер через `context.media.registerAdapter('s3', s3Adapter)`. При удалении модуля ядро откатывается на `CoreLocalAdapter`.
2. **Категории (`context.categories` — аналог `com_categories`):**
   * **Полиморфная таблица:** Колонка `extension` (`'articles'`, в `v0.2.0` — `'ecommerce'`). Уникальность slug: `(extension, language_id, slug)`.
   * **Обязательный контракт:** `getTree(extension, { lang })`, `getById(id, { lang })`, `getBySlug(extension, slug, { lang })`, `getByIds(ids, { lang })`, `getBreadcrumb(id, { lang })`, `getTranslations(id)`.
   * **Подмена провайдера:** `context.categories.registerProvider('ecommerce', shopCategoryProvider)`. При удалении модуля ядро откатывается на `CoreCategoryProvider`.
3. **Системные контракты:** `context.settings` (`get`, `set`) и `context.languages` (`getActive`, `getDefault`).
4. **Межмодульные сервисы (`context.services`):** Модуль из `requires` регистрирует API через `context.services.register(name, api)`, потребитель читает через `context.services.get(name)`.

---

## 3. Локализация, OpenAPI и Тестирование

* **Локализация (`core/i18n`):** `core/locales/<lang>.json` хранит системные ключи; `modules/<name>/locales/<lang>.json` — ключи модуля. Имена ключей не меняются. Названия пресетов хранятся в JSON самого пресета.
* **OpenAPI (`core/spec/docs-loader.js`):** При старте объединяет `core/spec/base.openapi.yaml` со всеми `modules/*/spec/*.openapi.yaml`, валидирует дубликаты и поднимает Swagger UI по `/api-docs`.
* **Тестирование (`bin/test.js` + `node:test` + `supertest`):**
  * Команды: `npm test`, `npm run test:core`, `npm run test:module -- <name>`, `npm run test:unit`, `npm run test:integration`, `npm run test:modularity`.
  * `test:modularity` проверяет отсутствие запрещённых `require` между модулями, отсутствие прямых SQL-запросов к чужим таблицам и работу системы при поочерёдном удалении каждого модуля.

---

## 4. Пошаговый план переноса в `d:/AndrewProj/new/taarifa`

* **Этап 1. Страховка и базовый каркас:** Настройка `package.json`, `.gitignore`, `LICENSE`, `bin/test.js`, `bin/cli.js`, `docker-compose.yml`, `.env.example`, перенос и адаптация базовых smoke-тестов.
* **Этап 2. Выделение `core/` и Контрактов:** Перенос `server`, `database`, `auth`, `settings`, `languages`, `media` (`CoreLocalAdapter`), `categories` (`CoreCategoryProvider`, `extension = 'articles'`), `events`, `theme-engine`, `ai-client`. Тест на отсутствие импортов из `modules/` внутри `core/`.
* **Этап 3. Загрузчик модулей и децентрализованный i18n:** Реализация `module-loader` (`module.json`, `requires`, динамическое `adminMenu`), разнесение словарей и обновление `bin/lint-i18n.js`. Перенос первых эталонных модулей: `banners` и `stats`. Проверка `test:modularity`.
* **Этап 4. Изоляция остальных модулей (по одному коммиту на модуль):**
  Порядок: `polls` → `menus` → `articles` → `comments` → `issues` → `seo` → `configurator` → `ai-assistant`.
* **Этап 5. Spec-First по модулям:** Перенос `api/paths` и `api/schemas` внутрь `modules/*/spec/` и `core/*/spec/`, запуск `docs-loader.js` и режима Default-Deny в валидаторе.
* **Этап 6. Миграции, темы и админка:** Разнесение миграций и сидов по модулям, пересоздание чистой БД с нуля, подключение реестра `widgets`, проверка работы сайта и админки при отключении всех модулей.
* **Этап 7. Финальная проверка и релиз `v0.1.0`:** Настройка GitHub Actions CI, написание `README.md` и `docs/MODULE_GUIDE.md`, прогон тестового модуля-пустышки `ecommerce` (с `extension = 'ecommerce'` и кастомным провайдером) для подтверждения готовности к `v0.2.0`, открытие репозитория в Public.
