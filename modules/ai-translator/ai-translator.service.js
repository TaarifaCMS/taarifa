const db = require('../../core/database/pool');
const trRepo = require('../../core/i18n/translations.repository');
const { getProvidersMap } = require('../../core/ai/ai-providers.registry');
const aiSettingsService = require('../../core/ai/ai-settings.service');
const aiQueueService = require('../../core/ai/ai-queue.service');
const { resolveAlias } = require('../../core/utils/slugify');
const { BadRequestError, NotFoundError } = require('../../core/server/AppError');

async function ensureTranslatorEnabled() {
  return aiSettingsService.ensureAiFeatureReady('ai_translator_enabled', 'ai_translator_disabled');
}

function normalizeTargets(targetLangs = []) {
  const targets = [...new Set((targetLangs || []).map((s) => String(s).trim()).filter(Boolean))];
  if (targets.length === 0) {
    throw new BadRequestError({ code: 'ai_no_target_languages' });
  }
  return targets;
}

async function validateTargetLanguages(targets) {
  const allLangs = await trRepo.getAllLanguages();
  for (const raw of targets) {
    const norm = raw.toLowerCase();
    const exists = allLangs.some(
      (l) => l.sef.toLowerCase() === norm || l.lang_code.toLowerCase() === norm || l.bcp47.toLowerCase() === norm
    );
    if (!exists) {
      throw new BadRequestError({ code: 'ai_unsupported_language', params: { lang: raw } });
    }
  }
}

async function translateEntity(entityType, entityId, targetLangs = [], { forceOverwrite = false, asyncQueue = false, userId = null, sourceLang = null } = {}) {
  await ensureTranslatorEnabled();
  const targets = normalizeTargets(targetLangs);
  await validateTargetLanguages(targets);

  let resolvedSource = sourceLang;
  if (!resolvedSource) {
    const cfg = trRepo.ENTITY_CONFIG[entityType];
    if (cfg && cfg.table) {
      const baseTable = entityType === 'article' ? 'articles' : (entityType === 'category' ? 'categories' : (entityType === 'poll' ? 'polls' : null));
      if (baseTable) {
        const { rows } = await db.query(
          `SELECT l.sef FROM ${db.t(baseTable)} b JOIN ${db.t('languages')} l ON l.lang_id = b.original_language_id WHERE b.id = $1 LIMIT 1`,
          [Number(entityId)]
        ).catch(() => ({ rows: [] }));
        if (rows[0]?.sef) resolvedSource = rows[0].sef;
      }
    }
  }
  const defaultLang = await trRepo.getDefaultLanguage();
  const sourceLangInput = resolvedSource || defaultLang?.sef || 'en';

  if (asyncQueue) {
    const jobs = await aiQueueService.enqueueJobs({
      entityType,
      entityId: Number(entityId),
      sourceLangInput,
      targetLangs: targets,
      forceOverwrite,
      userId
    });
    return { queued: true, entity_id: Number(entityId), jobs };
  }

  const results = [];
  const errors = [];
  for (const target of targets) {
    try {
      const res = await aiQueueService.executeEntityTranslation({
        entityType,
        entityId: Number(entityId),
        sourceLangInput,
        targetLangInput: target,
        forceOverwrite,
        userId
      });
      if (!res.skipped) results.push({ lang: target, ...res });
    } catch (err) {
      errors.push({ lang: target, message: err.message });
    }
  }
  return { entity_id: Number(entityId), translations: results, errors };
}

async function publishArticleTranslation(articleId, langInput) {
  const langObj = await trRepo.resolveLanguage(langInput);
  const { rows } = await db.query(
    `UPDATE ${db.t('article_translations')} SET status = 'published', updated_at = NOW() WHERE article_id = $1 AND language_id = $2 RETURNING *`,
    [Number(articleId), langObj.lang_id]
  );
  if (!rows[0]) throw new NotFoundError({ code: 'article_not_found' });
  return { article_id: Number(articleId), lang: langObj.sef, translation: rows[0] };
}

