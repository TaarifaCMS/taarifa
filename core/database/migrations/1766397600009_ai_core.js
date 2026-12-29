const env = require('../../server/env');

exports.up = (pgm) => {
  const p = env.db.prefix;

  pgm.sql(`
    CREATE TABLE IF NOT EXISTS ${p}ai_jobs (
      id BIGSERIAL PRIMARY KEY,
      entity_type VARCHAR(32) NOT NULL,
      entity_id INT NOT NULL,
      source_language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE CASCADE,
      target_language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE CASCADE,
      status VARCHAR(16) NOT NULL DEFAULT 'pending',
      force_overwrite BOOLEAN NOT NULL DEFAULT FALSE,
      requested_by INT NULL REFERENCES ${p}users(id) ON DELETE SET NULL,
      attempts INT NOT NULL DEFAULT 0,
      error_message TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      started_at TIMESTAMPTZ NULL,
      finished_at TIMESTAMPTZ NULL,
      CONSTRAINT chk_${p}ai_jobs_status CHECK (status IN ('pending', 'processing', 'completed', 'failed'))
    );

    CREATE INDEX IF NOT EXISTS idx_${p}ai_jobs_queue ON ${p}ai_jobs (status, created_at);
    CREATE INDEX IF NOT EXISTS idx_${p}ai_jobs_entity ON ${p}ai_jobs (entity_type, entity_id);

    CREATE TABLE IF NOT EXISTS ${p}ai_usage (
      id BIGSERIAL PRIMARY KEY,
      job_id BIGINT NULL REFERENCES ${p}ai_jobs(id) ON DELETE SET NULL,
      user_id INT NULL REFERENCES ${p}users(id) ON DELETE SET NULL,
      provider VARCHAR(32) NOT NULL,
      model VARCHAR(64) NOT NULL,
      prompt_tokens INT NOT NULL DEFAULT 0,
      completion_tokens INT NOT NULL DEFAULT 0,
      total_tokens INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_${p}ai_usage_created ON ${p}ai_usage (created_at);
    CREATE INDEX IF NOT EXISTS idx_${p}ai_usage_user ON ${p}ai_usage (user_id, created_at);

    CREATE TABLE IF NOT EXISTS ${p}ai_glossary (
      id SERIAL PRIMARY KEY,
      source_language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE CASCADE,
      target_language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE CASCADE,
      source_term VARCHAR(255) NOT NULL,
      target_term VARCHAR(255) NOT NULL,
      notes VARCHAR(500) NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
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
