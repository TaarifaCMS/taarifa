const env = require('../../../core/server/env');

exports.up = (pgm) => {
  const p = env.db.prefix;
  pgm.sql(`
    CREATE TABLE IF NOT EXISTS ${p}banners (
      id SERIAL PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      position VARCHAR(32) NOT NULL DEFAULT 'right',
      banner_type VARCHAR(16) NOT NULL DEFAULT 'image',
      image_url VARCHAR(500) NOT NULL DEFAULT '',
      click_url VARCHAR(500) NOT NULL DEFAULT '#',
      custom_html TEXT NOT NULL DEFAULT '',
      max_width INT NOT NULL DEFAULT 0,
      max_height INT NOT NULL DEFAULT 0,
      state SMALLINT NOT NULL DEFAULT 1,
      ordering INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
};

exports.down = (pgm) => {
  const p = env.db.prefix;
  pgm.sql(`DROP TABLE IF EXISTS ${p}banners CASCADE;`);
};
