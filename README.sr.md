# Taarifa CMS

> **Language / Язык / Језик:** [English](README.md) | [Русский](README.ru.md) | **Српски**

**Taarifa CMS** је модуларни вишејезични систем за управљање садржајем (CMS) за дигиталне медије, редакције, портале и садржајне пројекте, изграђен на **Node.js (Express)**, **PostgreSQL** и **EJS** по принципима **Joomla архитектуре** (изоловани модули који се могу укључити/искључити, отворени уговори провајдера и променљиве теме) са уграђеним **AI помоћником** за редакцију.

## Уграђени AI помоћник

- **Подесите помоћника према својим потребама:** повежите OpenAI, Anthropic, Google Gemini, OpenRouter или било који OpenAI-компатибилан API директно у админ панелу, подесите системске промптове и уређивачки речник (глосар).
- **Преводите материјале помоћу AI:** покрените превод чланака, рубрика, менија и анкета читалаца на жељене језике једним кликом преко позадинског реда задатака уз дељење дугог HTML-а, праћење потрошње токена и аутоматско превођење уграђених анкета (`[[poll:ID]]`).
- **Попуњавајте SEO податке на основу чланка:** аутоматски генеришите `meta_title`, `meta_description` и кључне речи на основу текста вашег чланка, рубрике или анкете уз поштовање ограничења карактера и правила писма.

---

## Садржај

