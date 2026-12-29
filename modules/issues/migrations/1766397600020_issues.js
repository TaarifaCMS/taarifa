const env = require('../../../core/server/env');

exports.up = (pgm) => {
  const p = env.db.prefix;

  pgm.sql(`
    CREATE TABLE IF NOT EXISTS ${p}issues (
      id SERIAL PRIMARY KEY,
      number VARCHAR(64) NOT NULL,
      published_date DATE NOT NULL DEFAULT CURRENT_DATE,
      period_type VARCHAR(16) NOT NULL DEFAULT 'weekly',
      is_current BOOLEAN NOT NULL DEFAULT FALSE,
      state SMALLINT NOT NULL DEFAULT 1,
      created TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_${p}issues_period CHECK (period_type IN ('daily', 'weekly', 'monthly', 'yearly', 'special'))
    );

    CREATE INDEX IF NOT EXISTS idx_${p}issues_current ON ${p}issues (is_current, state, published_date DESC);

    CREATE TABLE IF NOT EXISTS ${p}issue_translations (
      id SERIAL PRIMARY KEY,
      issue_id INT NOT NULL REFERENCES ${p}issues(id) ON DELETE CASCADE,
      language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE RESTRICT,
      title VARCHAR(255) NOT NULL,
      slug VARCHAR(255) NOT NULL,
      status VARCHAR(16) NOT NULL DEFAULT 'published',
      source_hash VARCHAR(64) NOT NULL DEFAULT '',
      translated_by VARCHAR(32) NOT NULL DEFAULT 'human',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (issue_id, language_id)
    );
  `);
};

exports.down = (pgm) => {
  const p = env.db.prefix;
  pgm.sql(`
    DROP TABLE IF EXISTS ${p}issue_translations CASCADE;
    DROP TABLE IF EXISTS ${p}issues CASCADE;
  `);
};
