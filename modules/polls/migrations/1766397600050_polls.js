const env = require('../../../core/server/env');

exports.up = (pgm) => {
  const p = env.db.prefix;

  pgm.sql(`
    CREATE TABLE IF NOT EXISTS ${p}polls (
      id SERIAL PRIMARY KEY,
      original_language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE RESTRICT,
      scope VARCHAR(16) NOT NULL DEFAULT 'general',
      article_id INT NULL,
      position VARCHAR(32) NOT NULL DEFAULT 'none',
      access_mode VARCHAR(16) NOT NULL DEFAULT 'all',
      allow_multiple SMALLINT NOT NULL DEFAULT 0,
      allow_revote SMALLINT NOT NULL DEFAULT 0,
      results_visibility VARCHAR(16) NOT NULL DEFAULT 'after_vote',
      state SMALLINT NOT NULL DEFAULT 1,
      is_closed SMALLINT NOT NULL DEFAULT 0,
      closes_at TIMESTAMPTZ NULL,
      ordering INT NOT NULL DEFAULT 0,
      views_count INT NOT NULL DEFAULT 0,
      created_by INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_${p}polls_access CHECK (access_mode IN ('all', 'auth_only')),
      CONSTRAINT chk_${p}polls_results CHECK (results_visibility IN ('always', 'after_vote', 'after_close'))
    );

    CREATE INDEX IF NOT EXISTS idx_${p}polls_pos_state ON ${p}polls (position, state, ordering);
    CREATE INDEX IF NOT EXISTS idx_${p}polls_scope ON ${p}polls (scope, state, is_closed);

    CREATE TABLE IF NOT EXISTS ${p}poll_translations (
      id SERIAL PRIMARY KEY,
      poll_id INT NOT NULL REFERENCES ${p}polls(id) ON DELETE CASCADE,
      language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE RESTRICT,
      title VARCHAR(255) NOT NULL,
      slug VARCHAR(400) NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      meta_title VARCHAR(255) NOT NULL DEFAULT '',
      meta_description VARCHAR(500) NOT NULL DEFAULT '',
      meta_keywords VARCHAR(500) NOT NULL DEFAULT '',
      status VARCHAR(16) NOT NULL DEFAULT 'published',
      source_hash VARCHAR(64) NOT NULL DEFAULT '',
      translated_by VARCHAR(32) NOT NULL DEFAULT 'human',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_${p}poll_tr_status CHECK (status IN ('draft', 'machine', 'reviewed', 'published')),
      UNIQUE (poll_id, language_id),
      UNIQUE (language_id, slug)
    );

    CREATE TABLE IF NOT EXISTS ${p}poll_options (
      id SERIAL PRIMARY KEY,
      poll_id INT NOT NULL REFERENCES ${p}polls(id) ON DELETE CASCADE,
      ordering INT NOT NULL DEFAULT 0,
      votes_count INT NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_${p}poll_options_poll ON ${p}poll_options (poll_id, ordering);

    CREATE TABLE IF NOT EXISTS ${p}poll_option_translations (
      id SERIAL PRIMARY KEY,
      option_id INT NOT NULL REFERENCES ${p}poll_options(id) ON DELETE CASCADE,
      language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE RESTRICT,
      label VARCHAR(400) NOT NULL,
      UNIQUE (option_id, language_id)
    );

    CREATE TABLE IF NOT EXISTS ${p}poll_votes (
      id BIGSERIAL PRIMARY KEY,
      poll_id INT NOT NULL REFERENCES ${p}polls(id) ON DELETE CASCADE,
      option_id INT NOT NULL REFERENCES ${p}poll_options(id) ON DELETE CASCADE,
      user_id INT NULL REFERENCES ${p}users(id) ON DELETE SET NULL,
      voter_hash VARCHAR(64) NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_${p}poll_votes_poll_user ON ${p}poll_votes (poll_id, user_id);
    CREATE INDEX IF NOT EXISTS idx_${p}poll_votes_poll_hash ON ${p}poll_votes (poll_id, voter_hash);
  `);
};

exports.down = (pgm) => {
  const p = env.db.prefix;
  pgm.sql(`
    DROP TABLE IF EXISTS ${p}poll_votes CASCADE;
    DROP TABLE IF EXISTS ${p}poll_option_translations CASCADE;
    DROP TABLE IF EXISTS ${p}poll_options CASCADE;
    DROP TABLE IF EXISTS ${p}poll_translations CASCADE;
    DROP TABLE IF EXISTS ${p}polls CASCADE;
  `);
};
