const db = require('../../core/database/pool');
const trRepo = require('../../core/i18n/translations.repository');
const { resolveAlias } = require('../../core/utils/slugify');
const { NotFoundError } = require('../../core/server/AppError');

function registerMenuAiHandlers(context) {
  if (!context?.ai) return;

  const menuTranslateHandler = async ({ entityId, targetLangInput, forceOverwrite, jobId, userId }) => {
    const targetLangObj = await trRepo.resolveLanguage(targetLangInput);
    const { rows } = await db.query(`SELECT * FROM ${db.t('menu')} WHERE id = $1`, [Number(entityId)]);
    const source = rows[0];
    if (!source) throw new NotFoundError({ code: 'menu_not_found' });

    const allTrs = await db.query(
      `SELECT tr.*, l.sef, l.lang_code, l.title AS lang_title, l.title_native, l.bcp47, l.lang_id
       FROM ${db.t('menu_translations')} tr
       JOIN ${db.t('languages')} l ON l.lang_id = tr.language_id
       WHERE tr.menu_id = $1
       ORDER BY l.is_default DESC, tr.id ASC`,
      [source.id]
    );
    const baseTr = allTrs.rows[0];
    if (!baseTr) throw new NotFoundError({ code: 'menu_not_found' });

    const sourceLangObj = await trRepo.resolveLanguage(baseTr.lang_id);
    if (sourceLangObj.lang_id === targetLangObj.lang_id) {
      return { skipped: true, reason: 'same_language' };
    }

    const { translated, usage, provider, model } = await context.ai.translateFieldsWithChunking({
      sourceLangObj,
      targetLangObj,
      fields: { title: baseTr.title || '' },
      htmlFields: []
    });

    await context.ai.recordTokenUsage({ jobId, userId, provider, model, usage });

    const translatedTitle = String(translated.title || baseTr.title).trim();
    const prevTr = await trRepo.getTranslation('menu', source.id, targetLangObj.lang_id);
    const slug = prevTr?.slug || resolveAlias('', translatedTitle) || `${baseTr.slug || 'menu'}-${targetLangObj.sef}`;
    let link = prevTr?.link || baseTr.link || '';
    if (link.startsWith(`/${sourceLangObj.sef}/`)) {
      link = `/${targetLangObj.sef}/` + link.slice(sourceLangObj.sef.length + 2);
    }

    const upsertRes = await trRepo.upsertTranslation(
      'menu',
      source.id,
      targetLangObj.lang_id,
      {
        title: translatedTitle,
        slug,
        link,
        status: 'machine',
        translated_by: 'ai'
      },
      { forceOverwrite }
    );

    return { skipped: upsertRes.skipped, action: prevTr ? 'updated' : 'created', menuItem: upsertRes.translation };
  };
  context.ai.registerHandler('menu', menuTranslateHandler);
  context.ai.registerHandler('menu_item', menuTranslateHandler);

  const menuTitleResolver = async (job) => {
    const { rows } = await db.query(
      `SELECT title FROM ${db.t('menu_translations')} WHERE menu_id = $1 ORDER BY (language_id = $2) DESC, id ASC LIMIT 1`,
      [job.entity_id, job.source_language_id]
    );
    return rows[0]?.title || null;
  };
  context.ai.registerTitleResolver('menu', menuTitleResolver);
  context.ai.registerTitleResolver('menu_item', menuTitleResolver);

  context.ai.registerUntranslatedProvider('menu_items', async (activeLangs) => {
    const { rows } = await db.query(
      `SELECT m.id, m.menutype,
              COALESCE(orig.source_lang, 'ru') AS source_lang,
              COALESCE(orig.title, '#' || m.id) AS title,
              ARRAY(
                SELECT l.sef FROM ${db.t('menu_translations')} tr
                JOIN ${db.t('languages')} l ON l.lang_id = tr.language_id
                WHERE tr.menu_id = m.id
              ) AS existing_langs
       FROM ${db.t('menu')} m
       LEFT JOIN LATERAL (
         SELECT tr_o.title, l_o.sef AS source_lang
         FROM ${db.t('menu_translations')} tr_o
         JOIN ${db.t('languages')} l_o ON l_o.lang_id = tr_o.language_id
         WHERE tr_o.menu_id = m.id
         ORDER BY l_o.is_default DESC, tr_o.id ASC
         LIMIT 1
       ) orig ON TRUE
       ORDER BY m.id ASC LIMIT 100`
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

module.exports = { registerMenuAiHandlers };
