const db = require('../database/pool');
const { resolveAlias } = require('../utils/slugify');
const trRepo = require('../i18n/translations.repository');
const { buildCategoryTree, flattenWithDepth } = require('./category.tree');

async function findPublished(extension = 'articles', lang = 'en') {
  const { rows } = await db.query(
    `SELECT c.id,
            c.parent_id,
            c.extension,
            tr.title,
            tr.slug,
            tr.slug AS alias,
            c.icon,
            tr.intro_text,
            tr.description,
            tr.meta_title,
            tr.meta_description,
            tr.meta_description AS metadesc,
            tr.og_image,
            tr.noindex,
            l_req.sef AS lang_sef,
            l_req.lang_code AS language
     FROM ${db.t('categories')} c
     JOIN ${db.t('languages')} l_req ON (
       LOWER(l_req.sef) = LOWER($2)
       OR LOWER(l_req.lang_code) = LOWER($2)
     )
     JOIN ${db.t('category_translations')} tr
       ON tr.category_id = c.id
      AND tr.language_id = l_req.lang_id
      AND tr.status = 'published'
     WHERE c.published = 1 AND c.extension = $1
     ORDER BY c.ordering ASC, c.lft ASC, c.id ASC`,
    [extension, lang]
  );

  return buildCategoryTree(rows);
}

async function findAll(extension = 'articles') {
  const { rows } = await db.query(
    `SELECT c.id,
            c.parent_id,
            c.extension,
            COALESCE(tr_orig.title, '') AS title,
            COALESCE(tr_orig.slug, '') AS slug,
            COALESCE(tr_orig.slug, '') AS alias,
            c.icon,
            COALESCE(tr_orig.intro_text, '') AS intro_text,
            COALESCE(tr_orig.description, '') AS description,
            COALESCE(tr_orig.meta_title, '') AS meta_title,
            COALESCE(tr_orig.meta_description, '') AS meta_description,
            COALESCE(tr_orig.meta_keywords, '') AS meta_keywords,
            COALESCE(tr_orig.meta_description, '') AS metadesc,
            COALESCE(tr_orig.meta_keywords, '') AS metakey,
            c.published,
            c.ordering,
            c.original_language_id,
            l_orig.sef AS lang_sef,
            l_orig.lang_code AS language,
            COALESCE(
              (SELECT json_agg(json_build_object(
                'language_id', tr.language_id,
                'lang_sef', l.sef,
                'language', l.lang_code,
                'title', tr.title,
                'slug', tr.slug,
                'intro_text', tr.intro_text,
                'description', tr.description,
                'meta_title', tr.meta_title,
                'meta_description', tr.meta_description,
                'meta_keywords', tr.meta_keywords,
                'status', tr.status,
                'translated_by', tr.translated_by,
                'is_outdated', CASE
                  WHEN tr.language_id <> c.original_language_id
                    AND tr_orig.source_hash <> ''
                    AND tr.source_hash <> ''
                    AND tr.source_hash <> tr_orig.source_hash
                  THEN TRUE
                  ELSE FALSE
                END
              ) ORDER BY l.ordering ASC, l.lang_id ASC)
              FROM ${db.t('category_translations')} tr
              JOIN ${db.t('languages')} l ON l.lang_id = tr.language_id
              WHERE tr.category_id = c.id),
              '[]'::json
            ) AS translations
     FROM ${db.t('categories')} c
     JOIN ${db.t('languages')} l_orig ON l_orig.lang_id = c.original_language_id
     LEFT JOIN ${db.t('category_translations')} tr_orig
       ON tr_orig.category_id = c.id AND tr_orig.language_id = c.original_language_id
     WHERE c.extension = $1
     ORDER BY c.ordering ASC, c.lft ASC, c.id ASC`,
    [extension]
  );
  return flattenWithDepth(buildCategoryTree(rows));
}

