# Taarifa CMS

> **Language / Язык / Језик:** **English** | [Русский](README.ru.md) | [Српски](README.sr.md)

**Taarifa CMS** is a modular, multilingual Content Management System for digital media, newsrooms, portals, and content projects, built on **Node.js (Express)**, **PostgreSQL**, and **EJS** around **Joomla architectural principles** (isolated pluggable modules, open provider contracts, and switchable themes) with a built-in **AI editorial assistant**.

## Built-in AI Assistant

- **Configure your assistant:** Connect OpenAI, Anthropic, Google Gemini, OpenRouter, or any OpenAI-compatible API directly in the admin panel, configure system prompts, and manage an editorial glossary.
- **Translate content with AI:** Translate articles, categories, menus, and reader polls into target languages in one click via a background job queue with long-HTML chunking, token usage tracking, and automatic translation of embedded polls (`[[poll:ID]]`).
- **Generate SEO metadata from your article:** Automatically generate `meta_title`, `meta_description`, and keywords based on the content of your article, section, or poll, respecting character limits and language script rules.

---

## Table of Contents

- [Built-in AI Assistant](#built-in-ai-assistant)
- [Key Features](#key-features)
- [Project Structure](#project-structure)
- [Quick Start](#quick-start)
- [Environment Variables](#environment-variables)
- [Reader Authentication & OAuth](#reader-authentication--oauth)
- [Production Deployment](#production-deployment)
- [Testing](#testing)
- [Architectural Rules](#architectural-rules)
  - [Developing External Extensions](#6-developing-external-extensions-for-the-catalog-taarifacmstaarifa-extensions)
- [License](#license)

---

## Key Features

- **Multilingual Out of the Box (`en`, `ru`, `sr`, `sr-Latn`):**
  - Unified entity translation layer (`translations.repository.js`), SEF URL prefixes (`/en/`, `/ru/`, `/sr/`, `/sr-latn/`), and automatic/manual Serbian Cyrillic-Latin transliteration.
- **Zero-Coupling Modular Architecture:**
  - The core (`core/`) boots and runs **with zero modules installed** (`modules/`).
  - Any module can be enabled/disabled in `module.json` or physically removed from disk without breaking the core or sibling modules.
- **Extensions Catalog & Manager (`modules/extensions`):**
  - Install modules and themes from an external registry (`TaarifaCMS/taarifa-extensions`) or `.zip` archives with manifest validation, Zip Slip protection, automatic `.git/info/exclude` registration, and official catalog URL reset.
- **Joomla-Style Extensions & Contracts:**
  - Extensible core managers (`CategoryManager`, `MediaManager`, `AiManager`, `LoggerManager`, `TrashManager`, `MailerManager`, `SmsManager`) with contract validation and safe `fallback` to the default implementation on custom provider/transport failure.
  - Slot and hook registry (`context.registry`): `shellData`, `adminTopbarModules`, `contentTags`.
  - Position modules (`position_modules`) instead of legacy "widgets".
  - Switchable themes (`themes/default`, `themes/editorial-clean`, child themes via `fallbackTheme`) with Joomla-style module template overrides.
- **Structured Logging & Retention (`core/logger` + `system-logs`):**
  - Log levels (`debug`, `info`, `warn`, `error`), scoped child loggers (`context.logger.child("scope")`), end-to-end `X-Request-Id` HTTP tracing, and automatic secret redaction (`password`, `api_key`, `token`, `authorization`, etc.).
  - Pluggable storage transports (`context.logger.registerTransport("elastic" | "db" | ..., adapter)`) with safe error isolation and daily NDJSON log rotation (`logs/taarifa-YYYY-MM-DD.log`) with automatic cleanup (`log_retention_days`).
- **Contract-First OpenAPI 3.0 & TypeScript DTOs:**
  - Core and modules describe their REST API endpoints in `**/spec/*.openapi.yaml`.
  - `node core/spec/codegen.js` merges core and module specifications, validates requests via `express-openapi-validator`, and generates TypeScript types in `generated/`.
- **Built-in AI Engine (`core/ai` + `ai-translator` + `ai-seo`):**
  - Supports OpenAI, Anthropic, Google Gemini, OpenRouter, and any OpenAI-compatible API.
  - Background translation queue (`ai_jobs`) with HTML chunking, editorial glossary (`ai_glossary`), token accounting (`ai_usage`), embedded poll translation `[[poll:ID]]`, and AI SEO metadata generation.

---

## Project Structure

```text
taarifa/
├── admin/                  # Admin shell and shared partials
├── bin/
│   ├── www.js              # HTTP server entrypoint
│   ├── cli.js              # CLI utilities (db:up, db:down, db:reset, admin:create)
│   ├── lint-i18n.js        # Locale dictionary consistency linter
│   └── test.js             # Unified unit and integration test runner
├── core/                   # Autonomous system core (NEVER depends on modules/)
│   ├── ai/                 # AiManager, LLM client, job queue, provider registry
│   ├── auth/               # Authentication, sessions, RBAC (admin, moderator, author, reader)
│   ├── categories/         # CategoryManager and default category tree provider
│   ├── database/           # PostgreSQL pool (db.t("table")), node-pg-migrate runner
│   ├── events/             # App context (createCoreContext), service & hook registries
│   ├── i18n/               # Dictionary loader and entity translations repository
│   ├── languages/          # Site language management
│   ├── locales/            # Core translation dictionaries (en, ru, sr, sr-Latn)
│   ├── logger/             # LoggerManager, secret redaction, Console/File transports
│   ├── mailer/             # MailerManager and SMTP transport
│   ├── media/              # MediaManager, SVG sanitizer, and local upload adapter
│   ├── module-loader/      # Automatic module discovery and mounting
│   ├── server/             # Express app, error handling (AppError), asyncHandler
│   ├── sms/                # SmsManager contract for external SMS gateway modules
│   ├── trash/              # TrashManager and trash provider registry
│   ├── settings/           # Global site settings
│   ├── spec/               # Core OpenAPI specification and codegen.js
│   ├── tests/              # Core tests, modularity guard, and module isolation tests
│   ├── theme-engine/       # Theme renderer, layout grid builder, and module admin views
│   └── utils/              # Slugify, transliteration, secret encryption
├── generated/              # Auto-generated OpenAPI specification and TypeScript DTOs
├── logs/                   # Daily NDJSON log files (gitignored)
├── modules/                # Pluggable functional modules
│   ├── ai-seo/             # AI SEO audit and metadata generation
│   ├── ai-translator/      # AI content translator, LLM settings, and job queue
│   ├── articles/           # Articles, tabbed translation editor, scheduling (publish_up/down), search, RSS
│   ├── banners/            # Ad slots and banners
│   ├── comments/           # Reader comments and moderation
│   ├── extensions/         # Extensions catalog & manager (install modules/themes from registry or ZIP)
│   ├── configurator/       # Position module configurator, presets (presets/), and ZIP export/import
│   ├── issues/             # Issues / periodical editions
│   ├── menus/              # Multi-level navigation menus
│   ├── polls/              # Reader polls and voting
│   ├── stats/              # View analytics and CSV export
│   ├── system-logs/        # System log viewer, filtering, and retention policy
│   └── trash/              # Unified trash manager with restore and permanent delete
├── public/                 # Public static assets (admin assets, uploaded media, vendor)
└── themes/                 # Switchable public themes (default, editorial-clean)
```

---

## Quick Start

### 1. Requirements
- **Node.js** `>= 22.x` (**Node 24 LTS** recommended)
- **PostgreSQL** `>= 14.x` (or Docker Compose)

### 2. Installation & Environment Setup
```bash
npm install
cp .env.example .env
```
Configure PostgreSQL credentials (`PG_HOST`, `PG_PORT`, `PG_DATABASE`, `PG_USER`, `PG_PASSWORD`, `DB_PREFIX=tf_`) and secrets (`SESSION_SECRET`, optional `AI_SECRET_KEY`) in `.env`. Optionally start PostgreSQL via Docker:
```bash
npm run db:docker:up   # PostgreSQL only for local development
# stop: npm run db:docker:down

# Or run the full stack (PostgreSQL + auto-migrations + Taarifa CMS):
docker compose --profile full up -d --build
```

### 3. Apply Migrations, Create Admin & Generate OpenAPI Types
```bash
npm run cli -- db:up
npm run cli -- admin:create admin <STRONG_ADMIN_PASSWORD> admin@example.com
node core/spec/codegen.js
```
Additional CLI commands (all support `--prefix=tf_`):
```bash
npm run cli -- db:down          # rollback last migration
npm run cli -- db:down --all    # rollback all migrations
npm run cli -- db:reset         # full DB rebuild (blocked in NODE_ENV=production)
```

### 4. Start the Server
```bash
# Development mode (with auto-restart)
npm run dev

# Production mode
npm start
```
Once running:
- Public site: `http://localhost:3000`
- Admin panel: `http://localhost:3000/admin`
- Reader login/registration: `http://localhost:3000/auth`
- Healthcheck (Docker/monitoring): `http://localhost:3000/health`
- Swagger UI / OpenAPI JSON (`NODE_ENV !== "production"` only): `http://localhost:3000/api-docs` (`/api/docs` redirects here) and `http://localhost:3000/api/openapi.json`

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP server port |
| `NODE_ENV` | `development` | In `production`: requires strong `SESSION_SECRET`, disables `/api-docs` and `/api/openapi.json`, blocks `db:reset`, sets `cookie.secure` to `"auto"` |
| `SESSION_SECRET` | — | **Required in `production`.** Express session signing secret |
| `AI_SECRET_KEY` | fallback to `SESSION_SECRET` | Encryption key (`AES-256-GCM`) for stored AI API keys |
| `SITE_URL` | `site_url` setting or `req.protocol://host` | Canonical site URL (takes precedence over DB `site_url`); recommended with `https://` for OAuth redirect URIs and Telegram Login Widget |
| `PG_HOST` / `PG_PORT` | `localhost` / `5432` | PostgreSQL host and port |
| `PG_DATABASE` | `taarifa_db` | Database name |
| `PG_USER` / `PG_PASSWORD` | `postgres` / `postgres` | PostgreSQL credentials |
| `DB_PREFIX` | `tf_` | Table prefix (letters, digits, and `_` only) |
| `DB_POOL_MAX` | `20` | Maximum PostgreSQL connection pool size |
| `LOG_LEVEL` | `info` | Minimum log level (`debug`, `info`, `warn`, `error`) |
| `LOG_RETENTION_DAYS` | `14` | Retention days for daily NDJSON logs in `logs/` |
| `GITHUB_TOKEN` | — | Optional token to raise GitHub API rate limits in the Extensions Catalog (`modules/extensions`) |

> **Production note:** Express enables `trust proxy = 1` — behind Nginx/Caddy, forward `X-Forwarded-Proto` and `X-Forwarded-For` headers so secure cookies, `req.protocol`, and rate-limiting work properly.

---

## Reader Authentication & OAuth

Supported on `/auth`:
- **Email or phone number + password** (API: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`; `phone` is optional when `email` is provided and vice versa).
- **Google OAuth** (configured in **Settings -> Auth & Social**): Redirect URI `<SITE_URL>/auth/google/callback`.
- **Facebook OAuth (Graph API v27.0):** Redirect URI `<SITE_URL>/auth/facebook/callback`.
- **Telegram Login Widget:** Set your domain via `@BotFather` (`/setdomain`) and enter `auth_telegram_bot_username` **without `@`**. Callback URL: `<SITE_URL>/auth/telegram/callback` (verifies HMAC-SHA256 signature and `auth_date` freshness within 24h).

Important details:
- **`registration_enabled` toggle (`readers_auth` in Configurator):** when set to `"0"`, both reader registration and login are disabled.
- **Secret protection:** `auth_google_client_secret`, `auth_facebook_app_secret`, `auth_telegram_bot_token`, `smtp_pass`, and `ai_api_key` are stripped from public `res.locals.siteConfig` and masked (`••••••••`) in admin responses.
- **Outbound Mail (SMTP) & Activation Modes (Joomla-style):**
  - Configured in **Settings -> Mail (SMTP)** (with a test email sender) and **Settings -> Auth & Social**.
  - Account activation modes: `none` (instant activation), `self` (verification link via email or external SMS module), and `admin` (contact verification + manual administrator activation in **System -> Users**).
  - Supports password recovery (`/auth?reset_token=...`), an extended reader profile (`/profile` with avatar upload, address, personal link, and default interface language), and a pluggable `context.sms` contract for external SMS providers.

---

## Production Deployment

### 1. Reverse Proxy (Nginx / Caddy) & HTTPS
- Run Node.js behind a reverse proxy (Nginx or Caddy) with TLS termination (HTTPS).
- Forward `Host`, `X-Forwarded-Proto`, and `X-Forwarded-For` headers (`trust proxy = 1` is enabled).
- Set a strong `SESSION_SECRET` (32+ chars), `SITE_URL=https://your-domain.example`, and a strong `PG_PASSWORD` in `.env`.

### 2. Backups (Database & Media)
```bash
# PostgreSQL backup
pg_dump -U postgres -d taarifa_db -F c -f backup_taarifa_\$(date +%F).dump

# Uploaded media backup
tar -czf backup_media_\$(date +%F).tar.gz public/media/
```

### 3. Updating a Docker Deployment
```bash
git pull origin main
docker compose --profile full up -d --build
```
On container startup, `bin/docker-sync-assets.js` updates built-in modules and themes from the image while preserving third-party modules/themes in `taarifa_modules` / `taarifa_themes` and custom stylesheets (`assets/css/custom.css`).

### 4. Updating & Rolling Back (Without Docker)
```bash
# Update
git pull origin main
npm ci --omit=dev
npm run cli -- db:up
node core/spec/codegen.js

# Rollback last migration if needed
npm run cli -- db:down
```

---

## Testing

```bash
# Full unit + integration + module isolation test suite
npm test

# Unit / integration / core suites individually
npm run test:unit
npm run test:integration
npm run test:core

# Architectural boundary guard (zero hard-coupling check)
npm run test:modularity

# Locale consistency check (en, ru, sr, sr-Latn)
npm run lint:i18n:check

# Single module tests
npm run test:module -- articles
```

---

## Architectural Rules

### 1. Zero Hard-Coupling (`Modularity Guard`)
- **Core (`core/`) NEVER imports from `modules/`.**
- **Modules (`modules/<A>/`) NEVER import directly from sibling modules (`modules/<B>/`).**
- All cross-layer and cross-module interactions go **strictly through `context` contracts and registries**:
  - Services: `context.services.register("name", service)` / `context.services.get("name")` (always guard against `null`/`undefined` when a module is disabled).
  - UI hooks & slots: `context.registry.add("shellData" | "adminTopbarModules" | "contentTags", "moduleName", fn)`.
  - Logging & transports: `context.logger.child("moduleName")` and `context.logger.registerTransport("elastic" | "db", adapter)`.
  - AI handlers: `context.ai.registerHandler(entityType, fn)`, `hasHandler(entityType)`, `translateEntity(...)`.
  - Category, media, trash, mailer & SMS contracts: `context.categories`, `context.media`, `context.trash`, `context.mailer`, `context.sms`.

### 2. Unified Joomla Terminology
- Never use the term "widget" in code, DB, API, or UI — layout slot blocks are **position modules (`position_modules`)**, and topbar extensions use **`adminTopbarModules`**.

### 3. Standard Module Structure
Every module in `modules/<name>/` must be self-contained (`module.json`, `index.js`, `spec/<name>.openapi.yaml`, `migrations/<13-digit-timestamp>_<name>.js`, `locales/{en,ru,sr,sr-Latn}.json`, `views/`, `tests/unit/*.test.js`).

### 4. Database & Migrations
- Wrap all SQL table names in `db.t("table_name")` to honor `DB_PREFIX`.
- Prefix migration filenames with a **13-digit Unix timestamp** (`1766397600120_feature.js`) and use idempotent DDL (`IF NOT EXISTS` / `IF EXISTS`).

### 5. Contract-First API & Localization
- Define endpoints in `spec/*.openapi.yaml` (`operationId`, `x-eov-operation-handler`, `x-roles`), then run `node core/spec/codegen.js`.
- Extract all user-facing strings into `locales/{en,ru,sr,sr-Latn}.json` with identical key sets.

### 6. Developing External Extensions for the Catalog (`TaarifaCMS/taarifa-extensions`)
- Package each external module or theme as a standalone public GitHub repository (`taarifa-module-<name>` or `taarifa-theme-<name>`) with root-level files, valid `module.json` or `theme.json`, 4 locales, OpenAPI spec, and GitHub release tags `vX.Y.Z`.
- The catalog scanner (`scripts/discover-extensions.js` in `TaarifaCMS/taarifa-extensions`) automatically indexes tagged repositories and rebuilds `CATALOG.md` and `catalog.json`.

---

## License

Licensed under the [Apache-2.0](LICENSE) License.
