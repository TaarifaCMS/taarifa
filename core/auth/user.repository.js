const db = require('../database/pool');

function normalizePhone(raw) {
  const digits = String(raw || '').replace(/[^\d+]/g, '');
  return digits.length >= 7 ? digits : '';
}

async function findByUsername(username) {
  const { rows } = await db.query(
    `SELECT id, name, username, email, password, role, block, is_activated, banned_until, ban_reason
     FROM ${db.t('users')} WHERE username = $1`,
    [username]
  );
  return rows[0] || null;
}

async function findById(id) {
  const { rows } = await db.query(
    `SELECT id, name, username, email, phone, password, role, auth_provider, avatar_url, bio,
            block, is_activated, email_verified_at, phone_verified_at, banned_until, ban_reason,
            "registerDate", "lastvisitDate"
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

async function findByActivationToken(token) {
  const clean = String(token || '').trim();
  if (!clean) return null;
  const { rows } = await db.query(
    `SELECT * FROM ${db.t('users')}
     WHERE activation_token = $1
       AND (activation_expires_at IS NULL OR activation_expires_at > NOW())
     LIMIT 1`,
    [clean]
  );
  return rows[0] || null;
}

async function findByResetToken(token) {
  const clean = String(token || '').trim();
  if (!clean) return null;
  const { rows } = await db.query(
    `SELECT * FROM ${db.t('users')}
     WHERE reset_token = $1
       AND reset_expires_at > NOW()
     LIMIT 1`,
    [clean]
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

async function createLocalUser({
  name,
  email = '',
  phone = '',
  passwordHash,
  isActivated = true,
  activationToken = null,
  activationExpiresAt = null
}) {
  const username = email || phone || `reader_${Date.now()}`;
  const { rows } = await db.query(
    `INSERT INTO ${db.t('users')} (
       name, username, email, phone, password, role, auth_provider,
       block, is_activated, activation_token, activation_expires_at, "registerDate"
     )
     VALUES ($1, $2, $3, $4, $5, 'reader', 'local', 0, $6, $7, $8, NOW())
     RETURNING id, name, username, email, phone, role, auth_provider, avatar_url, bio, is_activated`,
    [name, username, email, phone || null, passwordHash, Boolean(isActivated), activationToken, activationExpiresAt]
  );
  return rows[0];
}

async function setActivationToken(id, token, expiresAt) {
  await db.query(
    `UPDATE ${db.t('users')}
     SET activation_token = $1, activation_expires_at = $2
     WHERE id = $3`,
    [token, expiresAt, id]
  );
}

async function confirmUserVerification(id, { activateNow = true, verifyEmail = false, verifyPhone = false } = {}) {
  const { rows } = await db.query(
    `UPDATE ${db.t('users')}
     SET activation_token = NULL,
         activation_expires_at = NULL,
         is_activated = CASE WHEN $2::boolean THEN TRUE ELSE is_activated END,
         email_verified_at = CASE WHEN $3::boolean THEN COALESCE(email_verified_at, NOW()) ELSE email_verified_at END,
         phone_verified_at = CASE WHEN $4::boolean THEN COALESCE(phone_verified_at, NOW()) ELSE phone_verified_at END
     WHERE id = $1
     RETURNING id, name, username, email, phone, role, auth_provider, avatar_url, bio, is_activated, email_verified_at, phone_verified_at`,
    [id, Boolean(activateNow), Boolean(verifyEmail), Boolean(verifyPhone)]
  );
  return rows[0] || null;
}

async function setResetToken(id, token, expiresAt) {
  await db.query(
    `UPDATE ${db.t('users')}
     SET reset_token = $1, reset_expires_at = $2
     WHERE id = $3`,
    [token, expiresAt, id]
  );
}

async function invalidateUserSessions(userId) {
  const uid = String(Number(userId));
  if (!uid || uid === 'NaN') return;
  try {
    await db.query(
      `DELETE FROM ${db.t('session')}
       WHERE sess->'user'->>'id' = $1 OR sess->'adminUser'->>'id' = $1`,
      [uid]
    );
  } catch (_) {}
}

async function completePasswordReset(id, passwordHash) {
  const { rows } = await db.query(
    `UPDATE ${db.t('users')}
     SET password = $1, reset_token = NULL, reset_expires_at = NULL
     WHERE id = $2
     RETURNING id, name, username, email, phone, role, auth_provider, avatar_url, bio, is_activated`,
    [passwordHash, id]
  );
  if (rows[0]) {
    await invalidateUserSessions(id);
  }
  return rows[0] || null;
}

async function updateUserProfile(id, {
  name, bio, avatarUrl, email, phone, passwordHash,
  country, city, street, house, websiteUrl, occupation, birthDate, preferredLang
}) {
  const sets = [];
  const params = [];

  if (name !== undefined) {
    params.push(String(name).trim());
    sets.push(`name = $${params.length}::text`);
  }
  if (bio !== undefined) {
    params.push(String(bio));
    sets.push(`bio = $${params.length}::text`);
  }
  if (avatarUrl !== undefined) {
    params.push(String(avatarUrl).trim());
    sets.push(`avatar_url = $${params.length}::text`);
  }
  if (country !== undefined) {
    params.push(String(country).trim());
    sets.push(`country = $${params.length}::text`);
  }
  if (city !== undefined) {
    params.push(String(city).trim());
    sets.push(`city = $${params.length}::text`);
  }
  if (street !== undefined) {
    params.push(String(street).trim());
    sets.push(`street = $${params.length}::text`);
  }
  if (house !== undefined) {
    params.push(String(house).trim());
    sets.push(`house = $${params.length}::text`);
  }
  if (websiteUrl !== undefined) {
    params.push(String(websiteUrl).trim());
    sets.push(`website_url = $${params.length}::text`);
  }
  if (occupation !== undefined) {
    params.push(String(occupation).trim());
    sets.push(`occupation = $${params.length}::text`);
  }
  if (birthDate !== undefined) {
    const cleanDate = String(birthDate || '').trim();
    params.push(cleanDate || null);
    sets.push(`birth_date = $${params.length}::date`);
  }
  if (preferredLang !== undefined) {
    const cleanLang = String(preferredLang || '').trim();
    params.push(cleanLang || null);
    sets.push(`preferred_lang = $${params.length}::text`);
  }
  if (email !== undefined) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    params.push(cleanEmail);
    const pIdx = params.length;
    sets.push(
      `email = $${pIdx}::text`,
      `email_verified_at = CASE WHEN LOWER(COALESCE(email, '')) = $${pIdx}::text THEN email_verified_at ELSE NULL END`
    );
  }
  if (phone !== undefined) {
    const cleanPhone = normalizePhone(phone);
    params.push(cleanPhone || null);
    const pIdx = params.length;
    sets.push(
      `phone = $${pIdx}::text`,
      `phone_verified_at = CASE WHEN COALESCE(phone, '') = COALESCE($${pIdx}::text, '') THEN phone_verified_at ELSE NULL END`
    );
  }
  if (passwordHash) {
    params.push(passwordHash);
    sets.push(`password = $${params.length}::text`);
  }

  if (sets.length === 0) return findById(id);

  params.push(Number(id));
  const { rows } = await db.query(
    `UPDATE ${db.t('users')}
     SET ${sets.join(', ')}
     WHERE id = $${params.length}::integer
     RETURNING id, name, username, email, phone, role, auth_provider, avatar_url, bio,
               country, city, street, house, website_url, occupation, birth_date, preferred_lang,
               is_activated, email_verified_at, phone_verified_at`,
    params
  );
  if (rows[0] && passwordHash) {
    await invalidateUserSessions(id);
  }
  return rows[0] || null;
}

async function upsertOAuthUser({ provider, providerId, name, email = '', avatarUrl = '' }) {
  const existing = await findByProvider(provider, providerId);
  if (existing) {
    const { rows } = await db.query(
      `UPDATE ${db.t('users')}
       SET name = COALESCE(NULLIF($1, ''), name),
           avatar_url = COALESCE(NULLIF($2, ''), avatar_url),
           is_activated = TRUE,
           "lastvisitDate" = NOW()
       WHERE id = $3
       RETURNING id, name, username, email, phone, role, auth_provider, avatar_url, bio, is_activated, block, banned_until, ban_reason`,
      [name, avatarUrl, existing.id]
    );
    return rows[0];
  }

  const username = `${provider}_${providerId}`;
  const safeEmail = email || `${username}@oauth.local`;
  const { rows } = await db.query(
    `INSERT INTO ${db.t('users')} (
       name, username, email, password, role, auth_provider, provider_id, avatar_url,
       block, is_activated, email_verified_at, "registerDate"
     )
     VALUES ($1, $2, $3, '', 'reader', $4, $5, $6, 0, TRUE, CASE WHEN $7 <> '' THEN NOW() ELSE NULL END, NOW())
     RETURNING id, name, username, email, phone, role, auth_provider, avatar_url, bio, is_activated, block, banned_until, ban_reason`,
    [name || username, username, safeEmail, provider, String(providerId), avatarUrl, email]
  );
  return rows[0];
}

async function findAllUsers(limit = 200) {
  const { rows } = await db.query(
    `SELECT id, name, username, email, phone, role, auth_provider, block, is_activated,
            email_verified_at, phone_verified_at, banned_until, ban_reason, "registerDate", "lastvisitDate"
     FROM ${db.t('users')}
     ORDER BY id ASC
     LIMIT $1`,
    [limit]
  );
  return rows;
}

async function updateUserModeration(id, { role, block, is_activated, ban_hours, ban_reason = '' }) {
  const params = [role || null, id];
  let extraSql = '';

  if (is_activated !== undefined) {
    params.push(Boolean(is_activated));
    extraSql += `, is_activated = $${params.length}::boolean, activation_token = NULL, activation_expires_at = NULL`;
  }

  if (ban_hours !== undefined) {
    const hrs = Number(ban_hours);
    if (hrs === 0) {
      extraSql += `, block = 0, banned_until = NULL, ban_reason = ''`;
    } else if (hrs < 0) {
      params.push(ban_reason);
      extraSql += `, block = 1, banned_until = NULL, ban_reason = $${params.length}`;
    } else {
      params.push(ban_reason, hrs);
      extraSql += `, block = 0, banned_until = NOW() + ($${params.length} * INTERVAL '1 hour'), ban_reason = $${params.length - 1}`;
    }
  } else if (block !== undefined) {
    params.push(Number(block));
    extraSql += `, block = $${params.length}::smallint`;
  }

  const { rows } = await db.query(
    `UPDATE ${db.t('users')}
     SET role = COALESCE($1, role) ${extraSql}
     WHERE id = $2
     RETURNING id, name, username, email, phone, role, block, is_activated, banned_until, ban_reason`,
    params
  );
  if (rows[0] && (role !== undefined && role !== null || Number(rows[0].block) === 1 || rows[0].banned_until)) {
    await invalidateUserSessions(id);
  }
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
  findByActivationToken,
  findByResetToken,
  findByProvider,
  createLocalUser,
  setActivationToken,
  confirmUserVerification,
  setResetToken,
  invalidateUserSessions,
  completePasswordReset,
  updateUserProfile,
  upsertOAuthUser,
  findAllUsers,
  updateUserModeration,
  removeUser
};