async function findById(id, lang = null) {
  const { rows } = await db.query(
    `SELECT c.id,
            c.parent_id,
            c.extension,
            COALESCE(tr.title, tr_orig.title, '') AS title,
            COALESCE(tr.slug, tr_orig.slug, '') AS slug,
            COALESCE(tr.slug, tr_orig.slug, '') AS alias,
            c.icon,
            COALESCE(tr.intro_text, tr_orig.intro_text, '') AS intro_text,
            COALESCE(tr.description, tr_orig.description, '') AS description,
            COALESCE(tr.meta_title, tr_orig.meta_title, '') AS meta_title,
            COALESCE(tr.meta_description, tr_orig.meta_description, '') AS meta_description,
            COALESCE(tr.meta_description, tr_orig.meta_description, '') AS metadesc,
            COALESCE(tr.og_image, tr_orig.og_image, '') AS og_image,
            COALESCE(tr.noindex, tr_orig.noindex, FALSE) AS noindex,
            COALESCE(tr.status, tr_orig.status, 'draft') AS translation_status,
            c.published,
            c.ordering,
            c.original_language_id,
            COALESCE(l_req.sef, l_orig.sef) AS lang_sef,
            COALESCE(l_req.lang_code, l_orig.lang_code) AS language
     FROM ${db.t('categories')} c
     JOIN ${db.t('languages')} l_orig ON l_orig.lang_id = c.original_language_id
     LEFT JOIN ${db.t('category_translations')} tr_orig
       ON tr_orig.category_id = c.id AND tr_orig.language_id = c.original_language_id
     LEFT JOIN ${db.t('languages')} l_req ON (
       $2::text IS NOT NULL AND (
         LOWER(l_req.sef) = LOWER($2)
         OR LOWER(l_req.lang_code) = LOWER($2)
       )
     )
     LEFT JOIN ${db.t('category_translations')} tr
       ON tr.category_id = c.id AND tr.language_id = l_req.lang_id
     WHERE c.id = $1`,
    [id, lang]
  );
  if (!rows[0]) return null;

  const translations = await trRepo.getTranslations('category', id);
  return { ...rows[0], translations };
}

async function findByIds(ids, lang = 'en') {
  const cleanIds = Array.isArray(ids) ? ids.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
  if (cleanIds.length === 0) return [];

  const { rows } = await db.query(
    `SELECT c.id,
            c.parent_id,
            c.extension,
            COALESCE(tr.title, tr_orig.title, '') AS title,
            COALESCE(tr.slug, tr_orig.slug, '') AS slug,
            COALESCE(tr.slug, tr_orig.slug, '') AS alias,
            c.icon
     FROM ${db.t('categories')} c
     LEFT JOIN ${db.t('languages')} l_req ON (
       LOWER(l_req.sef) = LOWER($2)
       OR LOWER(l_req.lang_code) = LOWER($2)
     )
     LEFT JOIN ${db.t('category_translations')} tr
       ON tr.category_id = c.id AND tr.language_id = l_req.lang_id
     LEFT JOIN ${db.t('category_translations')} tr_orig
       ON tr_orig.category_id = c.id AND tr_orig.language_id = c.original_language_id
     WHERE c.id = ANY($1::int[])`,
    [cleanIds, lang]
  );
  return rows;
}

