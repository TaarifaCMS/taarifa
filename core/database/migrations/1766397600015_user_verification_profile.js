exports.up = async (pgm) => {
  const prefix = (pgm.options && pgm.options.prefix) || process.env.DB_PREFIX || 'tf_';
  const usersTable = `${prefix}users`;

  pgm.sql(`
    ALTER TABLE "${usersTable}"
      ADD COLUMN IF NOT EXISTS is_activated BOOLEAN NOT NULL DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS activation_token VARCHAR(128),
      ADD COLUMN IF NOT EXISTS activation_expires_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS reset_token VARCHAR(128),
      ADD COLUMN IF NOT EXISTS reset_expires_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS bio TEXT;
  `);

  pgm.sql(`
    CREATE INDEX IF NOT EXISTS "idx_${prefix}users_activation_token"
      ON "${usersTable}" ("activation_token")
      WHERE activation_token IS NOT NULL;
  `);

  pgm.sql(`
    CREATE INDEX IF NOT EXISTS "idx_${prefix}users_reset_token"
      ON "${usersTable}" ("reset_token")
      WHERE reset_token IS NOT NULL;
  `);
};

exports.down = async (pgm) => {
  const prefix = (pgm.options && pgm.options.prefix) || process.env.DB_PREFIX || 'tf_';
  const usersTable = `${prefix}users`;

  pgm.sql(`
    ALTER TABLE "${usersTable}"
      DROP COLUMN IF EXISTS is_activated,
      DROP COLUMN IF EXISTS email_verified_at,
      DROP COLUMN IF EXISTS phone_verified_at,
      DROP COLUMN IF EXISTS activation_token,
      DROP COLUMN IF EXISTS activation_expires_at,
      DROP COLUMN IF EXISTS reset_token,
      DROP COLUMN IF EXISTS reset_expires_at,
      DROP COLUMN IF EXISTS bio;
  `);
};
