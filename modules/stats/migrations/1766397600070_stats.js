const env = require('../../../core/server/env');

exports.up = (pgm) => {
  const p = env.db.prefix;
  pgm.sql(`
    CREATE TABLE IF NOT EXISTS ${p}page_views (
      id SERIAL PRIMARY KEY,
      visitor_hash VARCHAR(64) NOT NULL,
      user_id INT NULL,
      is_guest SMALLINT NOT NULL DEFAULT 1,
      path VARCHAR(500) NOT NULL,
      page_title VARCHAR(300) NOT NULL DEFAULT '',
      article_id INT NULL,
      device_type VARCHAR(32) NOT NULL DEFAULT 'desktop',
      os_name VARCHAR(64) NOT NULL DEFAULT 'Unknown',
      browser_name VARCHAR(64) NOT NULL DEFAULT 'Unknown',
      duration_sec INT NOT NULL DEFAULT 0,
      created TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_${p}page_views_created ON ${p}page_views (created);
    CREATE INDEX IF NOT EXISTS idx_${p}page_views_visitor ON ${p}page_views (visitor_hash);

    CREATE TABLE IF NOT EXISTS ${p}analytics_events (
      id SERIAL PRIMARY KEY,
      event_type VARCHAR(64) NOT NULL,
      target_id INT NULL,
      meta VARCHAR(255) NOT NULL DEFAULT '',
      visitor_hash VARCHAR(64) NOT NULL DEFAULT '',
      created TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_${p}analytics_events_type ON ${p}analytics_events (event_type, created);
  `);
};

exports.down = (pgm) => {
  const p = env.db.prefix;
  pgm.sql(`
    DROP TABLE IF EXISTS ${p}analytics_events CASCADE;
    DROP TABLE IF EXISTS ${p}page_views CASCADE;
  `);
};
