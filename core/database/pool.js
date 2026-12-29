const { Pool } = require('pg');
const env = require('../server/env');

const pool = new Pool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  max: Number(process.env.DB_POOL_MAX) || 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  statement_timeout: 15_000,
  query_timeout: 15_000
});

pool.on('error', (err) => {
  console.error('[PostgreSQL] Idle client error in pool:', err);
});

module.exports = {
  pool,
  prefix: env.db.prefix,
  t: (tableName) => `${env.db.prefix}${tableName}`,
  query: (text, params) => pool.query(text, params),
  getClient: () => pool.connect(),
  end: () => pool.end()
};
