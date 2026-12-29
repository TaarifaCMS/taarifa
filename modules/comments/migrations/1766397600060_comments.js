const env = require('../../../core/server/env');

exports.up = (pgm) => {
  const p = env.db.prefix;

  pgm.sql(`
    CREATE TABLE IF NOT EXISTS ${p}comments (
      id SERIAL PRIMARY KEY,
      article_id INT NOT NULL,
      language_id INT NULL REFERENCES ${p}languages(lang_id) ON DELETE SET NULL,
      user_id INT NULL REFERENCES ${p}users(id) ON DELETE SET NULL,
      author_name VARCHAR(120) NOT NULL,
      author_email VARCHAR(160) NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      state SMALLINT NOT NULL DEFAULT 0,
      ip_address VARCHAR(64) NOT NULL DEFAULT '',
      created TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_${p}comments_article_state ON ${p}comments (article_id, state, created);
  `);
};

exports.down = (pgm) => {
  const p = env.db.prefix;
  pgm.sql(`DROP TABLE IF EXISTS ${p}comments CASCADE;`);
};
