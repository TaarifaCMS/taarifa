const db = require('../../core/database/pool');
const trRepo = require('../../core/i18n/translations.repository');
const { resolveAlias } = require('../../core/utils/slugify');
const { NotFoundError } = require('../../core/server/AppError');

function registerPollAiHandlers(context) {
  if (!context?.ai) return;

  context.ai.registerHandler('poll', async ({ entityId, targetLangInput, forceOverwrite, jobId, userId }) => {
    const targetLangObj = await trRepo.resolveLanguage(targetLangInput);
    const { rows } = await db.query(`SELECT * FROM ${db.t('polls')} WHERE id = $1`, [Number(entityId)]);
    const source = rows[0];
    if (!source) throw new NotFoundError({ code: 'not_found' });

    const sourceLangObj = await trRepo.resolveLanguage(source.original_language_id || 'en');
    if (sourceLangObj.lang_id === targetLangObj.lang_id) {
      return { skipped: true, reason: 'same_language' };
    }

    const baseTrRes = await db.query(
      `SELECT * FROM ${db.t('poll_translations')} WHERE poll_id = $1 AND language_id = $2`,
      [source.id, sourceLangObj.lang_id]
    );
    const baseTr = baseTrRes.rows[0];
    if (!baseTr) throw new NotFoundError({ code: 'not_found' });

    const optRes = await db.query(
      `SELECT o.id, o.ordering, COALESCE(ot.label, '') AS title
       FROM ${db.t('poll_options')} o
       LEFT JOIN ${db.t('poll_option_translations')} ot
         ON ot.option_id = o.id AND ot.language_id = $2
       WHERE o.poll_id = $1
       ORDER BY o.ordering ASC, o.id ASC`,
      [source.id, sourceLangObj.lang_id]
    );

    const fieldsPayload = {
      title: baseTr.title || '',
      description: baseTr.description || '',
      meta_title: baseTr.meta_title || '',
      meta_description: baseTr.meta_description || '',
      meta_keywords: baseTr.meta_keywords || ''
    };
    for (const opt of optRes.rows) {
      fieldsPayload[`opt_${opt.id}`] = opt.title || '';
    }

    const { translated, usage, provider, model } = await context.ai.translateFieldsWithChunking({
      sourceLangObj,
      targetLangObj,
      fields: fieldsPayload,
      htmlFields: ['description']
    });

    await context.ai.recordTokenUsage({ jobId, userId, provider, model, usage });

    const translatedTitle = String(translated.title || baseTr.title).trim();
    const prevTrRes = await db.query(
      `SELECT * FROM ${db.t('poll_translations')} WHERE poll_id = $1 AND language_id = $2`,
      [source.id, targetLangObj.lang_id]
    );
    const prevTr = prevTrRes.rows[0];
    const slug = prevTr?.slug || resolveAlias('', translatedTitle) || `${baseTr.slug}-${targetLangObj.sef}`;

    if (prevTr && !forceOverwrite) {
      return { skipped: true, reason: 'already_exists' };
    }

    await db.query(
      `INSERT INTO ${db.t('poll_translations')}
         (poll_id, language_id, title, slug, description, meta_title, meta_description, meta_keywords, status, translated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'machine', 'ai')
       ON CONFLICT (poll_id, language_id) DO UPDATE SET
         title = EXCLUDED.title,
         description = EXCLUDED.description,
         meta_title = EXCLUDED.meta_title,
         meta_description = EXCLUDED.meta_description,
         meta_keywords = EXCLUDED.meta_keywords,
         status = 'machine',
         translated_by = 'ai',
         updated_at = NOW()`,
      [
        source.id,
        targetLangObj.lang_id,
        translatedTitle,
        slug,
        translated.description ?? baseTr.description ?? '',
        translated.meta_title ?? '',
        translated.meta_description ?? '',
        translated.meta_keywords ?? ''
      ]
    );

    for (const opt of optRes.rows) {
      const optTitle = String(translated[`opt_${opt.id}`] || opt.title || '').trim();
      await db.query(
        `INSERT INTO ${db.t('poll_option_translations')} (option_id, language_id, label)
         VALUES ($1, $2, $3)
         ON CONFLICT (option_id, language_id) DO UPDATE SET label = EXCLUDED.label`,
        [opt.id, targetLangObj.lang_id, optTitle]
      );
    }

    return { skipped: false, action: prevTr ? 'updated' : 'created', poll_id: source.id };
  });

  context.ai.registerTitleResolver(['poll', 'seo_poll'], async (job) => {
    const { rows } = await db.query(
      `SELECT title FROM ${db.t('poll_translations')} WHERE poll_id = $1 ORDER BY (language_id = $2) DESC, id ASC LIMIT 1`,
      [job.entity_id, job.source_language_id]
    );
    return rows[0]?.title || null;
  });

  context.ai.registerUntranslatedProvider('polls', async (activeLangs) => {
    const { rows } = await db.query(
      `SELECT p.id, l_orig.sef AS source_lang, COALESCE(tr_o.title, '#' || p.id) AS title, ARRAY( SELECT l.sef FROM ${db.t('poll_translations')} pt JOIN ${db.t('languages')} l ON l.lang_id = pt.language_id WHERE pt.poll_id = p.id ) AS existing_langs FROM ${db.t('polls')} p JOIN ${db.t('languages')} l_orig ON l_orig.lang_id = p.original_language_id LEFT JOIN ${db.t('poll_translations')} tr_o ON tr_o.poll_id = p.id AND tr_o.language_id = p.original_language_id ORDER BY p.id DESC LIMIT 100`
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

module.exports = { registerPollAiHandlers };
