require('dotenv').config();

function resolveDbPrefix() {
  const cliArg = process.argv.find((arg) => arg.startsWith('--prefix='));
  const rawPrefix = cliArg ? cliArg.split('=')[1] : (process.env.DB_PREFIX || 'tf_');

  if (!/^[a-zA-Z0-9_]+$/.test(rawPrefix)) {
    throw new Error(`Invalid DB prefix: "${rawPrefix}". Use only latin letters, digits and "_".`);
  }

  return rawPrefix;
}

module.exports = {
  port: parseInt(process.env.PORT, 10) || 3000,
  sessionSecret: process.env.SESSION_SECRET || 'change_me_to_a_strong_random_secret',
  db: {
    host: process.env.PG_HOST || 'localhost',
    port: parseInt(process.env.PG_PORT, 10) || 5432,
    user: process.env.PG_USER || 'postgres',
    password: process.env.PG_PASSWORD || 'postgres',
    database: process.env.PG_DATABASE || 'taarifa_db',
    prefix: resolveDbPrefix()
  }
};
