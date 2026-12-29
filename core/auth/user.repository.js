const db = require('../database/pool');

function normalizePhone(raw) {
  const digits = String(raw || '').replace(/[^\d+]/g, '');
  return digits.length >= 7 ? digits : '';
}

async function findByUsername(username) {
  const { rows } = await db.query(
    `SELECT id, name, username, email, password, role, block, banned_until, ban_reason
     FROM ${db.t('users')} WHERE username = $1`,
    [username]
  );
  return rows[0] || null;
}

async function findById(id) {
  const { rows } = await db.query(
    `SELECT id, name, username, email, phone, role, block, banned_until, ban_reason
     FROM ${db.t('users')} WHERE id = $1`,
    [id]
  );
  return rows[0] || null;
}

async function updateLastVisit(id) {
  await db.query(`UPDATE ${db.t('users')} SET "lastvisitDate" = NOW() WHERE id = $1`, [id]);
}

async function findByEmailOrPhone(login) {
  const clean = String(login || '').trim().toLowerCase();
  const phone = normalizePhone(clean);
  const { rows } = await db.query(
    `SELECT * FROM ${db.t('users')}
     WHERE LOWER(email) = $1 OR ($2 <> '' AND phone = $2)
     LIMIT 1`,
    [clean, phone]
  );
  return rows[0] || null;
}

async function findByProvider(provider, providerId) {
  const { rows } = await db.query(
    `SELECT * FROM ${db.t('users')}
     WHERE auth_provider = $1 AND provider_id = $2
     LIMIT 1`,
    [provider, String(providerId)]
  );
  return rows[0] || null;
}

async function createLocalUser({ name, email = '', phone = '', passwordHash }) {
  const username = email || phone || `reader_${Date.now()}`;
  const { rows } = await db.query(
    `INSERT INTO ${db.t('users')} (name, username, email, phone, password, role, auth_provider, block, "registerDate")
     VALUES ($1, $2, $3, $4, $5, 'reader', 'local', 0, NOW())
     RETURNING id, name, username, email, phone, role, auth_provider, avatar_url`,
    [name, username, email, phone || null, passwordHash]
  );
  return rows[0];
}

async function upsertOAuthUser({ provider, providerId, name, email = '', avatarUrl = '' }) {
  const existing = await findByProvider(provider, providerId);
  if (existing) {
    const { rows } = await db.query(
      `UPDATE ${db.t('users')}
       SET name = COALESCE(NULLIF($1, ''), name),
           avatar_url = COALESCE(NULLIF($2, ''), avatar_url),
           "lastvisitDate" = NOW()
       WHERE id = $3
       RETURNING id, name, username, email, phone, role, auth_provider, avatar_url, block, banned_until, ban_reason`,
      [name, avatarUrl, existing.id]
    );
    return rows[0];
  }

  const username = `${provider}_${providerId}`;
  const safeEmail = email || `${username}@oauth.local`;
  const { rows } = await db.query(
    `INSERT INTO ${db.t('users')} (name, username, email, password, role, auth_provider, provider_id, avatar_url, block, "registerDate")
     VALUES ($1, $2, $3, '', 'reader', $4, $5, $6, 0, NOW())
     RETURNING id, name, username, email, phone, role, auth_provider, avatar_url, block, banned_until, ban_reason`,
    [name || username, username, safeEmail, provider, String(providerId), avatarUrl]
  );
  return rows[0];
}

async function findAllUsers(limit = 200) {
  const { rows } = await db.query(
    `SELECT id, name, username, email, phone, role, auth_provider, block, banned_until, ban_reason, "registerDate", "lastvisitDate"
     FROM ${db.t('users')}
     ORDER BY id ASC
     LIMIT $1`,
    [limit]
  );
  return rows;
}

async function updateUserModeration(id, { role, block, ban_hours, ban_reason = '' }) {
  const params = [role || null, id];
  let banSql = '';

  if (ban_hours !== undefined) {
    const hrs = Number(ban_hours);
    if (hrs === 0) {
      banSql = `, block = 0, banned_until = NULL, ban_reason = ''`;
    } else if (hrs < 0) {
      params.push(ban_reason);
      banSql = `, block = 1, banned_until = NULL, ban_reason = $${params.length}`;
    } else {
      params.push(ban_reason, hrs);
      banSql = `, block = 0, banned_until = NOW() + ($${params.length} * INTERVAL '1 hour'), ban_reason = $${params.length - 1}`;
    }
  } else if (block !== undefined) {
    params.push(Number(block));
    banSql = `, block = $${params.length}::smallint`;
  }

  const { rows } = await db.query(
    `UPDATE ${db.t('users')}
     SET role = COALESCE($1, role) ${banSql}
     WHERE id = $2
     RETURNING id, name, username, email, phone, role, block, banned_until, ban_reason`,
    params
  );
  return rows[0] || null;
}

async function removeUser(id) {
  await db.query(`DELETE FROM ${db.t('users')} WHERE id = $1`, [id]);
}

module.exports = {
  normalizePhone,
  findByUsername,
  findById,
  updateLastVisit,
  findByEmailOrPhone,
  findByProvider,
  createLocalUser,
  upsertOAuthUser,
  findAllUsers,
  updateUserModeration,
  removeUser
};
