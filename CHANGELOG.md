# Changelog

All notable changes to **Taarifa CMS** are documented in this file.

## [0.1.0-beta.1] - 2027-01-01

### Added
- Standalone core on Node.js (Express), PostgreSQL and EJS with a Joomla-style architecture of extensible managers (`CategoryManager`, `MediaManager`, `AiManager`, `LoggerManager`, `TrashManager`, `MailerManager`, `SmsManager`).
- Multilingual out of the box (`en`, `ru`, `sr`, `sr-Latn`) with SEF URL prefixes, a shared translation layer and an AI content translator.
- Contract-first OpenAPI 3.0 specifications (`**/spec/*.openapi.yaml`) and TypeScript DTO generation (`node core/spec/codegen.js`).
- Extension catalog and manager (`modules/extensions`) for installing modules and themes from an external registry or `.zip` archives, with Zip Slip protection.
- Reader registration and sign-in by email, phone number, Google OAuth, Facebook OAuth and Telegram Login Widget.
- Outgoing email (SMTP) with a connection check in the admin panel, 3 activation modes for new accounts (`none`, `self`, `admin`), password recovery and an extended reader profile (`/profile`) with avatar upload.
- Role-based access (`admin`, `moderator`, `author`, `reader`), a shared trash for deleted content (`modules/trash`) and daily rotation of structured logs (`modules/system-logs`).

### Known limitations (0.1.0-beta.1)
- **SMS codes and confirmation tokens:** verification and password reset use 64-character cryptographically strong hex tokens. They suit email links or automated handling by an external SMS gateway, but are not meant to be typed in by hand. No SMS gateway driver is bundled; one is plugged in through the `context.sms` contract.
- **OAuth account linking:** signing in with Google, Facebook or Telegram creates a separate provider account and does not automatically merge it with an existing local account that has the same email.
- **Content Security Policy (CSP):** a strict global CSP without `'unsafe-inline'` for public pages and the admin panel is planned for a later release. Uploaded SVG files and `/media/vectors/` are already sanitized and served with `Content-Security-Policy: default-src 'none'; sandbox`.
- **Transitive `glob` dependency in `node-pg-migrate`:** `npm audit` reports 2 `moderate` findings in the `glob` package used by the `node-pg-migrate` CLI migrator. The HTTP server runtime is not affected, and there are no high or critical findings.
