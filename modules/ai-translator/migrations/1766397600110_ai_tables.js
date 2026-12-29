const env = require('../../../core/server/env');

exports.up = (pgm) => {
  const p = env.db.prefix;

  pgm.sql(`
    CREATE TABLE IF NOT EXISTS ${p}ai_jobs (
      id SERIAL PRIMARY KEY,
      entity_type VARCHAR(32) NOT NULL,
      entity_id INT NOT NULL,
      source_language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE CASCADE,
      target_language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE CASCADE,
      status VARCHAR(16) NOT NULL DEFAULT 'pending',
      attempts INT NOT NULL DEFAULT 0,
      force_overwrite BOOLEAN NOT NULL DEFAULT FALSE,
      error_message TEXT NOT NULL DEFAULT '',
      requested_by INT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      started_at TIMESTAMPTZ NULL,
      finished_at TIMESTAMPTZ NULL
    );

    CREATE INDEX IF NOT EXISTS idx_${p}ai_jobs_status ON ${p}ai_jobs (status, created_at ASC);

    CREATE TABLE IF NOT EXISTS ${p}ai_usage (
      id SERIAL PRIMARY KEY,
      job_id INT NULL REFERENCES ${p}ai_jobs(id) ON DELETE SET NULL,
      user_id INT NULL,
      provider VARCHAR(64) NOT NULL DEFAULT '',
      model VARCHAR(128) NOT NULL DEFAULT '',
      prompt_tokens INT NOT NULL DEFAULT 0,
      completion_tokens INT NOT NULL DEFAULT 0,
      total_tokens INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_${p}ai_usage_created ON ${p}ai_usage (created_at DESC);

    CREATE TABLE IF NOT EXISTS ${p}ai_glossary (
      id SERIAL PRIMARY KEY,
      source_language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE CASCADE,
      target_language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE CASCADE,
      source_term VARCHAR(255) NOT NULL,
      target_term VARCHAR(255) NOT NULL,
      UNIQUE (source_language_id, target_language_id, source_term)
    );
  `);
};

exports.down = (pgm) => {
  const p = env.db.prefix;
  pgm.sql(`
    DROP TABLE IF EXISTS ${p}ai_glossary CASCADE;
    DROP TABLE IF EXISTS ${p}ai_usage CASCADE;
    DROP TABLE IF EXISTS ${p}ai_jobs CASCADE;
  `);
};
