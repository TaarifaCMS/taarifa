const crypto = require('crypto');
const db = require('../database/pool');

const ENTITY_CONFIG = {};

function registerTranslatableEntity(entityType, config) {
  if (!entityType || !config || !config.table || !config.fk || !Array.isArray(config.fields)) {
    throw new Error(`Invalid translatable entity config for "${entityType}"`);
  }
  ENTITY_CONFIG[entityType] = {
    hasSlug: Boolean(config.hasSlug),
    hasSeo: Boolean(config.hasSeo),
    uniqueScopeColumns: Array.isArray(config.uniqueScopeColumns) ? config.uniqueScopeColumns : [],
    ...config
  };
}

function getRegisteredEntities() {
  return { ...ENTITY_CONFIG };
}

let languagesCache = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 30_000;

function invalidateLanguagesCache() {
  languagesCache = null;
  cacheTimestamp = 0;
}

async function getAllLanguages(client = db) {
  const now = Date.now();
  if (client === db && languagesCache && now - cacheTimestamp < CACHE_TTL_MS) {
    return languagesCache;
  }

  const { rows } = await client.query(
    `SELECT lang_id, lang_code, bcp47, title, title_native, sef, is_default, published, ordering
     FROM ${db.t('languages')}
     ORDER BY ordering ASC, lang_id ASC`
  );

  if (client === db) {
    languagesCache = rows;
    cacheTimestamp = now;
  }
  return rows;
}

async function resolveLanguage(langInput, client = db) {
  const langs = await getAllLanguages(client);
  if (!langs.length) return null;

  const defaultLang = langs.find((l) => l.is_default) || langs[0];
  if (!langInput || langInput === '*') return defaultLang;

  if (typeof langInput === 'number') {
    return langs.find((l) => l.lang_id === langInput) || defaultLang;
  }

  const normalized = String(langInput).trim().toLowerCase();
  return (
    langs.find(
      (l) =>
        l.sef.toLowerCase() === normalized ||
        l.lang_code.toLowerCase() === normalized ||
        l.bcp47.toLowerCase() === normalized
    ) || defaultLang
  );
}

async function resolveLanguageId(langInput, client = db) {
  const lang = await resolveLanguage(langInput, client);
  return lang ? lang.lang_id : null;
}

