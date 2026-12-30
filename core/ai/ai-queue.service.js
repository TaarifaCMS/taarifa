const db = require('../database/pool');
const trRepo = require('../i18n/translations.repository');
const { transliterateSerbianCyrillicToLatin, transliterateSerbianLatinToCyrillic } = require('../utils/slugify');
const {
  callLlmJson,
  buildHtmlPreservingSystemPrompt,
  sanitizeTranslatedHtml,
  transliterateHtmlSerbianToLatin,
  transliterateHtmlSerbianToCyrillic,
  splitHtmlIntoChunks
} = require('./ai-llm.client');
const { getAiSettings, recordTokenUsage } = require('./ai-settings.service');
const settingsService = require('../settings');

const jobHandlers = new Map();
const titleResolvers = new Map();
const untranslatedProviders = new Map();

function hasJobHandler(entityType) {
  return jobHandlers.has(entityType);
}

function registerJobHandler(entityType, handlerFn) {
  if (entityType && typeof handlerFn === 'function') {
    jobHandlers.set(entityType, handlerFn);
  }
}

function registerEntityTitleResolver(entityTypes, resolverFn) {
  const list = Array.isArray(entityTypes) ? entityTypes : [entityTypes];
  for (const t of list) {
    if (t && typeof resolverFn === 'function') {
      titleResolvers.set(t, resolverFn);
    }
  }
}

function registerUntranslatedProvider(groupKey, providerFn) {
  if (groupKey && typeof providerFn === 'function') {
    untranslatedProviders.set(groupKey, providerFn);
  }
}

async function getGlossaryForPair(sourceLangId, targetLangId) {
  const { rows } = await db.query(
    `SELECT source_term, target_term
     FROM ${db.t('ai_glossary')}
     WHERE source_language_id = $1 AND target_language_id = $2`,
    [sourceLangId, targetLangId]
  );
  return rows;
}

async function translateFieldsWithChunking({ sourceLangObj, targetLangObj, fields, htmlFields = [] }) {
  const srcSef = sourceLangObj.sef.toLowerCase();
  const tgtSef = targetLangObj.sef.toLowerCase();
  const settings = await getAiSettings().catch(() => ({
    ai_translator_serbian_translit: '1',
    ai_translator_prompt: ''
  }));
  const allowTranslit = settings.ai_translator_serbian_translit !== '0';

  if (allowTranslit && srcSef === 'sr' && tgtSef === 'sr-latn') {
    const out = {};
    for (const [key, val] of Object.entries(fields)) {
      if (!val) out[key] = '';
      else if (htmlFields.includes(key)) out[key] = sanitizeTranslatedHtml(transliterateHtmlSerbianToLatin(val));
      else out[key] = transliterateSerbianCyrillicToLatin(val);
    }
    return { translated: out, usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 }, provider: 'translit', model: 'sr-cyrl-to-latn' };
  }

  if (allowTranslit && srcSef === 'sr-latn' && tgtSef === 'sr') {
    const out = {};
    for (const [key, val] of Object.entries(fields)) {
      if (!val) out[key] = '';
      else if (htmlFields.includes(key)) out[key] = sanitizeTranslatedHtml(transliterateHtmlSerbianToCyrillic(val));
      else out[key] = transliterateSerbianLatinToCyrillic(val);
    }
    return { translated: out, usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 }, provider: 'translit', model: 'sr-latn-to-cyrl' };
  }

  const glossary = await getGlossaryForPair(sourceLangObj.lang_id, targetLangObj.lang_id);
  const systemPrompt = buildHtmlPreservingSystemPrompt(targetLangObj, glossary, settings.ai_translator_prompt || '');

  const plainPayload = {};
  const chunkedFields = {};

  for (const [key, val] of Object.entries(fields)) {
    const strVal = String(val || '');
    if (!strVal) {
      plainPayload[key] = '';
    } else if (htmlFields.includes(key) && strVal.length > 5500) {
      chunkedFields[key] = splitHtmlIntoChunks(strVal);
    } else {
      plainPayload[key] = strVal;
    }
  }

  const totalUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
  let usedProvider = 'openai';
  let usedModel = '';
  const result = {};

  if (Object.keys(plainPayload).length > 0) {
    const res = await callLlmJson({ systemPrompt, userPayload: plainPayload });
    usedProvider = res.provider;
    usedModel = res.model;
    totalUsage.promptTokens += res.usage.promptTokens;
    totalUsage.completionTokens += res.usage.completionTokens;
    totalUsage.totalTokens += res.usage.totalTokens;

    for (const [k, v] of Object.entries(res.data || {})) {
      result[k] = htmlFields.includes(k) ? sanitizeTranslatedHtml(v) : String(v ?? '');
    }
  }

  for (const [fieldKey, chunks] of Object.entries(chunkedFields)) {
    const translatedParts = [];
    for (const chunk of chunks) {
      const res = await callLlmJson({ systemPrompt, userPayload: { [fieldKey]: chunk } });
      usedProvider = res.provider;
      usedModel = res.model;
      totalUsage.promptTokens += res.usage.promptTokens;
      totalUsage.completionTokens += res.usage.completionTokens;
      totalUsage.totalTokens += res.usage.totalTokens;
      translatedParts.push(sanitizeTranslatedHtml(res.data?.[fieldKey] ?? chunk));
    }
    result[fieldKey] = translatedParts.join('');
  }

  return { translated: result, usage: totalUsage, provider: usedProvider, model: usedModel };
}

