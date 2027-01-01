const db = require('../../core/database/pool');
const trRepo = require('../../core/i18n/translations.repository');
const readRepo = require('./content.read.repository');

const {
  findLatest,
  findHomeFeed,
  findUnassignedInPeriod,
  findMostRead,
  findArchiveYears,
  findPaginated,
  findById,
  findAllForAdmin,
  findByIssue,
  findByAlias,
  findDistinctAuthors,
} = readRepo;

async function findTranslationsByArticleId(articleId) {
  if (!articleId) return [];
  const rows = await trRepo.getTranslations('article', articleId);
  return rows.map((r) => ({
    ...r,
    language: r.lang_code,
    alias: r.slug,
    metadesc: r.meta_description,
    is_ai_translated: r.translated_by === 'ai' ? 1 : 0
  }));
}

async function findTranslationByLang(articleId, lang) {
  const row = await trRepo.getTranslation('article', articleId, lang);
  if (!row) return null;
  return {
    ...row,
    language: row.lang_code,
    alias: row.slug,
    metadesc: row.meta_description,
    is_ai_translated: row.translated_by === 'ai' ? 1 : 0
  };
}

async function upsertTranslation(articleId, payload, options = {}) {
  const langInput = payload.language || payload.lang_sef || payload.language_id || 'en';
  const status = payload.status || (payload.is_ai_translated ? 'machine' : 'published');
  const translatedBy = payload.translated_by || (payload.is_ai_translated ? 'ai' : 'human');

  const res = await trRepo.upsertTranslation(
    'article',
    articleId,
    langInput,
    {
      title: payload.title,
      slug: payload.slug || payload.alias,
      introtext: payload.introtext,
      fulltext: payload.fulltext,
      meta_title: payload.meta_title,
      meta_description: payload.meta_description !== undefined ? payload.meta_description : payload.metadesc,
      og_image: payload.og_image,
      noindex: payload.noindex,
      status,
      source_hash: payload.source_hash,
      translated_by: translatedBy
    },
    options
  );

  if (res.skipped) return res.translation;
  const r = res.translation;
  return {
    ...r,
    alias: r.slug,
    metadesc: r.meta_description,
    is_ai_translated: r.translated_by === 'ai' ? 1 : 0
  };
}

async function incrementHits(id, lang = null) {
  await db.query(`UPDATE ${db.t('articles')} SET hits = hits + 1 WHERE id = $1`, [id]);
  if (lang) {
    const langId = await trRepo.resolveLanguageId(lang);
    if (langId) {
      await db.query(
        `UPDATE ${db.t('article_translations')} SET hits = hits + 1 WHERE article_id = $1 AND language_id = $2`,
        [id, langId]
      );
    }
  }
}