- [Уграђени AI помоћник](#уграђени-ai-помоћник)
- [Кључне могућности](#кључне-могућности)
- [Структура пројекта](#структура-пројекта)
- [Брзи почетак](#брзи-почетак)
- [Променљиве окружења](#променљиве-окружења)
- [Аутентификација читалаца и OAuth](#аутентификација-читалаца-и-oauth)
- [Постављање у Production](#постављање-у-production)
- [Тестирање](#тестирање)
- [Архитектонска правила](#архитектонска-правила-обавезна-за-поштовање)
  - [Развој спољних проширења за каталог](#6-развој-спољних-проширења-за-каталог-taarifacmstaarifa-extensions)
- [Лиценца](#лиценца)

---

## Кључне могућности

- **Вишејезичност одмах по инсталацији (`en`, `ru`, `sr`, `sr-Latn`):**
  - Јединствени слој превода ентитета (`translations.repository.js`), подршка за SEF префиксе (`/en/`, `/ru/`, `/sr/`, `/sr-latn/`), аутоматска и ручна транслитерација српске ћирилице и латинице.
- **Модуларна архитектура без чврстих зависности:**
  - Језгро (`core/`) може да се покрене и ради **без иједног инсталираног модула** (`modules/`).
  - Сваки модул се може укључити/искључити у `module.json` или физички уклонити са диска без нарушавања језгра и суседних модула.
- **Каталог и менаџер проширења (`modules/extensions`):**
  - Инсталација модула и тема из спољног регистра (`TaarifaCMS/taarifa-extensions`) или из `.zip` архива уз проверу манифеста, заштиту од Zip Slip напада, аутоматско уписивање у `.git/info/exclude` и враћање URL-а каталога на званични.
- **Joomla приступ проширењима и уговорима:**
  - Прошириви менаџери језгра (`CategoryManager`, `MediaManager`, `AiManager`, `LoggerManager`, `TrashManager`, `MailerManager`, `SmsManager`) са валидацијом уговора и безбедним повратком (`fallback`) на основну имплементацију при отказу прилагођеног провајдера или транспорта.
  - Регистар слотова и кука (`context.registry`): `shellData`, `adminTopbarModules`, `contentTags`.
  - Позициони модули (`position_modules`) уместо застарелих „виџета“.
  - Променљиве теме изгледа (`themes/default`, `themes/editorial-clean`, подређене теме преко `fallbackTheme`) са подршком за замену шаблона модула (Joomla Template Overrides).
- **Јединствено структурисано логовање и задржавање логова (`core/logger` + `system-logs`):**
  - Нивои логовања (`debug`, `info`, `warn`, `error`), подређени логери модула (`context.logger.child('scope')`), праћење HTTP захтева преко `X-Request-Id` и аутоматско маскирање тајни (`password`, `api_key`, `token`, `authorization` и др.).
  - Прикључиви транспорти чувања (`context.logger.registerTransport('elastic' | 'db' | ..., adapter)`) са безбедном изолацијом грешака и уграђеном дневном ротацијом NDJSON фајлова (`logs/taarifa-YYYY-MM-DD.log`) са аутоматским чишћењем по року чувања (`log_retention_days`).
- **Contract-First OpenAPI 3.0 & TypeScript DTO:**
  - Језгро и модули описују своје REST API руте у `**/spec/*.openapi.yaml`.
  - Генератор `node core/spec/codegen.js` обједињује спецификације језгра и инсталираних модула, валидира захтеве преко `express-openapi-validator` и генерише TypeScript типове у `generated/`.
- **Уграђени AI погон (`core/ai` + `ai-translator` + `ai-seo`):**
  - Подршка за OpenAI, Anthropic, Google Gemini, OpenRouter и све OpenAI-компатибилне API-је.
  - Позадински ред превода (`ai_jobs`) са дељењем дугог HTML-а, глосаром (`ai_glossary`), евиденцијом токена (`ai_usage`), аутоматским превођењем уграђених анкета `[[poll:ID]]` и AI генерисањем SEO метаподатака.

---

## Структура пројекта

```text
taarifa/
├── admin/                  # Основни оквир и заједнички partials админ панела
├── bin/
│   ├── www.js              # Улазна тачка HTTP сервера
│   ├── cli.js              # CLI алати (db:up, db:down, db:reset, admin:create)
│   ├── lint-i18n.js        # Провера конзистентности локала
│   └── test.js             # Јединствени покретач unit и интеграционих тестова
├── core/                   # Аутономно језгро система (НИКАДА не увози из modules/)
│   ├── ai/                 # AiManager, LLM клијент, ред задатака, регистар провајдера
│   ├── auth/               # Аутентификација, сесије, RBAC (admin, moderator, author, reader)
│   ├── categories/         # CategoryManager и основни провајдер стабла категорија
│   ├── database/           # PostgreSQL базен конекција (db.t('table')), мигратор node-pg-migrate
│   ├── events/             # Контекст апликације (createCoreContext), регистри сервиса и кука
│   ├── i18n/               # Учитавач речника и репозиторијум превода ентитета
│   ├── languages/          # Управљање језицима сајта
│   ├── locales/            # Речници превода језгра (en, ru, sr, sr-Latn)
│   ├── logger/             # LoggerManager, маскирање тајни, Console/File транспорти
│   ├── mailer/             # MailerManager и SMTP транспорт
│   ├── media/              # MediaManager, SVG санитајзер и локални адаптер за отпремање
│   ├── module-loader/      # Аутоматско откривање и монтирање модула
│   ├── server/             # Express апликација, обрада грешака (AppError), asyncHandler
│   ├── sms/                # SmsManager уговор за спољне SMS модуле
│   ├── trash/              # TrashManager и регистар провајдера корпе за отпатке
│   ├── settings/           # Глобална подешавања сајта
│   ├── spec/               # Основна OpenAPI спецификација језгра и codegen.js
│   ├── tests/              # Тестови језгра, чувар модуларности и тестови изолације модула
│   ├── theme-engine/       # Рендерер тема, конструктор мреже и админ странице модула
│   └── utils/              # Slugify, транслитерација, шифровање тајни
├── generated/              # Аутоматски генерисана OpenAPI спецификација и TypeScript DTO
├── logs/                   # Дневни NDJSON лог фајлови (игноришу се у Git-у)
├── modules/                # Функционални модули који се могу укључити/искључити
│   ├── ai-seo/             # AI SEO ревизија и генерисање метаподатака
│   ├── ai-translator/      # AI преводилац садржаја, подешавања LLM-а и ред задатака
│   ├── articles/           # Чланци, уређивач са картицама превода, заказивање (publish_up/down), претрага, RSS
│   ├── banners/            # Рекламни слотови и банери
│   ├── comments/           # Коментари читалаца и модерација
│   ├── extensions/         # Каталог и менаџер проширења (инсталација модула и тема из регистра или ZIP-а)
│   ├── configurator/       # Конфигуратор позиционих модула, пресета (presets/) и ZIP извоз/увоз
│   ├── issues/             # Издања / бројеви публикације
│   ├── menus/              # Вишестепени навигациони менији
│   ├── polls/              # Анкете читалаца и гласање
│   ├── stats/              # Аналитика прегледа и извоз у CSV
│   ├── system-logs/        # Преглед системских логова, филтрирање и политика чувања
│   └── trash/              # Јединствена корпа обрисаних материјала са враћањем и трајним брисањем
├── public/                 # Јавни статички ресурси (админ средства, медији, vendor)
└── themes/                 # Променљиве теме јавног дела сајта (default, editorial-clean)
```

---

## Брзи почетак

### 1. Захтеви
- **Node.js** `>= 22.x` (препоручује се **Node 24 LTS**)
- **PostgreSQL** `>= 14.x` (или Docker Compose)

### 2. Инсталација и подешавање окружења
```bash
npm install
cp .env.example .env
```
Попуните параметре повезивања са PostgreSQL базом (`PG_HOST`, `PG_PORT`, `PG_DATABASE`, `PG_USER`, `PG_PASSWORD`, `DB_PREFIX=tf_`) и тајне кључеве (`SESSION_SECRET`, по потреби `AI_SECRET_KEY`) у `.env`. По потреби покрените PostgreSQL преко Docker-а:
```bash
npm run db:docker:up   # само PostgreSQL за локални развој
# заустављање: npm run db:docker:down

# Или комплетан стек (PostgreSQL + аутоматске миграције + Taarifa CMS):
docker compose --profile full up -d --build
```

### 3. Примена миграција, креирање администратора и генерисање OpenAPI типова
```bash
npm run cli -- db:up
npm run cli -- admin:create admin <STRONG_ADMIN_PASSWORD> admin@example.com
node core/spec/codegen.js
```
Додатне CLI команде (све подржавају опцију `--prefix=tf_`):
```bash
npm run cli -- db:down          # враћање последње миграције
npm run cli -- db:down --all    # враћање свих миграција
npm run cli -- db:reset         # потпуна поновна изградња базе (блокирано у NODE_ENV=production)
```

### 4. Покретање сервера
```bash
# Развојни режим (са аутоматским поновним покретањем)
npm run dev

# Production режим
npm start
```
Након покретања:
- Јавни сајт: `http://localhost:3000`
- Админ панел: `http://localhost:3000/admin`
- Страница пријаве/регистрације читалаца: `http://localhost:3000/auth`
- Healthcheck (за Docker/мониторинг): `http://localhost:3000/health`
- Swagger UI / OpenAPI JSON (само када је `NODE_ENV !== 'production'`): `http://localhost:3000/api-docs` (`/api/docs` преусмерава овде) и `http://localhost:3000/api/openapi.json`

---

## Променљиве окружења

| Променљива | Подразумевано | Опис |
|---|---|---|
| `PORT` | `3000` | HTTP порт сервера |
| `NODE_ENV` | `development` | У `production` режиму: захтева непразан јак `SESSION_SECRET`, искључује `/api-docs` и `/api/openapi.json`, блокира `db:reset`, `cookie.secure` прелази у режим `'auto'` |
| `SESSION_SECRET` | — | **Обавезно у `production` режиму.** Тајна за потписивање Express сесија |
| `AI_SECRET_KEY` | fallback на `SESSION_SECRET` | Кључ за шифровање (`AES-256-GCM`) сачуваних AI API кључева |
| `SITE_URL` | из подешавања `site_url` или `req.protocol://host` | Канонски URL сајта (има предност над `site_url` из базе); препоручује се са `https://` за OAuth redirect URI и Telegram Login Widget |
| `PG_HOST` / `PG_PORT` | `localhost` / `5432` | Хост и порт PostgreSQL базе |
| `PG_DATABASE` | `taarifa_db` | Назив базе података |
| `PG_USER` / `PG_PASSWORD` | `postgres` / `postgres` | Приступни подаци за PostgreSQL |
| `DB_PREFIX` | `tf_` | Префикс табела (само латинична слова, цифре и `_`) |
| `DB_POOL_MAX` | `20` | Максимална величина базена конекција PostgreSQL |
| `LOG_LEVEL` | `info` | Минимални ниво логовања (`debug`, `info`, `warn`, `error`) |
| `LOG_RETENTION_DAYS` | `14` | Рок чувања дневних NDJSON логова у `logs/` |
| `GITHUB_TOKEN` | — | Опциони токен за повећање ограничења GitHub API-ја у каталогу проширења (`modules/extensions`) |

> **Напомена за production:** у Express-у је укључен `trust proxy = 1` — при покретању иза Nginx/Caddy сервера прослеђујте заглавља `X-Forwarded-Proto` и `X-Forwarded-For` како би исправно радили secure колачићи, `req.protocol` и ограничење учесталости захтева.

---

## Аутентификација читалаца и OAuth

На страници `/auth` подржани су:
- **Е-пошта или број телефона + лозинка** (API: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`; поље `phone` није обавезно ако постоји `email` и обрнуто).
- **Google OAuth** (подешава се у **Подешавања → Аутентификација и друштвене мреже**):
  - Redirect URI: `<SITE_URL>/auth/google/callback`
- **Facebook OAuth (Graph API v27.0)**:
  - Redirect URI: `<SITE_URL>/auth/facebook/callback`
- **Telegram Login Widget**:
  - Наведите домен сајта код `@BotFather` путем `/setdomain` и упишите `auth_telegram_bot_username` **без `@`**.
  - Callback URL: `<SITE_URL>/auth/telegram/callback` (на серверу се проверавају HMAC-SHA256 потпис и свежина `auth_date` — не старије од 24 сата).

Важни детаљи:
- **Прекидач `registration_enabled` (`readers_auth` у конфигуратору):** при вредности `'0'` искључују се и регистрација и пријава читалаца (дугме за пријаву у заглављу се сакрива).
- **Заштита тајни:** `auth_google_client_secret`, `auth_facebook_app_secret`, `auth_telegram_bot_token`, `smtp_pass` и `ai_api_key` се аутоматски уклањају из јавног `res.locals.siteConfig` и маскирају (`••••••••`) у админ панелу и `GET/PUT /api/v1/settings`.
- **Одлазна пошта (SMTP) и режими активације (као у Joomla-и):**
  - Подешава се у **Подешавања → Пошта (SMTP)** (уз проверу слања пробног писма) и **Подешавања → Аутентификација и друштвене мреже**.
  - Режими активације нових налога: `none` (тренутна активација), `self` (потврда путем линка из писма или спољног SMS модула) и `admin` (потврда контакта + активација од стране администратора у **Систем → Корисници**).
  - Подржан је опоравак лозинке (`/auth?reset_token=...`), проширени профил читаоца (`/profile` са отпремањем фотографије, адресом, личним линком и избором подразумеваног језика интерфејса) и прикључиви уговор `context.sms` за спољне SMS модуле.

---

## Постављање у Production

### 1. Reverse Proxy (Nginx / Caddy) и HTTPS
- Покрећите Node.js иза reverse proxy-ја (Nginx или Caddy) са TLS терминацијом (HTTPS).
- Прослеђујте заглавља `Host`, `X-Forwarded-Proto` и `X-Forwarded-For` (`trust proxy = 1` је укључен).
- Обавезно поставите у `.env` јак `SESSION_SECRET` (најмање 32 знака), `SITE_URL=https://your-domain.example` и сложену лозинку `PG_PASSWORD`.

### 2. Резервне копије (база података и медији)
```bash
# Резервна копија PostgreSQL базе података
pg_dump -U postgres -d taarifa_db -F c -f backup_taarifa_\$(date +%F).dump

# Резервна копија отпремљених медијских фајлова
tar -czf backup_media_\$(date +%F).tar.gz public/media/
```

### 3. Ажурирање Docker инсталације
```bash
git pull origin main
docker compose --profile full up -d --build
```
При покретању контејнера `bin/docker-sync-assets.js` аутоматски ажурира код стандардних модула и тема из слике, чувајући екстерне модуле/теме у волуменима `taarifa_modules` / `taarifa_themes` и прилагођене стилове `assets/css/custom.css`.

### 4. Ажурирање верзије и враћање уназад (без Docker-а)
```bash
# Ажурирање
git pull origin main
npm ci --omit=dev
npm run cli -- db:up
node core/spec/codegen.js

# Враћање последње миграције по потреби
npm run cli -- db:down
```

---

## Тестирање

```bash
# Комплетно покретање свих unit и интеграционих тестова (језгро + сви модули + изолација)
npm test

# Само unit тестови / само интеграциони / само језгро
npm run test:unit
npm run test:integration
npm run test:core

# Провера архитектонских граница (одсуство чврстих увоза)
npm run test:modularity

# Провера конзистентности речника (en, ru, sr, sr-Latn)
npm run lint:i18n:check
# (без --check: npm run lint:i18n)

# Тестови појединачног модула
npm run test:module -- articles
```

---

## Архитектонска правила (обавезна за поштовање)

Да би се очувала модуларност, предвидљивост и чистоћа кода приликом развоја нових функција и модула, неопходно је строго поштовати следећа правила:

### 1. Забрана чврстих увоза (`Modularity Guard`)
- **Језгро (`core/`) НИКАДА не увози из `modules/`.**
- **Модули (`modules/<A>/`) НИКАДА не увозе директно из суседних модула (`modules/<B>/`).**
- Свака интеракција између језгра и модула или између два модула одвија се **искључиво преко уговора и регистара `context`**:
  - Сервиси: `context.services.register('name', service)` / `context.services.get('name')` (уз обавезну проверу на `null`/`undefined`, јер циљни модул може бити искључен).
  - Куке и слотови корисничког интерфејса: `context.registry.add('shellData' | 'adminTopbarModules' | 'contentTags', 'moduleName', fn)`.
  - Логовање и спољна складишта логова: `context.logger.child('moduleName')` и `context.logger.registerTransport('elastic' | 'db', adapter)`.
  - AI обрађивачи: `context.ai.registerHandler(entityType, fn)`, `hasHandler(entityType)`, `translateEntity(...)`.
  - Провајдери категорија, медија, корпе за отпатке, поште и SMS-а: `context.categories`, `context.media`, `context.trash`, `context.mailer`, `context.sms`.

### 2. Јединствена Joomla терминологија
- У коду, бази података, API-ју и корисничком интерфејсу **не користи се** реч „виџет“ (`widget`).
- Блокови који се постављају у слотове шаблона називају се **позициони модули (`position_modules`)**, а проширења горње траке админ панела региструју се преко слота **`adminTopbarModules`**.

### 3. Стандардна структура модула
Сваки модул у `modules/<name>/` мора бити самосталан и садржати `module.json`, `index.js`, `spec/<name>.openapi.yaml`, `migrations/<13-digit-timestamp>_<name>.js`, `locales/{en,ru,sr,sr-Latn}.json`, `views/` и `tests/unit/*.test.js`.

### 4. Рад са базом података и миграцијама
- Сви називи табела у SQL упитима морају бити обавијени у `db.t('table_name')` ради подршке подесивог префикса (`tf_`).
- Називи фајлова миграција морају почињати **13-цифреним Unix timestamp-ом** (на пример `1766397600120_my_feature.js`), а све DDL операције морају бити идемпотентне (`IF NOT EXISTS` / `IF EXISTS`).

### 5. Contract-First API и локализација
- Свака нова API рута се прво описује у `spec/*.openapi.yaml` уз навођење `operationId`, `x-eov-operation-handler` и `x-roles`, након чега се покреће `node core/spec/codegen.js`.
- Сви текстови корисничког интерфејса морају бити издвојени у речнике `locales/{en,ru,sr,sr-Latn}.json` са идентичним скупом кључева у све 4 локале.

### 6. Развој спољних проширења за каталог (`TaarifaCMS/taarifa-extensions`)
1. Сваки екстерни модул или тема објављује се као засебан јавни GitHub репозиторијум (`taarifa-module-<name>` или `taarifa-theme-<name>`) са фајловима у корену репозиторијума, валидним `module.json` или `theme.json`, 4 локале, OpenAPI спецификацијом и релизним тагом `vX.Y.Z`.
2. Аутоматски скенер `scripts/discover-extensions.js` у `TaarifaCMS/taarifa-extensions` аутоматски индексира означене репозиторијуме и поново гради `CATALOG.md` и `catalog.json`.

---

## Лиценца

Пројекат се дистрибуира под лиценцом [Apache-2.0](LICENSE).
