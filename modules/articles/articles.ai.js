const db = require('../../core/database/pool');
const trRepo = require('../../core/i18n/translations.repository');
const { resolveAlias } = require('../../core/utils/slugify');
const { NotFoundError } = require('../../core/server/AppError');

function registerArticleAiHandlers(context) {
  if (!context?.ai) return;

  context.ai.registerHandler('article', async ({ entityId, targetLangInput, forceOverwrite, jobId, userId }) => {
    const targetLangObj = await trRepo.resolveLanguage(targetLangInput);
    const { rows } = await db.query(`SELECT * FROM ${db.t('articles')} WHERE id = $1`, [Number(entityId)]);
    const source = rows[0];
    if (!source) throw new NotFoundError({ code: 'article_not_found' });

    const sourceLangObj = await trRepo.resolveLanguage(source.original_language_id || 'en');
    if (sourceLangObj.lang_id === targetLangObj.lang_id) {
      return { skipped: true, reason: 'same_language' };
    }

    const baseTr = await trRepo.getTranslation('article', source.id, sourceLangObj.lang_id);
    if (!baseTr) throw new NotFoundError({ code: 'article_not_found' });

    const { translated, usage, provider, model } = await context.ai.translateFieldsWithChunking({
      sourceLangObj,
      targetLangObj,
      fields: {
        title: baseTr.title || '',
        introtext: baseTr.introtext || '',
        fulltext: baseTr.fulltext || '',
        meta_title: baseTr.meta_title || '',
        meta_description: baseTr.meta_description || '',
        meta_keywords: baseTr.meta_keywords || ''
      },
      htmlFields: ['introtext', 'fulltext']
    });

    await context.ai.recordTokenUsage({ jobId, userId, provider, model, usage });

    const translatedTitle = String(translated.title || baseTr.title).trim();
    const prevTr = await trRepo.getTranslation('article', source.id, targetLangObj.lang_id);
    const slug = prevTr?.slug || resolveAlias('', translatedTitle) || `${baseTr.slug}-${targetLangObj.sef}`;

    const upsertRes = await trRepo.upsertTranslation(
      'article',
      source.id,
      targetLangObj.lang_id,
      {
        title: translatedTitle,
        slug,
        introtext: translated.introtext ?? baseTr.introtext ?? '',
        fulltext: translated.fulltext ?? baseTr.fulltext ?? '',
        meta_title: translated.meta_title ?? '',
        meta_description: translated.meta_description ?? '',
        meta_keywords: translated.meta_keywords ?? '',
        og_image: baseTr.og_image || '',
        noindex: Boolean(baseTr.noindex),
        status: 'machine',
        translated_by: 'ai'
      },
      { forceOverwrite }
    );


    const combinedHtml = `${baseTr.introtext || ''} ${baseTr.fulltext || ''}`;
    const pollIds = [...new Set([...combinedHtml.matchAll(/\[\[poll:(\d+)\]\]/gi)].map((m) => Number(m[1])).filter(Boolean))];
    if (pollIds.length > 0 && typeof context.ai.hasHandler === 'function' && context.ai.hasHandler('poll')) {
      for (const pollId of pollIds) {
        try {
          await context.ai.executeEntityTranslation({
            entityType: 'poll',
            entityId: pollId,
            targetLangInput: targetLangObj.sef,
            forceOverwrite,
            jobId,
            userId
          });
        } catch (pollErr) {
          console.warn(`[Articles AI] Embedded poll #${pollId} translation skipped:`, pollErr.message);
        }
      }
    }

    return {
      skipped: upsertRes.skipped,
      action: prevTr ? 'updated' : 'created',
      article: upsertRes.translation
    };
  });

  context.ai.registerTitleResolver(['article', 'seo_article'], async (job) => {
    const { rows } = await db.query(
      `SELECT title FROM ${db.t('article_translations')} WHERE article_id = $1 ORDER BY (language_id = $2) DESC, id ASC LIMIT 1`,
      [job.entity_id, job.source_language_id]
    );
    return rows[0]?.title || null;
  });

  context.ai.registerUntranslatedProvider('articles', async (activeLangs) => {
    const { rows } = await db.query(
      `SELECT a.id, a.catid, l_orig.sef AS source_lang, COALESCE(tr_o.title, '#' || a.id) AS title, ARRAY( SELECT l.sef FROM ${db.t('article_translations')} tr JOIN ${db.t('languages')} l ON l.lang_id = tr.language_id WHERE tr.article_id = a.id ) AS existing_langs FROM ${db.t('articles')} a JOIN ${db.t('languages')} l_orig ON l_orig.lang_id = a.original_language_id LEFT JOIN ${db.t('article_translations')} tr_o ON tr_o.article_id = a.id AND tr_o.language_id = a.original_language_id ORDER BY a.id DESC LIMIT 100`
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

module.exports = { registerArticleAiHandlers };