function registerBuiltInCategoryTranslationHandlers(context) {
  if (!context?.ai) return;

  context.ai.registerHandler('category', async ({ entityId, targetLangInput, forceOverwrite, jobId, userId }) => {
    const targetLangObj = await trRepo.resolveLanguage(targetLangInput);
    const { rows } = await db.query(`SELECT * FROM ${db.t('categories')} WHERE id = $1`, [Number(entityId)]);
    const source = rows[0];
    if (!source) throw new NotFoundError({ code: 'category_not_found' });

    const sourceLangObj = await trRepo.resolveLanguage(source.original_language_id || 'en');
    if (sourceLangObj.lang_id === targetLangObj.lang_id) return { skipped: true, reason: 'same_language' };

    const baseTr = await trRepo.getTranslation('category', source.id, sourceLangObj.lang_id);
    if (!baseTr) throw new NotFoundError({ code: 'category_not_found' });

    const { translated, usage, provider, model } = await aiQueueService.translateFieldsWithChunking({
      sourceLangObj,
      targetLangObj,
      fields: {
        title: baseTr.title || '',
        intro_text: baseTr.intro_text || '',
        description: baseTr.description || '',
        meta_title: baseTr.meta_title || '',
        meta_description: baseTr.meta_description || ''
      },
      htmlFields: ['intro_text', 'description']
    });

    await aiSettingsService.recordTokenUsage({ jobId, userId, provider, model, usage });

    const translatedTitle = String(translated.title || baseTr.title).trim();
    const prevTr = await trRepo.getTranslation('category', source.id, targetLangObj.lang_id);
    const slug = prevTr?.slug || resolveAlias('', translatedTitle) || `${baseTr.slug}-${targetLangObj.sef}`;

    const upsertRes = await trRepo.upsertTranslation(
      'category',
      source.id,
      targetLangObj.lang_id,
      {
        title: translatedTitle,
        slug,
        path: slug,
        intro_text: translated.intro_text ?? baseTr.intro_text ?? '',
        description: translated.description ?? baseTr.description ?? '',
        meta_title: translated.meta_title ?? '',
        meta_description: translated.meta_description ?? '',
        status: Number(source.published) === 1 ? 'published' : 'draft',
        translated_by: 'ai'
      },
      { forceOverwrite }
    );

    return { skipped: upsertRes.skipped, action: prevTr ? 'updated' : 'created', category: upsertRes.translation };
  });

  context.ai.registerTitleResolver(['category', 'seo_category'], async (job) => {
    const { rows } = await db.query(
      `SELECT title FROM ${db.t('category_translations')} WHERE category_id = $1 ORDER BY (language_id = $2) DESC, id ASC LIMIT 1`,
      [job.entity_id, job.source_language_id]
    );
    return rows[0]?.title || null;
  });

  context.ai.registerUntranslatedProvider('categories', async (activeLangs) => {
    const { rows } = await db.query(
      `SELECT c.id, l_orig.sef AS source_lang, COALESCE(tr_o.title, '#' || c.id) AS title, ARRAY( SELECT l.sef FROM ${db.t('category_translations')} tr JOIN ${db.t('languages')} l ON l.lang_id = tr.language_id WHERE tr.category_id = c.id ) AS existing_langs FROM ${db.t('categories')} c JOIN ${db.t('languages')} l_orig ON l_orig.lang_id = c.original_language_id LEFT JOIN ${db.t('category_translations')} tr_o ON tr_o.category_id = c.id AND tr_o.language_id = c.original_language_id ORDER BY c.id ASC LIMIT 100`
    );
    return rows
      .map((r) => {
        const existingLower = (r.existing_langs || []).map((s) => String(s).toLowerCase());
        const missing_langs = activeLangs.filter((l) => !existingLower.includes(l.sef.toLowerCase())).map((l) => l.sef);
        return { ...r, missing_langs, is_partial: (r.existing_langs || []).length > 1 && missing_langs.length > 0 };
      })
      .filter((r) => r.missing_langs.length > 0);
  });
}

module.exports = {
  normalizeTargets,
  getProvidersMap,
  getAiSettings: aiSettingsService.getAiSettings,
  updateAiSettings: aiSettingsService.updateAiSettings,
  fetchAvailableModels: aiSettingsService.fetchAvailableModels,
  testConnection: aiSettingsService.testConnection,
  translateEntity,
  publishArticleTranslation,
  listQueueJobs: aiQueueService.listQueueJobs,
  cancelJob: aiQueueService.cancelJob,
  retryJob: aiQueueService.retryJob,
  clearFinishedJobs: aiQueueService.clearFinishedJobs,
  getUntranslatedGrouped: aiQueueService.getUntranslatedGrouped,
  registerBuiltInCategoryTranslationHandlers
};
