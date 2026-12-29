const db = require('../database/pool');

async function getAllAsMap() {
  const { rows } = await db.query(`SELECT param_key, param_value FROM ${db.t('config')}`);
  const config = {};
  for (const row of rows) {
    config[row.param_key] = row.param_value;
  }
  return config;
}

async function upsertMany(entries) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    for (const [key, value] of Object.entries(entries)) {
      if (value === undefined) continue;
      await client.query(
        `INSERT INTO ${db.t('config')} (param_key, param_value, updated_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (param_key) DO UPDATE SET param_value = EXCLUDED.param_value, updated_at = NOW()`,
        [key, String(value)]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { getAllAsMap, upsertMany };
