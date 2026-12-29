const env = require('../../../core/server/env');

exports.up = (pgm) => {
  const p = env.db.prefix;

  pgm.sql(`
    CREATE TABLE IF NOT EXISTS ${p}articles (
      id SERIAL PRIMARY KEY,
      catid INT NOT NULL DEFAULT 0,
      issue_id INT NULL,
      original_language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE RESTRICT,
      state SMALLINT NOT NULL DEFAULT 1,
      featured SMALLINT NOT NULL DEFAULT 0,
      allow_comments SMALLINT NOT NULL DEFAULT 1,
      access INT NOT NULL DEFAULT 1,
      ordering INT NOT NULL DEFAULT 0,
      hits INT NOT NULL DEFAULT 0,
      version INT NOT NULL DEFAULT 1,
      images TEXT NOT NULL DEFAULT '{}',
      urls TEXT NOT NULL DEFAULT '{}',
      attribs TEXT NOT NULL DEFAULT '{}',
      created TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_by INT NOT NULL DEFAULT 0,
      created_by_alias VARCHAR(255) NOT NULL DEFAULT '',
      modified TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      modified_by INT NOT NULL DEFAULT 0,
      publish_up TIMESTAMPTZ NULL,
      publish_down TIMESTAMPTZ NULL
    );

    CREATE INDEX IF NOT EXISTS idx_${p}articles_catid ON ${p}articles (catid, state);
    CREATE INDEX IF NOT EXISTS idx_${p}articles_state ON ${p}articles (state, created DESC);
    CREATE INDEX IF NOT EXISTS idx_${p}articles_issue ON ${p}articles (issue_id, state);
    CREATE INDEX IF NOT EXISTS idx_${p}articles_featured ON ${p}articles (featured, state, created DESC);
    CREATE INDEX IF NOT EXISTS idx_${p}articles_hits ON ${p}articles (hits DESC);

    CREATE TABLE IF NOT EXISTS ${p}article_translations (
      id SERIAL PRIMARY KEY,
      article_id INT NOT NULL REFERENCES ${p}articles(id) ON DELETE CASCADE,
      language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE RESTRICT,
      title VARCHAR(255) NOT NULL,
      slug VARCHAR(400) NOT NULL,
      introtext TEXT NOT NULL DEFAULT '',
      "fulltext" TEXT NOT NULL DEFAULT '',
      meta_title VARCHAR(255) NOT NULL DEFAULT '',
      meta_description VARCHAR(500) NOT NULL DEFAULT '',
      meta_keywords VARCHAR(500) NOT NULL DEFAULT '',
      og_image VARCHAR(500) NOT NULL DEFAULT '',
      noindex BOOLEAN NOT NULL DEFAULT FALSE,
      status VARCHAR(16) NOT NULL DEFAULT 'draft',
      source_hash VARCHAR(64) NOT NULL DEFAULT '',
      translated_by VARCHAR(32) NOT NULL DEFAULT 'human',
      hits INT NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_${p}art_tr_status CHECK (status IN ('draft', 'machine', 'reviewed', 'published')),
      UNIQUE (article_id, language_id),
      UNIQUE (language_id, slug)
    );

    CREATE INDEX IF NOT EXISTS idx_${p}art_tr_lang_status ON ${p}article_translations (language_id, status);
    CREATE INDEX IF NOT EXISTS idx_${p}art_tr_fts ON ${p}article_translations
      USING GIN (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(introtext, '') || ' ' || coalesce("fulltext", '')));
  `);
};

exports.down = (pgm) => {
  const p = env.db.prefix;
  pgm.sql(`
    DROP TABLE IF EXISTS ${p}article_translations CASCADE;
    DROP TABLE IF EXISTS ${p}articles CASCADE;
  `);
};