async function create({
  title,
  alias,
  slug,
  introtext = '',
  fulltext = '',
  catid = 0,
  created_by = 0,
  created_by_alias = '',
  issue_id = null,
  allow_comments = 1,
  featured = 0,
  state = 0,
  images = '{}',
  publish_up = null,
  publish_down = null,
  language = 'en',
  meta_title = '',
  meta_description = '',
  meta_keywords = '',
  metadesc = '',
  og_image = '',
  noindex = false
}) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const langObj = await trRepo.resolveLanguage(language, client);
    const origLangId = langObj.lang_id;

    const { rows } = await client.query(
      `INSERT INTO ${db.t('articles')}
         (catid, issue_id, original_language_id, state, publish_up, publish_down, featured, allow_comments, images, created_by, created_by_alias, created, modified)
       VALUES ($1, $2, $3, $4::smallint, $5::timestamptz, $6::timestamptz, $7::smallint, $8::smallint, $9, $10, $11, NOW(), NOW())
       RETURNING id, catid, issue_id, original_language_id, state, publish_up, publish_down, featured, allow_comments, images, created, hits`,
      [catid, issue_id || null, origLangId, state, publish_up || null, publish_down || null, featured ? 1 : 0, allow_comments, images, created_by, created_by_alias]
    );
    const article = rows[0];

    const finalMetaDesc = meta_description || metadesc || '';
    const sourceHash = trRepo.computeSourceHash({
      title,
      introtext,
      fulltext,
      meta_title,
      meta_description: finalMetaDesc
    });

    const trRes = await trRepo.upsertTranslation(
      'article',
      article.id,
      origLangId,
      {
        title,
        slug: slug || alias,
        introtext,
        fulltext,
        meta_title,
        meta_description: finalMetaDesc,
        meta_keywords,
        og_image,
        noindex: Boolean(noindex),
        status: Number(state) === 1 ? 'published' : 'draft',
        source_hash: sourceHash,
        translated_by: 'human'
      },
      { forceOverwrite: true },
      client
    );

    await client.query('COMMIT');
    const tr = trRes.translation;
    return {
      ...article,
      title: tr.title,
      slug: tr.slug,
      alias: tr.slug,
      introtext: tr.introtext,
      fulltext: tr.fulltext,
      language: langObj.lang_code,
      lang_sef: langObj.sef
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function update(id, {
  title,
  alias,
  slug,
  introtext = '',
  fulltext = '',
  catid,
  created_by_alias = '',
  issue_id = null,
  allow_comments = 1,
  featured = 0,
  state = 1,
  images = '{}',
  publish_up,
  publish_down,
  language = 'en',
  meta_title = '',
  meta_description = '',
  meta_keywords = '',
  metadesc = '',
  og_image = '',
  noindex = false,
  translation_status
}) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const existingRes = await client.query(`SELECT * FROM ${db.t('articles')} WHERE id = $1`, [id]);
    const existing = existingRes.rows[0];
    if (!existing) {
      await client.query('ROLLBACK');
      return null;
    }

    const langObj = await trRepo.resolveLanguage(language || existing.original_language_id, client);

    const { rows } = await client.query(
      `UPDATE ${db.t('articles')}
       SET catid = $1,
           created_by_alias = $2,
           issue_id = $3,
           allow_comments = $4::smallint,
           featured = $5::smallint,
           state = $6::smallint,
           images = $7,
           publish_up = $8::timestamptz,
           publish_down = $9::timestamptz,
           modified = NOW()
       WHERE id = $10
       RETURNING id, catid, issue_id, original_language_id, state, publish_up, publish_down, featured, allow_comments, images, created, hits`,
      [
        catid,
        created_by_alias,
        issue_id || null,
        allow_comments,
        featured ? 1 : 0,
        state,
        images,
        publish_up !== undefined ? (publish_up || null) : existing.publish_up,
        publish_down !== undefined ? (publish_down || null) : existing.publish_down,
        id
      ]
    );
    const parentRow = rows[0];

    const finalMetaDesc = meta_description || metadesc || '';
    const isOriginal = langObj.lang_id === existing.original_language_id;
    const sourceHash = isOriginal
      ? trRepo.computeSourceHash({ title, introtext, fulltext, meta_title, meta_description: finalMetaDesc })
      : undefined;

    const status = translation_status || (Number(state) === 1 ? 'published' : 'draft');

    const trRes = await trRepo.upsertTranslation(
      'article',
      id,
      langObj.lang_id,
      {
        title,
        slug: slug || alias,
        introtext,
        fulltext,
        meta_title,
        meta_description: finalMetaDesc,
        meta_keywords,
        og_image,
        noindex: Boolean(noindex),
        status,
        ...(sourceHash ? { source_hash: sourceHash } : {}),
        translated_by: 'human'
      },
      { forceOverwrite: true },
      client
    );

    await client.query('COMMIT');
    const tr = trRes.translation;
    return {
      ...parentRow,
      title: tr.title,
      slug: tr.slug,
      alias: tr.slug,
      introtext: tr.introtext,
      fulltext: tr.fulltext,
      language: langObj.lang_code,
      lang_sef: langObj.sef
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function updateState(id, state) {
  const { rows } = await db.query(
    `UPDATE ${db.t('articles')}
     SET state = $1::smallint,
         modified = NOW(),
         publish_up = CASE WHEN $1::smallint = 1 AND publish_up IS NULL THEN NOW() ELSE publish_up END
     WHERE id = $2
     RETURNING id, state, catid, issue_id, allow_comments, featured, created, hits, images`,
    [state, id]
  );
  if (!rows[0]) return null;

  if (Number(state) === 1) {
    await db.query(
      `UPDATE ${db.t('article_translations')}
       SET status = 'published', updated_at = NOW()
       WHERE article_id = $1
         AND language_id = (SELECT original_language_id FROM ${db.t('articles')} WHERE id = $1)`,
      [id]
    );
  }
  return rows[0];
}

async function remove(id) {
  const artId = Number(id);
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    await client.query(`DELETE FROM ${db.t('article_translations')} WHERE article_id = $1`, [artId]);
    const res = await client.query(`DELETE FROM ${db.t('articles')} WHERE id = $1 RETURNING id`, [artId]);
    await client.query('COMMIT');
    return Boolean(res.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  findLatest,
  findHomeFeed,
  findUnassignedInPeriod,
  findMostRead,
  findArchiveYears,
  findPaginated,
  findById,
  findTranslationsByArticleId,
  findTranslationByLang,
  upsertTranslation,
  findByAlias,
  findDistinctAuthors,
  incrementHits,
  create,
  update,
  findAllForAdmin,
  updateState,
  findByIssue,
  remove
};