async function executeEntityTranslation({ entityType, entityId, targetLangInput, forceOverwrite = false, jobId = null, userId = null }) {
  const handler = jobHandlers.get(entityType);
  if (!handler) {
    throw new Error(`No AI handler registered for entityType: ${entityType}`);
  }
  return handler({ entityType, entityId, targetLangInput, forceOverwrite, jobId, userId });
}

async function enqueueJobs({ entityType, entityId, sourceLangInput, targetLangs = [], forceOverwrite = false, userId = null, allowSameLanguage = false }) {
  const sourceLangId = await trRepo.resolveLanguageId(sourceLangInput || 'en');
  const createdJobs = [];

  for (const target of targetLangs) {
    const targetLangObj = await trRepo.resolveLanguage(target);
    if (!targetLangObj) continue;
    if (!allowSameLanguage && targetLangObj.lang_id === sourceLangId) continue;

    const { rows } = await db.query(
      `INSERT INTO ${db.t('ai_jobs')}
         (entity_type, entity_id, source_language_id, target_language_id, status, force_overwrite, requested_by)
       VALUES ($1, $2, $3, $4, 'pending', $5, $6)
       RETURNING id, entity_type, entity_id, target_language_id, status, created_at`,
      [entityType, Number(entityId), sourceLangId, targetLangObj.lang_id, Boolean(forceOverwrite), userId]
    );
    createdJobs.push({ ...rows[0], lang: targetLangObj.sef });
  }

  return createdJobs;
}

async function getJobsForEntity(entityType, entityId) {
  const { rows } = await db.query(
    `SELECT j.id, j.entity_type, j.entity_id, j.status, j.attempts, j.error_message, j.created_at, j.finished_at,
            l.sef AS target_lang, l.title_native AS target_lang_name
     FROM ${db.t('ai_jobs')} j
     JOIN ${db.t('languages')} l ON l.lang_id = j.target_language_id
     WHERE j.entity_type = $1 AND j.entity_id = $2
     ORDER BY j.id DESC
     LIMIT 20`,
    [entityType, Number(entityId)]
  );
  return rows;
}

