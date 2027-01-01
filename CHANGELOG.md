# Changelog

Все заметные изменения в **Taarifa CMS** документируются в этом файле.

## [0.1.0-beta.1] - 2027-01-01

### Добавлено
- Автономное ядро на Node.js (Express), PostgreSQL и EJS с Joomla-архитектурой расширяемых менеджеров (`CategoryManager`, `MediaManager`, `AiManager`, `LoggerManager`, `TrashManager`, `MailerManager`, `SmsManager`).
- Многоязычность из коробки (`en`, `ru`, `sr`, `sr-Latn`) с SEF-префиксами URL, общим слоем переводов и AI-переводчиком контента.
- Contract-First OpenAPI 3.0 спецификации (`**/spec/*.openapi.yaml`) и автогенерация TypeScript DTO (`node core/spec/codegen.js`).
- Каталог и менеджер расширений (`modules/extensions`) для установки модулей и тем из внешнего реестра или `.zip`-архивов с защитой от Zip Slip.
- Регистрация и вход читателей по E-mail, номеру телефона, Google OAuth, Facebook OAuth и Telegram Login Widget.
- Исходящая почта (SMTP) с проверкой соединения из админки, 3 режима активации новых аккаунтов (`none`, `self`, `admin`), восстановление пароля и расширенный личный кабинет читателя (`/profile`) с загрузкой аватара.
- Ролевая модель доступа (`admin`, `moderator`, `author`, `reader`), единая корзина удалённых материалов (`modules/trash`) и ежедневная ротация структурированных логов (`modules/system-logs`).

### Известные ограничения (0.1.0-beta.1)
- **SMS-провайдеры:** в ядре реализован контракт `context.sms`, однако встроенный драйвер конкретного SMS-шлюза не включён — для отправки SMS-кодов требуется внешний модуль расширения.
- **Автоматическая привязка OAuth:** вход через Google, Facebook или Telegram создаёт отдельную учётную запись провайдера и не объединяет её автоматически с существующим локальным аккаунтом по совпадающему e-mail.
- **Content-Security-Policy (CSP):** строгий глобальный CSP без `'unsafe-inline'` для публичных страниц и админ-панели запланирован на следующий релиз (для загружаемых SVG и `/media/vectors/` уже применяется изолированный `Content-Security-Policy: default-src 'none'; sandbox` и санитизация).
- **Транзитивная зависимость `glob` в `node-pg-migrate`:** `npm audit` сообщает о 2 умеренных (`moderate`) предупреждениях в пакете `glob`, используемом внутри CLI-мигратора `node-pg-migrate` (не затрагивает runtime HTTP-сервера; high- и critical-уязвимостей нет).
