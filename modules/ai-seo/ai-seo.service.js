const db = require('../../core/database/pool');
const trRepo = require('../../core/i18n/translations.repository');
const settingsService = require('../../core/settings');
const { callLlmJson } = require('../../core/ai/ai-llm.client');
const aiSettingsService = require('../../core/ai/ai-settings.service');
const aiQueueService = require('../../core/ai/ai-queue.service');
const { BadRequestError, NotFoundError } = require('../../core/server/AppError');

function stripHtmlToPlain(html, maxLen = 4000) {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function buildSeoSystemPrompt({ langObj, entityKind, settings }) {
  const titleMax = settings.ai_seo_title_max || 60;
  const descMax = settings.ai_seo_desc_max || 160;
  const kwCount = settings.ai_seo_keywords_count || 8;
  const sefLower = String(langObj?.sef || '').toLowerCase();

  const lines = [
    `You are a senior SEO editor for a modern digital newspaper.`,
    `Generate high-CTR, search-engine-optimized metadata for a ${entityKind} in ${langObj.title} (${langObj.title_native}, locale code: ${langObj.bcp47}).`,
    `CRITICAL RULES:`,
    `1. Return ONLY a valid RFC-8259 JSON object with exact keys: "meta_title", "meta_description", "metakey".`,
    `2. "meta_title": compelling SEO title, at most ${titleMax} characters, without clickbait garbage.`,
    `3. "meta_description": informative search snippet summarizing the core facts, at most ${descMax} characters.`,
    `4. "metakey": comma-separated list of ${kwCount} relevant SEO keywords and key phrases in ${langObj.title}.`
  ];

  if (sefLower === 'sr') {
    lines.push(`5. MANDATORY SCRIPT: Use strictly Serbian Cyrillic script (Српска ћирилица).`);
  } else if (sefLower === 'sr-latn') {
    lines.push(`5. MANDATORY SCRIPT: Use strictly Serbian Latin script (Srpska latinica: č, ć, đ, š, ž).`);
  }

  if (settings.ai_seo_prompt && String(settings.ai_seo_prompt).trim()) {
    lines.push(`6. Additional editorial SEO guidelines:\n${String(settings.ai_seo_prompt).trim()}`);
  }

  return lines.join('\n');
}

async function safeQuery(sql, params = []) {
  try {
    return await db.query(sql, params);
  } catch {
    return { rows: [] };
  }
}

async function generateArticleSeo(articleId, { lang = '', asyncQueue = false, jobId = null, userId = null } = {}) {
  const { savedCfg } = await aiSettingsService.ensureAiFeatureReady('ai_seo_enabled', 'ai_seo_disabled');
  const settings = await aiSettingsService.getAiSettings();
  const artRes = await safeQuery(`SELECT * FROM ${db.t('articles')} WHERE id = $1`, [Number(articleId)]);
  const source = artRes.rows[0];
  if (!source) throw new NotFoundError({ code: 'article_not_found' });

  const targetLangObj = await trRepo.resolveLanguage(lang || source.original_language_id || savedCfg.default_language || 'en');

  if (asyncQueue) {
    const jobs = await aiQueueService.enqueueJobs({
      entityType: 'seo_article',
      entityId: source.id,
      sourceLangInput: targetLangObj.lang_id,
      targetLangs: [targetLangObj.sef],
      allowSameLanguage: true,
      userId
    });
    return { queued: true, article_id: source.id, lang: targetLangObj.sef, jobs };
  }

  const tr = await trRepo.getTranslation('article', source.id, targetLangObj.lang_id);
  const titleText = tr?.title || '';
  const bodyPlain = stripHtmlToPlain(`${tr?.introtext || ''}\n${tr?.fulltext || ''}`);

  const llmRes = await callLlmJson({
    systemPrompt: buildSeoSystemPrompt({ langObj: targetLangObj, entityKind: 'news article', settings }),
    userPayload: { title: titleText, content_excerpt: bodyPlain }
  });

  await aiSettingsService.recordTokenUsage({ jobId, userId, provider: llmRes.provider, model: llmRes.model, usage: llmRes.usage });

  const metaTitle = String(llmRes.data?.meta_title || titleText || '').trim().slice(0, settings.ai_seo_title_max || 60);
  const metaDesc = String(llmRes.data?.meta_description || '').trim().slice(0, settings.ai_seo_desc_max || 160);
  const metakey = String(llmRes.data?.metakey || '').trim().slice(0, 500);

  if (tr) {
    await safeQuery(
      `UPDATE ${db.t('article_translations')}
       SET meta_title = $1, meta_description = $2, meta_keywords = $3, updated_at = NOW()
       WHERE article_id = $4 AND language_id = $5`,
      [metaTitle, metaDesc, metakey, source.id, targetLangObj.lang_id]
    );
  }

  return { article_id: source.id, lang: targetLangObj.sef, seo: { meta_title: metaTitle, meta_description: metaDesc, metakey } };
}

async function generateCategorySeo(categoryId, { lang = '', asyncQueue = false, jobId = null, userId = null, previewData = null } = {}) {
  const { savedCfg } = await aiSettingsService.ensureAiFeatureReady('ai_seo_enabled', 'ai_seo_disabled');
  const settings = await aiSettingsService.getAiSettings();
  const numId = Number(categoryId) || 0;
  const catRes = numId > 0 ? await safeQuery(`SELECT * FROM ${db.t('categories')} WHERE id = $1`, [numId]) : { rows: [] };
  const source = catRes.rows[0] || null;
  if (numId > 0 && !source) throw new NotFoundError({ code: 'category_not_found' });

  const targetLangObj = await trRepo.resolveLanguage(lang || source?.original_language_id || savedCfg.default_language || 'en');

  if (asyncQueue) {
    const jobs = await aiQueueService.enqueueJobs({
      entityType: 'seo_category',
      entityId: source ? source.id : 0,
      sourceLangInput: targetLangObj.lang_id,
      targetLangs: [targetLangObj.sef],
      allowSameLanguage: true,
      userId
    });
    return { queued: true, category_id: source ? source.id : 0, lang: targetLangObj.sef, jobs };
  }

  const tr = source ? await trRepo.getTranslation('category', source.id, targetLangObj.lang_id) : null;
  const titleText = previewData?.title ? String(previewData.title).trim() : (tr?.title || '');
  const descPlain = stripHtmlToPlain(`${previewData?.intro_text ?? tr?.intro_text ?? ''}\n${previewData?.description ?? tr?.description ?? ''}`, 2500);

  const llmRes = await callLlmJson({
    systemPrompt: buildSeoSystemPrompt({ langObj: targetLangObj, entityKind: 'category / section', settings }),
    userPayload: { category_title: titleText, description: descPlain }
  });

  await aiSettingsService.recordTokenUsage({ jobId, userId, provider: llmRes.provider, model: llmRes.model, usage: llmRes.usage });

  const metaTitle = String(llmRes.data?.meta_title || titleText || '').trim().slice(0, settings.ai_seo_title_max || 60);
  const metaDesc = String(llmRes.data?.meta_description || '').trim().slice(0, settings.ai_seo_desc_max || 160);
  const metakey = String(llmRes.data?.metakey || '').trim().slice(0, 500);

  if (tr) {
    await safeQuery(
      `UPDATE ${db.t('category_translations')}
       SET meta_title = $1, meta_description = $2, meta_keywords = $3, updated_at = NOW()
       WHERE category_id = $4 AND language_id = $5`,
      [metaTitle, metaDesc, metakey, source.id, targetLangObj.lang_id]
    );
  }

  return { category_id: source ? source.id : 0, lang: targetLangObj.sef, seo: { meta_title: metaTitle, meta_description: metaDesc, metakey } };
}

async function generatePollSeo(pollId, { lang = '', asyncQueue = false, jobId = null, userId = null } = {}) {
  const { savedCfg } = await aiSettingsService.ensureAiFeatureReady('ai_seo_enabled', 'ai_seo_disabled');
  const settings = await aiSettingsService.getAiSettings();
  const pollRes = await safeQuery(`SELECT * FROM ${db.t('polls')} WHERE id = $1`, [Number(pollId)]);
  const source = pollRes.rows[0];
  if (!source) throw new NotFoundError({ code: 'not_found' });

  const targetLangObj = await trRepo.resolveLanguage(lang || source.original_language_id || savedCfg.default_language || 'en');

  if (asyncQueue) {
    const jobs = await aiQueueService.enqueueJobs({
      entityType: 'seo_poll',
      entityId: source.id,
      sourceLangInput: targetLangObj.lang_id,
      targetLangs: [targetLangObj.sef],
      allowSameLanguage: true,
      userId
    });
    return { queued: true, poll_id: source.id, lang: targetLangObj.sef, jobs };
  }

  const trRes = await safeQuery(
    `SELECT * FROM ${db.t('poll_translations')} WHERE poll_id = $1 AND language_id = $2`,
    [source.id, targetLangObj.lang_id]
  );
  const tr = trRes.rows[0];
  const titleText = tr?.title || '';
  const descPlain = stripHtmlToPlain(tr?.description || '', 1500);

  const llmRes = await callLlmJson({
    systemPrompt: buildSeoSystemPrompt({ langObj: targetLangObj, entityKind: 'public reader poll', settings }),
    userPayload: { poll_question: titleText, description: descPlain }
  });

  await aiSettingsService.recordTokenUsage({ jobId, userId, provider: llmRes.provider, model: llmRes.model, usage: llmRes.usage });

  const metaTitle = String(llmRes.data?.meta_title || titleText || '').trim().slice(0, settings.ai_seo_title_max || 60);
  const metaDesc = String(llmRes.data?.meta_description || '').trim().slice(0, settings.ai_seo_desc_max || 160);
  const metakey = String(llmRes.data?.metakey || '').trim().slice(0, 500);

  await safeQuery(
    `UPDATE ${db.t('poll_translations')}
     SET meta_title = $1, meta_description = $2, meta_keywords = $3, updated_at = NOW()
     WHERE poll_id = $4 AND language_id = $5`,
    [metaTitle, metaDesc, metakey, source.id, targetLangObj.lang_id]
  );

  return { poll_id: source.id, lang: targetLangObj.sef, seo: { meta_title: metaTitle, meta_description: metaDesc, metakey } };
}

async function generateHomepageSeo({ userId = null } = {}) {
  const { savedCfg } = await aiSettingsService.ensureAiFeatureReady('ai_seo_enabled', 'ai_seo_disabled');
  const settings = await aiSettingsService.getAiSettings();
  const langObj = await trRepo.resolveLanguage(savedCfg.default_language || 'en');

  const { rows: topCats } = await safeQuery(
    `SELECT tr.title FROM ${db.t('categories')} c JOIN ${db.t('category_translations')} tr ON tr.category_id = c.id AND tr.language_id = $1 WHERE c.published = 1 ORDER BY c.id ASC LIMIT 12`,
    [langObj.lang_id]
  );

  const llmRes = await callLlmJson({
    systemPrompt: buildSeoSystemPrompt({ langObj, entityKind: 'website homepage', settings }),
    userPayload: {
      sitename: savedCfg.sitename || 'Taarifa',
      edition_label: savedCfg.edition_label || '',
      main_sections: topCats.map((r) => r.title).filter(Boolean)
    }
  });

  await aiSettingsService.recordTokenUsage({ userId, provider: llmRes.provider, model: llmRes.model, usage: llmRes.usage });

  const metaTitle = String(llmRes.data?.meta_title || '').trim().slice(0, settings.ai_seo_title_max || 60);
  const metaDesc = String(llmRes.data?.meta_description || '').trim().slice(0, settings.ai_seo_desc_max || 160);
  const metakey = String(llmRes.data?.metakey || '').trim().slice(0, 500);

  await settingsService.updateSettings({ metadesc: metaDesc, metakey });
  return { lang: langObj.sef, seo: { meta_title: metaTitle, meta_description: metaDesc, metakey } };
}

async function getSeoAudit() {
  const [artsRes, catsRes, pollsRes, cfg] = await Promise.all([
    safeQuery(
      `SELECT a.id, a.catid, tr.title, tr.meta_title, tr.meta_description, tr.meta_keywords, l.sef AS lang, l.title_native AS lang_name FROM ${db.t('articles')} a JOIN ${db.t('article_translations')} tr ON tr.article_id = a.id JOIN ${db.t('languages')} l ON l.lang_id = tr.language_id AND l.published = 1 ORDER BY a.id DESC, l.ordering ASC LIMIT 150`
    ),
    safeQuery(
      `SELECT c.id, tr.title, tr.meta_title, tr.meta_description, tr.meta_keywords, l.sef AS lang, l.title_native AS lang_name FROM ${db.t('categories')} c JOIN ${db.t('category_translations')} tr ON tr.category_id = c.id JOIN ${db.t('languages')} l ON l.lang_id = tr.language_id AND l.published = 1 ORDER BY c.id ASC, l.ordering ASC LIMIT 150`
    ),
    safeQuery(
      `SELECT p.id, pt.title, pt.meta_title, pt.meta_description, pt.meta_keywords, l.sef AS lang, l.title_native AS lang_name FROM ${db.t('polls')} p JOIN ${db.t('poll_translations')} pt ON pt.poll_id = p.id JOIN ${db.t('languages')} l ON l.lang_id = pt.language_id AND l.published = 1 ORDER BY p.id DESC, l.ordering ASC LIMIT 150`
    ),
    settingsService.getSettings()
  ]);

  const mapItem = (r, extra = {}) => ({
    id: r.id,
    ...extra,
    lang: r.lang,
    lang_name: r.lang_name,
    title: r.title,
    meta_title: r.meta_title || '',
    meta_description: r.meta_description || '',
    meta_keywords: r.meta_keywords || '',
    is_complete: Boolean(String(r.meta_title || '').trim() && String(r.meta_description || '').trim() && String(r.meta_keywords || '').trim())
  });

  return {
    homepage: {
      sitename: cfg.sitename || '',
      metadesc: cfg.metadesc || '',
      metakey: cfg.metakey || '',
      is_complete: Boolean(String(cfg.metadesc || '').trim() && String(cfg.metakey || '').trim())
    },
    articles: artsRes.rows.map((r) => mapItem(r, { catid: r.catid })),
    categories: catsRes.rows.map((r) => mapItem(r)),
    polls: pollsRes.rows.map((r) => mapItem(r))
  };
}

async function batchEnqueueSeo(items = [], { userId = null } = {}) {
  await aiSettingsService.ensureAiFeatureReady('ai_seo_enabled', 'ai_seo_disabled');
  if (!Array.isArray(items) || items.length === 0) {
    throw new BadRequestError({ code: 'ai_seo_no_items' });
  }

  const jobs = [];
  for (const item of items) {
    const kind = item.entity_type === 'category' ? 'seo_category' : (item.entity_type === 'poll' ? 'seo_poll' : 'seo_article');
    const id = Number(item.entity_id);
    const lang = String(item.lang || 'en').trim();
    if (!id) continue;

    const created = await aiQueueService.enqueueJobs({
      entityType: kind,
      entityId: id,
      sourceLangInput: lang,
      targetLangs: [lang],
      allowSameLanguage: true,
      userId
    });
    jobs.push(...created);
  }

  return { queued: true, count: jobs.length, jobs };
}

module.exports = {
  stripHtmlToPlain,
  getSeoAudit,
  generateArticleSeo,
  generateCategorySeo,
  generatePollSeo,
  generateHomepageSeo,
  batchEnqueueSeo
};