async function processNextJob() {
  const client = await db.getClient();
  let job = null;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT * FROM ${db.t('ai_jobs')} WHERE status = 'pending' AND attempts < 3 ORDER BY created_at ASC, id ASC LIMIT 1 FOR UPDATE SKIP LOCKED`
    );
    if (rows[0]) {
      job = rows[0];
      await client.query(
        `UPDATE ${db.t('ai_jobs')} SET status = 'processing', attempts = attempts + 1, started_at = NOW() WHERE id = $1`,
        [job.id]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  if (!job) return false;
  try {
    await executeEntityTranslation({
      entityType: job.entity_type,
      entityId: job.entity_id,
      targetLangInput: job.target_language_id,
      forceOverwrite: job.force_overwrite,
      jobId: job.id,
      userId: job.requested_by
    });
    await db.query(`UPDATE ${db.t('ai_jobs')} SET status = 'completed', finished_at = NOW(), error_message = '' WHERE id = $1`, [job.id]);
  } catch (err) {
    const nextStatus = (job.attempts + 1) >= 3 ? 'failed': 'pending';
    await db.query(`UPDATE ${db.t('ai_jobs')} SET status = $1, error_message = $2, finished_at = NOW() WHERE id = $3`, [nextStatus, String(err.message || err).slice(0, 1000), job.id]);
  }
  return true;
}

let workerTimer = null;
let isProcessingTick = false;

function startQueueWorker(intervalMs = 3000) {
  db.query(`UPDATE ${db.t('ai_jobs')} SET status = 'failed', error_message = 'Interrupted by server restart', finished_at = NOW() WHERE status = 'processing'`).catch(() => {});
  if (workerTimer) return;
  workerTimer = setInterval(async () => {
    if (isProcessingTick) return;
    isProcessingTick = true;
    try {
      while (await processNextJob()) {}
    } catch (err) {
      console.error('[ai-queue] Worker error:', err.message);
    } finally {
      isProcessingTick = false;
    }
  }, intervalMs);
  if (workerTimer.unref) workerTimer.unref();
}

function stopQueueWorker() {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
  }
}

async function listQueueJobs({ sinceId = 0, limit = 50, entityTypes = null } = {}) {
  const params = [];
  const conditions = [];
  if (Number(sinceId) > 0) {
    params.push(Number(sinceId));
    conditions.push(`j.id > $${params.length} AND j.status IN ('completed', 'failed')`);
  }
  if (Array.isArray(entityTypes) && entityTypes.length > 0) {
    params.push(entityTypes);
    conditions.push(`j.entity_type = ANY($${params.length}::text[])`);
  }
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(Math.min(100, Math.max(1, Number(limit) || 50)));
  const limitParam = `$${params.length}`;

  const { rows } = await db.query(
    `SELECT j.id, j.entity_type, j.entity_id, j.source_language_id, j.target_language_id,
            j.status, j.attempts, j.error_message,
            j.created_at, j.started_at, j.finished_at,
            ls.sef AS source_lang, ls.title_native AS source_lang_name,
            lt.sef AS target_lang, lt.title_native AS target_lang_name
     FROM ${db.t('ai_jobs')} j
     JOIN ${db.t('languages')} ls ON ls.lang_id = j.source_language_id
     JOIN ${db.t('languages')} lt ON lt.lang_id = j.target_language_id
     ${whereClause}
     ORDER BY j.id DESC
     LIMIT ${limitParam}`,
    params
  );

  for (const row of rows) {
    let resolvedTitle = null;
    const resolver = titleResolvers.get(row.entity_type);
    if (resolver) {
      try {
        resolvedTitle = await resolver(row);
      } catch {}
    }
    row.entity_title = resolvedTitle || `#${row.entity_id}`;
  }

  return rows;
}

async function cancelJob(jobId) {
  const { rows } = await db.query(
    `UPDATE ${db.t('ai_jobs')} SET status = 'failed', error_message = 'Cancelled by user', finished_at = NOW() WHERE id = $1 RETURNING *`,
    [Number(jobId)]
  );
  return rows[0] || null;
}

async function retryJob(jobId) {
  const { rows } = await db.query(
    `UPDATE ${db.t('ai_jobs')} SET status = 'pending', attempts = 0, error_message = '', finished_at = NULL WHERE id = $1 RETURNING *`,
    [Number(jobId)]
  );
  return rows[0] || null;
}

async function clearFinishedJobs() {
  const { rowCount } = await db.query(
    `DELETE FROM ${db.t('ai_jobs')} WHERE status IN ('completed', 'failed')`
  );
  return { deleted: rowCount || 0 };
}

async function getUntranslatedGrouped() {
  const [langsRes, siteCfg] = await Promise.all([
    db.query(`SELECT lang_id, sef, title_native, is_default, published FROM ${db.t('languages')} ORDER BY ordering ASC, lang_id ASC`),
    settingsService.getSettings().catch(() => ({}))
  ]);
  const rawEnabled = String(siteCfg.enabled_languages || '').trim();
  const enabledSet = new Set(
    rawEnabled
      ? rawEnabled.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
      : langsRes.rows.filter((l) => Number(l.published) === 1).map((l) => l.sef.toLowerCase())
  );
  const defCode = String(siteCfg.default_language || '').trim().toLowerCase();
  if (defCode) enabledSet.add(defCode);
  const activeLangs = langsRes.rows.filter((l) => l.is_default || enabledSet.has(String(l.sef).toLowerCase()));
  const result = {
    languages: activeLangs,
    articles: [],
    categories: [],
    menu_items: [],
    polls: []
  };

  if (activeLangs.length <= 1) return result;

  for (const [groupKey, providerFn] of untranslatedProviders.entries()) {
    try {
      const items = await providerFn(activeLangs);
      result[groupKey] = Array.isArray(items) ? items : [];
    } catch {
      result[groupKey] = [];
    }
  }

  return result;
}

module.exports = {
  hasJobHandler,
  registerJobHandler,
  registerEntityTitleResolver,
  registerUntranslatedProvider,
  getGlossaryForPair,
  translateFieldsWithChunking,
  recordTokenUsage,
  executeEntityTranslation,
  enqueueJobs,
  getJobsForEntity,
  listQueueJobs,
  cancelJob,
  retryJob,
  clearFinishedJobs,
  getUntranslatedGrouped,
  processNextJob,
  startQueueWorker,
  stopQueueWorker
};