function computeSourceHash(payload = {}) {
  const canonical = JSON.stringify({
    title: payload.title || '',
    introtext: payload.introtext || payload.intro_text || '',
    fulltext: payload.fulltext || payload.description || '',
    meta_title: payload.meta_title || '',
    meta_description: payload.meta_description || ''
  });
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

async function ensureUniqueSlug(tableName, languageId, baseSlug, options = {}, client = db) {
  const { excludeEntityFk = null, excludeEntityId = null, extraWhere = {} } = options;
  const cleanBase = String(baseSlug || 'item').trim() || 'item';
  let candidate = cleanBase;
  let counter = 2;

  while (true) {
    const params = [languageId, candidate];
    const conditions = ['language_id = $1', 'slug = $2'];

    for (const [col, val] of Object.entries(extraWhere)) {
      params.push(val);
      conditions.push(`${col} = $${params.length}`);
    }

    if (excludeEntityFk && excludeEntityId) {
      params.push(excludeEntityId);
      conditions.push(`${excludeEntityFk} <> $${params.length}`);
    }

    const { rows } = await client.query(
      `SELECT 1 FROM ${db.t(tableName)} WHERE ${conditions.join(' AND ')} LIMIT 1`,
      params
    );

    if (rows.length === 0) return candidate;
    candidate = `${cleanBase}-${counter}`;
    counter += 1;
  }
}

async function getTranslations(entityType, entityId, client = db) {
  const cfg = ENTITY_CONFIG[entityType];
  if (!cfg) throw new Error(`Unknown entityType: ${entityType}`);

  const { rows } = await client.query(
    `SELECT t.*, l.sef AS lang_sef, l.lang_code, l.bcp47, l.title_native AS lang_name
     FROM ${db.t(cfg.table)} t
     JOIN ${db.t('languages')} l ON l.lang_id = t.language_id
     WHERE t.${cfg.fk} = $1
     ORDER BY l.ordering ASC, l.lang_id ASC`,
    [entityId]
  );
  return rows;
}

async function getTranslation(entityType, entityId, langInput, client = db) {
  const cfg = ENTITY_CONFIG[entityType];
  if (!cfg) throw new Error(`Unknown entityType: ${entityType}`);

  const langId = await resolveLanguageId(langInput, client);
  if (!langId) return null;

  const { rows } = await client.query(
    `SELECT t.*, l.sef AS lang_sef, l.lang_code, l.bcp47, l.title_native AS lang_name
     FROM ${db.t(cfg.table)} t
     JOIN ${db.t('languages')} l ON l.lang_id = t.language_id
     WHERE t.${cfg.fk} = $1 AND t.language_id = $2
     LIMIT 1`,
    [entityId, langId]
  );
  return rows[0] || null;
}

async function upsertTranslation(entityType, entityId, langInput, data, options = {}, client = db) {
  const cfg = ENTITY_CONFIG[entityType];
  if (!cfg) throw new Error(`Unknown entityType: ${entityType}`);

  const lang = await resolveLanguage(langInput, client);
  if (!lang) throw new Error(`Language not found: ${langInput}`);

  const { forceOverwrite = true } = options;

  const existingRes = await client.query(
    `SELECT * FROM ${db.t(cfg.table)} WHERE ${cfg.fk} = $1 AND language_id = $2 LIMIT 1`,
    [entityId, lang.lang_id]
  );
  const existing = existingRes.rows[0] || null;

  if (existing && !forceOverwrite && ['reviewed', 'published'].includes(existing.status)) {
    return { skipped: true, reason: 'protected_manual_status', translation: existing };
  }

  const payload = { ...data };
  const extraWhere = {};
  for (const col of cfg.uniqueScopeColumns) {
    if (payload[col] !== undefined) extraWhere[col] = payload[col];
    else if (existing && existing[col] !== undefined) extraWhere[col] = existing[col];
  }

  if (cfg.hasSlug) {
    const rawSlug = payload.slug || payload.alias || existing?.slug || payload.title || `${entityType}-${entityId}`;
    payload.slug = await ensureUniqueSlug(cfg.table, lang.lang_id, rawSlug, {
      excludeEntityFk: cfg.fk,
      excludeEntityId: entityId,
      extraWhere
    }, client);
  } else if (cfg.fields.includes('slug')) {
    payload.slug = payload.slug || payload.alias || existing?.slug || '';
  }

  const columns = [cfg.fk, 'language_id'];
  const values = [entityId, lang.lang_id];
  const updates = [];

  for (const field of cfg.fields) {
    if (payload[field] !== undefined) {
      columns.push(field);
      values.push(payload[field]);
      const colName = field === 'fulltext' ? '"fulltext"' : field;
      updates.push(`${colName} = EXCLUDED.${colName}`);
    }
  }

  const status = payload.status || existing?.status || 'draft';
  const sourceHash = payload.source_hash !== undefined ? payload.source_hash : (existing?.source_hash || '');
  const translatedBy = payload.translated_by || existing?.translated_by || 'human';

  columns.push('status', 'source_hash', 'translated_by', 'updated_at');
  values.push(status, sourceHash, translatedBy);
  updates.push('status = EXCLUDED.status', 'source_hash = EXCLUDED.source_hash', 'translated_by = EXCLUDED.translated_by', 'updated_at = NOW()');

  const colSql = columns.map((c) => (c === 'fulltext' ? '"fulltext"' : c)).join(', ');
  const placeholders = values.map((_, idx) => `$${idx + 1}`).concat('NOW()').join(', ');

  const { rows } = await client.query(
    `INSERT INTO ${db.t(cfg.table)} (${colSql})
     VALUES (${placeholders})
     ON CONFLICT (${cfg.fk}, language_id) DO UPDATE SET
       ${updates.join(', ')}
     RETURNING *`,
    values
  );

  return { skipped: false, translation: rows[0] };
}

async function updateStatus(entityType, entityId, langInput, status, client = db) {
  const cfg = ENTITY_CONFIG[entityType];
  if (!cfg) throw new Error(`Unknown entityType: ${entityType}`);

  const langId = await resolveLanguageId(langInput, client);
  if (!langId) return null;

  const { rows } = await client.query(
    `UPDATE ${db.t(cfg.table)}
     SET status = $1, updated_at = NOW()
     WHERE ${cfg.fk} = $2 AND language_id = $3
     RETURNING *`,
    [status, entityId, langId]
  );
  return rows[0] || null;
}

async function publishTranslation(entityType, entityId, langInput, client = db) {
  return updateStatus(entityType, entityId, langInput, 'published', client);
}

async function deleteTranslation(entityType, entityId, langInput, client = db) {
  const cfg = ENTITY_CONFIG[entityType];
  if (!cfg) throw new Error(`Unknown entityType: ${entityType}`);

  const langId = await resolveLanguageId(langInput, client);
  if (!langId) return null;

  const { rows } = await client.query(
    `DELETE FROM ${db.t(cfg.table)}
     WHERE ${cfg.fk} = $1 AND language_id = $2
     RETURNING *`,
    [entityId, langId]
  );
  return rows[0] || null;
}

async function getDefaultLanguage() {
  const langs = await getAllLanguages();
  return langs.find((l) => l.is_default || l.default) || langs[0] || { sef: 'en', lang_code: 'en-GB' };
}

module.exports = {
  getDefaultLanguage,
  ENTITY_CONFIG,
  registerTranslatableEntity,
  getRegisteredEntities,
  getAllLanguages,
  resolveLanguage,
  resolveLanguageId,
  invalidateLanguagesCache,
  computeSourceHash,
  ensureUniqueSlug,
  getTranslations,
  getTranslation,
  upsertTranslation,
  updateStatus,
  publishTranslation,
  deleteTranslation
};
