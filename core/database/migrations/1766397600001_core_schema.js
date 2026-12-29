const env = require('../../server/env');

exports.up = (pgm) => {
  const p = env.db.prefix;

  pgm.sql(`
    CREATE TABLE IF NOT EXISTS ${p}config (
      param_key VARCHAR(100) PRIMARY KEY,
      param_value TEXT NOT NULL DEFAULT '',
      param_group VARCHAR(50) NOT NULL DEFAULT 'site',
      description VARCHAR(255) NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS ${p}languages (
      lang_id SERIAL PRIMARY KEY,
      lang_code VARCHAR(16) NOT NULL UNIQUE,
      bcp47 VARCHAR(16) NOT NULL UNIQUE,
      title VARCHAR(50) NOT NULL,
      title_native VARCHAR(50) NOT NULL,
      sef VARCHAR(16) NOT NULL UNIQUE,
      is_default BOOLEAN NOT NULL DEFAULT FALSE,
      published SMALLINT NOT NULL DEFAULT 1,
      ordering INT NOT NULL DEFAULT 0
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_${p}languages_single_default
      ON ${p}languages (is_default) WHERE is_default = TRUE;

    CREATE TABLE IF NOT EXISTS ${p}users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(400) NOT NULL DEFAULT '',
      username VARCHAR(150) NOT NULL UNIQUE,
      email VARCHAR(100) NOT NULL UNIQUE,
      password VARCHAR(100) NOT NULL DEFAULT '',
      role VARCHAR(32) NOT NULL DEFAULT 'reader',
      ui_lang VARCHAR(16) NULL,
      phone VARCHAR(32) NULL,
      auth_provider VARCHAR(32) NOT NULL DEFAULT 'local',
      provider_id VARCHAR(160) NULL,
      avatar_url VARCHAR(500) NOT NULL DEFAULT '',
      block SMALLINT NOT NULL DEFAULT 0,
      banned_until TIMESTAMPTZ NULL,
      ban_reason VARCHAR(255) NOT NULL DEFAULT '',
      "registerDate" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      "lastvisitDate" TIMESTAMPTZ NULL
    );

    CREATE INDEX IF NOT EXISTS idx_${p}users_role ON ${p}users (role);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_${p}users_phone_unique ON ${p}users (phone) WHERE phone IS NOT NULL AND phone <> '';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_${p}users_provider_unique ON ${p}users (auth_provider, provider_id) WHERE provider_id IS NOT NULL AND provider_id <> '';

    CREATE TABLE IF NOT EXISTS ${p}session (
      sid VARCHAR NOT NULL COLLATE "default" PRIMARY KEY,
      sess JSON NOT NULL,
      expire TIMESTAMP(6) NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_${p}session_expire ON ${p}session (expire);

    CREATE TABLE IF NOT EXISTS ${p}categories (
      id SERIAL PRIMARY KEY,
      parent_id INT NOT NULL DEFAULT 0,
      lft INT NOT NULL DEFAULT 0,
      rgt INT NOT NULL DEFAULT 0,
      level INT NOT NULL DEFAULT 1,
      extension VARCHAR(50) NOT NULL DEFAULT 'articles',
      icon VARCHAR(64) NOT NULL DEFAULT '',
      original_language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE RESTRICT,
      published SMALLINT NOT NULL DEFAULT 1,
      ordering INT NOT NULL DEFAULT 0,
      created_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      modified_time TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_${p}categories_extension ON ${p}categories (extension, published);

    CREATE TABLE IF NOT EXISTS ${p}category_translations (
      id SERIAL PRIMARY KEY,
      category_id INT NOT NULL REFERENCES ${p}categories(id) ON DELETE CASCADE,
      language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE RESTRICT,
      extension VARCHAR(50) NOT NULL DEFAULT 'articles',
      title VARCHAR(255) NOT NULL,
      slug VARCHAR(400) NOT NULL,
      path VARCHAR(400) NOT NULL DEFAULT '',
      intro_text TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      meta_title VARCHAR(255) NOT NULL DEFAULT '',
      meta_description VARCHAR(500) NOT NULL DEFAULT '',
      meta_keywords VARCHAR(500) NOT NULL DEFAULT '',
      og_image VARCHAR(500) NOT NULL DEFAULT '',
      noindex BOOLEAN NOT NULL DEFAULT FALSE,
      status VARCHAR(16) NOT NULL DEFAULT 'draft',
      source_hash VARCHAR(64) NOT NULL DEFAULT '',
      translated_by VARCHAR(32) NOT NULL DEFAULT 'human',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_${p}cat_tr_status CHECK (status IN ('draft', 'machine', 'reviewed', 'published')),
      UNIQUE (category_id, language_id),
      UNIQUE (extension, language_id, slug)
    );

    CREATE TABLE IF NOT EXISTS ${p}redirects (
      id SERIAL PRIMARY KEY,
      source_path VARCHAR(500) NOT NULL UNIQUE,
      target_path VARCHAR(500) NOT NULL,
      status_code SMALLINT NOT NULL DEFAULT 301,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
};

exports.down = (pgm) => {
  const p = env.db.prefix;
  pgm.sql(`
    DROP TABLE IF EXISTS ${p}redirects CASCADE;
    DROP TABLE IF EXISTS ${p}category_translations CASCADE;
    DROP TABLE IF EXISTS ${p}categories CASCADE;
    DROP TABLE IF EXISTS ${p}session CASCADE;
    DROP TABLE IF EXISTS ${p}users CASCADE;
    DROP TABLE IF EXISTS ${p}languages CASCADE;
    DROP TABLE IF EXISTS ${p}config CASCADE;
  `);
};