async function findBySlug(extension = 'articles', slugOrAlias, lang = 'en') {
  const { rows } = await db.query(
    `SELECT c.id,
            c.parent_id,
            c.extension,
            COALESCE(tr_req.title, tr_orig.title) AS title,
            COALESCE(tr_req.slug, tr_orig.slug) AS slug,
            COALESCE(tr_req.slug, tr_orig.slug) AS alias,
            c.icon,
            COALESCE(tr_req.intro_text, tr_orig.intro_text) AS intro_text,
            COALESCE(tr_req.description, tr_orig.description) AS description,
            COALESCE(tr_req.meta_title, tr_orig.meta_title) AS meta_title,
            COALESCE(tr_req.meta_description, tr_orig.meta_description) AS meta_description,
            COALESCE(tr_req.meta_description, tr_orig.meta_description) AS metadesc,
            COALESCE(tr_req.og_image, tr_orig.og_image) AS og_image,
            COALESCE(tr_req.noindex, tr_orig.noindex) AS noindex,
            l_req.sef AS lang_sef,
            l_req.lang_code AS language,
            pt.title AS parent_title,
            pt.slug AS parent_alias
     FROM ${db.t('categories')} c
     JOIN ${db.t('languages')} l_req ON (
       LOWER(l_req.sef) = LOWER($3)
       OR LOWER(l_req.lang_code) = LOWER($3)
     )
     LEFT JOIN ${db.t('category_translations')} tr_req
       ON tr_req.category_id = c.id AND tr_req.language_id = l_req.lang_id
     LEFT JOIN ${db.t('category_translations')} tr_orig
       ON tr_orig.category_id = c.id AND tr_orig.language_id = c.original_language_id
     LEFT JOIN ${db.t('categories')} p ON p.id = c.parent_id
     LEFT JOIN ${db.t('category_translations')} pt
       ON pt.category_id = p.id AND pt.language_id = l_req.lang_id
     WHERE c.published = 1
       AND c.extension = $1
       AND EXISTS (
         SELECT 1 FROM ${db.t('category_translations')} tr_any
         WHERE tr_any.category_id = c.id AND LOWER(tr_any.slug) = LOWER($2)
       )
     LIMIT 1`,
    [extension, slugOrAlias, lang]
  );
  if (!rows[0]) return null;

  const { rows: children } = await db.query(
    `SELECT c.id,
            tr.title,
            tr.slug,
            tr.slug AS alias,
            c.icon,
            tr.intro_text
     FROM ${db.t('categories')} c
     JOIN ${db.t('languages')} l_req ON (
       LOWER(l_req.sef) = LOWER($2)
       OR LOWER(l_req.lang_code) = LOWER($2)
     )
     JOIN ${db.t('category_translations')} tr
       ON tr.category_id = c.id
      AND tr.language_id = l_req.lang_id
      AND tr.status = 'published'
     WHERE c.parent_id = $1 AND c.published = 1 AND c.extension = $3
     ORDER BY c.ordering ASC, c.lft ASC, c.id ASC`,
    [rows[0].id, lang, extension]
  );

  return { ...rows[0], children };
}

async function getBreadcrumb(id, lang = 'en') {
  const trail = [];
  let currentId = Number(id);
  const visited = new Set();

  while (currentId > 0 && !visited.has(currentId)) {
    visited.add(currentId);
    const cat = await findById(currentId, lang);
    if (!cat) break;
    trail.unshift({
      id: cat.id,
      title: cat.title,
      slug: cat.slug,
      extension: cat.extension
    });
    currentId = Number(cat.parent_id) || 0;
  }

  return trail;
}

