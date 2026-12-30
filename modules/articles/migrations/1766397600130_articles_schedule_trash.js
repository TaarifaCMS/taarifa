const env = require('../../../core/server/env');

exports.up = (pgm) => {
  const p = env.db.prefix;
  pgm.sql(`
    ALTER TABLE ${p}articles ADD COLUMN IF NOT EXISTS publish_up TIMESTAMPTZ NULL;
    ALTER TABLE ${p}articles ADD COLUMN IF NOT EXISTS publish_down TIMESTAMPTZ NULL;
    CREATE INDEX IF NOT EXISTS idx_${p}articles_schedule
      ON ${p}articles (state, publish_up, publish_down);
  `);
};

exports.down = (pgm) => {
  const p = env.db.prefix;
  pgm.sql(`
    DROP INDEX IF EXISTS idx_${p}articles_schedule;
  `);
};
