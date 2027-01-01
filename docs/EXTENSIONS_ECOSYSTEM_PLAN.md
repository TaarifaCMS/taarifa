# План развития экосистемы расширений Taarifa CMS (Multi-Repo + Registry)

## 1. Архитектура репозиториев в организации `TaarifaCMS`

Чтобы избежать клонирования всего монорепозитория при разработке и исключить конфликты слияния (merge conflicts) при параллельной работе нескольких разработчиков, используется **раздельная схема (Multi-Repo + Registry)**:

1. **Отдельный репозиторий на каждый модуль или тему:**
   - `TaarifaCMS/taarifa-module-redirects` — модуль редиректов и мониторинга 404.
   - `TaarifaCMS/taarifa-module-tags` — модуль тегов и тематических подборок.
   - `TaarifaCMS/taarifa-module-media-s3` — адаптер облачного хранилища S3 / Cloudflare R2.
   - `TaarifaCMS/taarifa-theme-dark-editorial` — сменная тема оформления.
   - В корне каждого репозитория лежат только файлы конкретного расширения (`module.json` или `theme.json`, `index.js`, `spec/`, `migrations/`, `locales/`, `views/`, `tests/`).

2. **Лёгкий репозиторий-реестр `TaarifaCMS/taarifa-extensions`:**
   - Не содержит исходного кода модулей и тем.
   - Содержит папку `entries/` с отдельным JSON-файлом на каждое расширение (`entries/redirects.json`, `entries/tags.json` и т.д.).
   - При каждом коммите или PR GitHub Action автоматически валидирует JSON-файлы и пересобирает единые файлы реестра в корне: `CATALOG.md` (Markdown-таблица) и `catalog.json`.

---

## 2. Пошаговый план работ на GitHub

### Этап 1. Создание репозитория-реестра `TaarifaCMS/taarifa-extensions`
- [ ] Создать публичный репозиторий `taarifa-extensions` в организации `TaarifaCMS`.
- [ ] Добавить структуру:
  - `README.md` — правила публикации сторонних и официальных модулей/тем.
  - `entries/` — директория карточек расширений (`<name>.json`).
  - `scripts/build-catalog.js` — скрипт сборки `CATALOG.md` и `catalog.json` из файлов `entries/*.json`.
  - `.github/workflows/build-catalog.yml` — GitHub Action, который при изменении `entries/*.json` проверяет схему карточки (наличие `name`, `type`, `version`, `title`, `description`, `source`) и коммитит обновлённые `CATALOG.md` и `catalog.json`.

**Пример карточки `entries/redirects.json`:**
```json
{
  "id": "redirects",
  "type": "module",
  "name": "redirects",
  "title": "Redirects & 404 Monitor",
  "version": "1.0.0",
  "category": "SEO & Traffic",
  "author": "Taarifa Core Team",
  "description": "Manage 301/302 URL redirects and capture 404 Not Found hits in real time.",
  "source": "github:TaarifaCMS/taarifa-module-redirects@v1.0.0"
}
```

### Этап 2. Создание эталонного модуля `TaarifaCMS/taarifa-module-redirects`
- [ ] Создать публичный репозиторий `taarifa-module-redirects` в организации `TaarifaCMS`.
- [ ] Реализовать модуль по стандартам Taarifa CMS (`module.json`, `index.js`, `spec/redirects.openapi.yaml`, идемпотентная миграция, 4 локали `en/ru/sr/sr-Latn`, юнит-тесты).
- [ ] Добавить `.github/workflows/release.yml`:
  - Прогон тестов и линтера локалей на каждый push.
  - При создании Git-тега `v*` (например, `v1.0.0`) автоматическая сборка чистого архива `redirects-v1.0.0.zip` (без `.git` и `.github`) и прикрепление его к GitHub Release.
- [ ] Добавить карточку `entries/redirects.json` в `TaarifaCMS/taarifa-extensions` и проверить установку из админки Taarifa CMS.

---

## 3. Необходимые доработки в сервисе `modules/extensions` (в ядре CMS)

Перед запуском каталога в продакшн в `modules/extensions/extensions.service.js` и UI рекомендуется внести 4 улучшения:

1. **Поддержка корня репозитория (`github:owner/repo` и `github:owner/repo@v1.0.0`):**
   - Расширить регулярное выражение в `parseGithubFolderTarget`, сделав подпуть необязательным (`^github:([^/@]+)\/([^/@]+)(?:@([^/]+))?(?:\/(.*))?$`), чтобы устанавливать модули из выделенных репозиториев без подпапок.
   - При скачивании из корня репозитория автоматически исключать служебные файлы репозитория (`.github/**`, `.gitignore`, `LICENSE`, `README.md`), копируя только файлы модуля/темы.

2. **Поддержка `GITHUB_TOKEN` и кэширование каталога:**
   - Неавторизованный GitHub API имеет лимит 60 запросов/час на IP. Добавить опциональную передачу заголовка `Authorization: Bearer <GITHUB_TOKEN>` (из `process.env.GITHUB_TOKEN` или настроек) для повышения лимита до 5 000 запросов/час.
   - Кэшировать ответ `fetchCatalog()` в памяти на 5–10 минут и добавить кнопку **«🔄 Обновить каталог»** в интерфейсе `/admin/extensions`.

3. **Кнопка применения миграций БД после установки модуля:**
   - Если у установленного модуля `hasMigrations === true`, добавить в баннер уведомления кнопку **«⚙️ Применить миграции БД»** (вызывающую мигратор ядра), чтобы администратору не приходилось заходить в консоль сервера для запуска `npm run cli -- db:up`.

4. **Реестр по умолчанию:**
   - Прописать `github:TaarifaCMS/taarifa-extensions/CATALOG.md` в качестве URL каталога по умолчанию (с безопасным откатом на локальный `catalog.default.json`, если репозиторий ещё пуст или недоступен).