async function create(data) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const extension = String(data.extension || 'articles').trim().toLowerCase() || 'articles';
    const title = String(data.title || '').trim();
    const slug = resolveAlias(data.slug || data.alias, title);
    const parentId = Math.max(0, Number(data.parent_id) || 0);
    const published = data.published !== undefined ? Number(data.published) : 1;
    const ordering = Number(data.ordering) || 0;

    const langObj = await trRepo.resolveLanguage(data.language || 'en', client);

    const { rows } = await client.query(
      `INSERT INTO ${db.t('categories')}
         (parent_id, icon, original_language_id, published, ordering, level, extension, created_time, modified_time)
       VALUES ($1, $2, $3, $4::smallint, $5, $6, $7, NOW(), NOW())
       RETURNING id, parent_id, extension, icon, original_language_id, published, ordering`,
      [parentId, String(data.icon || '').trim(), langObj.lang_id, published, ordering, parentId > 0 ? 2 : 1, extension]
    );
    const cat = rows[0];

    const metaDesc = String(data.meta_description ?? data.metadesc ?? '').trim();
    const metaTitle = String(data.meta_title || '').trim();
    const introText = data.intro_text || '';
    const description = data.description || '';

    const sourceHash = trRepo.computeSourceHash({
      title,
      intro_text: introText,
      description,
      meta_title: metaTitle,
      meta_description: metaDesc
    });

    const trRes = await trRepo.upsertTranslation(
      'category',
      cat.id,
      langObj.lang_id,
      {
        extension,
        title,
        slug,
        path: slug,
        intro_text: introText,
        description,
        meta_title: metaTitle,
        meta_description: metaDesc,
        meta_keywords: String(data.meta_keywords || data.metakey || '').trim(),
        og_image: String(data.og_image || '').trim(),
        noindex: Boolean(data.noindex),
        status: published === 1 ? 'published' : 'draft',
        source_hash: sourceHash,
        translated_by: 'human'
      },
      { forceOverwrite: true },
      client
    );

    await client.query('COMMIT');
    const tr = trRes.translation;
    return {
      ...cat,
      title: tr.title,
      slug: tr.slug,
      alias: tr.slug,
      intro_text: tr.intro_text,
      description: tr.description,
      meta_title: tr.meta_title,
      meta_description: tr.meta_description,
      meta_keywords: tr.meta_keywords || '',
      metadesc: tr.meta_description,
      metakey: tr.meta_keywords || '',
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

async function update(id, data) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const existing = await findById(id, data.language || null);
    if (!existing) {
      await client.query('ROLLBACK');
      return null;
    }

    let parentId = data.parent_id !== undefined ? Math.max(0, Number(data.parent_id) || 0) : existing.parent_id;
    if (parentId === Number(id)) parentId = 0;

    const published = data.published !== undefined ? Number(data.published) : existing.published;
    const ordering = data.ordering !== undefined ? Number(data.ordering) : existing.ordering;
    const langObj = await trRepo.resolveLanguage(data.language || existing.original_language_id, client);

    const { rows } = await client.query(
      `UPDATE ${db.t('categories')}
       SET parent_id = $1, icon = $2, published = $3::smallint, ordering = $4, level = $5, modified_time = NOW()
       WHERE id = $6
       RETURNING id, parent_id, extension, icon, original_language_id, published, ordering`,
      [parentId, data.icon !== undefined ? String(data.icon).trim() : existing.icon, published, ordering, parentId > 0 ? 2 : 1, id]
    );
    const cat = rows[0];

    const title = data.title !== undefined ? String(data.title).trim() : existing.title;
    const rawSlug = data.slug !== undefined ? data.slug : data.alias;
    const slug = rawSlug !== undefined && String(rawSlug).trim() ? resolveAlias(rawSlug, title) : existing.slug;
    const introText = data.intro_text !== undefined ? data.intro_text : existing.intro_text;
    const description = data.description !== undefined ? data.description : existing.description;
    const metaTitle = data.meta_title !== undefined ? String(data.meta_title).trim() : existing.meta_title;
    const metaDesc =
      data.meta_description !== undefined
        ? String(data.meta_description).trim()
        : data.metadesc !== undefined
          ? String(data.metadesc).trim()
          : existing.meta_description;

    const isOriginal = langObj.lang_id === existing.original_language_id;
    const prevLangTr = isOriginal
      ? null
      : await trRepo.getTranslation('category', id, langObj.lang_id, client);
    const nextTranslationStatus = data.translation_status
      ? data.translation_status
      : isOriginal
        ? (published === 1 ? 'published' : 'draft')
        : (prevLangTr?.status || 'draft');
    const sourceHash = isOriginal
      ? trRepo.computeSourceHash({ title, intro_text: introText, description, meta_title: metaTitle, meta_description: metaDesc })
      : undefined;

    const trRes = await trRepo.upsertTranslation(
      'category',
      id,
      langObj.lang_id,
      {
        extension: cat.extension,
        title,
        slug,
        path: slug,
        intro_text: introText,
        description,
        meta_title: metaTitle,
        meta_description: metaDesc,
        meta_keywords: String(data.meta_keywords || data.metakey || '').trim(),
        og_image: data.og_image !== undefined ? String(data.og_image).trim() : existing.og_image,
        noindex: data.noindex !== undefined ? Boolean(data.noindex) : Boolean(existing.noindex),
        status: nextTranslationStatus,
        ...(sourceHash ? { source_hash: sourceHash } : {}),
        translated_by: 'human'
      },
      { forceOverwrite: true },
      client
    );

    await client.query('COMMIT');
    const tr = trRes.translation;
    return {
      ...cat,
      title: tr.title,
      slug: tr.slug,
      alias: tr.slug,
      intro_text: tr.intro_text,
      description: tr.description,
      meta_title: tr.meta_title,
      meta_description: tr.meta_description,
      meta_keywords: tr.meta_keywords || '',
      metadesc: tr.meta_description,
      metakey: tr.meta_keywords || '',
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

async function remove(id) {
  await db.query(`UPDATE ${db.t('categories')} SET parent_id = 0 WHERE parent_id = $1`, [id]);
  await db.query(`DELETE FROM ${db.t('categories')} WHERE id = $1`, [id]);
}

module.exports = {
  findPublished,
  findAll,
  findById,
  findByIds,
  findBySlug,
  getBreadcrumb,
  create,
  update,
  remove
};
