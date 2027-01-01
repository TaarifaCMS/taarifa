exports.up = async (pgm) => {
  const prefix = (pgm.options && pgm.options.prefix) || process.env.DB_PREFIX || 'tf_';
  const usersTable = `${prefix}users`;

  pgm.sql(`
    ALTER TABLE "${usersTable}"
      ADD COLUMN IF NOT EXISTS country VARCHAR(100),
      ADD COLUMN IF NOT EXISTS city VARCHAR(100),
      ADD COLUMN IF NOT EXISTS street VARCHAR(160),
      ADD COLUMN IF NOT EXISTS house VARCHAR(40),
      ADD COLUMN IF NOT EXISTS website_url VARCHAR(255),
      ADD COLUMN IF NOT EXISTS occupation VARCHAR(120),
      ADD COLUMN IF NOT EXISTS birth_date DATE,
      ADD COLUMN IF NOT EXISTS preferred_lang VARCHAR(16);
  `);
};

exports.down = async (pgm) => {
  const prefix = (pgm.options && pgm.options.prefix) || process.env.DB_PREFIX || 'tf_';
  const usersTable = `${prefix}users`;

  pgm.sql(`
    ALTER TABLE "${usersTable}"
      DROP COLUMN IF EXISTS country,
      DROP COLUMN IF EXISTS city,
      DROP COLUMN IF EXISTS street,
      DROP COLUMN IF EXISTS house,
      DROP COLUMN IF EXISTS website_url,
      DROP COLUMN IF EXISTS occupation,
      DROP COLUMN IF EXISTS birth_date,
      DROP COLUMN IF EXISTS preferred_lang;
  `);
};
