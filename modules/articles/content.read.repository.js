const db = require('../../core/database/pool');

function publicLanguageJoin(langParamIdx) {
  const at = db.t('article_translations');
  const l = db.t('languages');
  return `
    JOIN ${l} l_req ON (
      LOWER(l_req.sef) = LOWER($${langParamIdx})
      OR LOWER(l_req.lang_code) = LOWER($${langParamIdx})
    )
    JOIN ${at} tr ON tr.article_id = a.id
      AND tr.language_id = l_req.lang_id
      AND tr.status = 'published'
  `;
}

async function findLatest(limit = 15, lang = 'en') {
  const { rows } = await db.query(
    `SELECT a.id,
            tr.title,
            tr.slug,
            tr.slug AS alias,
            tr.introtext,
            a.created,
            a.created_by_alias,
            a.hits,
            tr.hits AS lang_hits,
            a.images,
            a.featured,
            l_req.sef AS lang_sef,
            l_req.lang_code AS language,
            ct.title AS rubric,
            ct.slug AS rubric_alias
     FROM ${db.t('articles')} a
     ${publicLanguageJoin(1)}
     LEFT JOIN ${db.t('categories')} c ON a.catid = c.id
     LEFT JOIN ${db.t('category_translations')} ct ON ct.category_id = c.id AND ct.language_id = l_req.lang_id
     WHERE a.state = 1 AND (a.publish_up IS NULL OR a.publish_up <= NOW()) AND (a.publish_down IS NULL OR a.publish_down > NOW()) AND a.catid > 0
     ORDER BY a.created DESC
     LIMIT $2`,
    [lang, limit]
  );
  return rows;
}

async function findHomeFeed({
  lang = 'en',
  catid = null,
  author = '',
  dateFrom = '',
  dateTo = '',
  issueId = null,
  onlyNew = false,
  sort = 'date_desc',
  page = 1,
  limit = 10
}) {
  const offset = (page - 1) * limit;
  const conditions = [
    'a.state = 1 AND (a.publish_up IS NULL OR a.publish_up <= NOW()) AND (a.publish_down IS NULL OR a.publish_down > NOW())',
    'a.catid > 0',
    'a.featured = 1'
  ];
  const params = [lang];

  if (catid) {
    params.push(Number(catid));
    conditions.push(`(a.catid = $${params.length} OR c.parent_id = $${params.length})`);
  }
  if (author) {
    params.push(`%${author}%`);
    conditions.push(`COALESCE(NULLIF(a.created_by_alias, ''), u.name, '') ILIKE $${params.length}`);
  }
  if (dateFrom) {
    params.push(dateFrom);
    conditions.push(`a.created::date >= $${params.length}::date`);
  }
  if (dateTo) {
    params.push(dateTo);
    conditions.push(`a.created::date <= $${params.length}::date`);
  }
  if (issueId) {
    params.push(Number(issueId));
    conditions.push(`a.issue_id = $${params.length}`);
  }
  if (onlyNew) {
    conditions.push(`a.created >= NOW() - INTERVAL '48 hours'`);
  }

  const sortMap = {
    date_desc: 'a.created DESC',
    hits_desc: 'a.hits DESC, a.created DESC',
    comments_desc: 'a.hits DESC, a.created DESC',
    author_asc: `COALESCE(NULLIF(a.created_by_alias, ''), u.name, 'zzz') ASC, a.created DESC`
  };
  const orderBy = sortMap[sort] || sortMap.date_desc;
  const whereSql = `WHERE ${conditions.join(' AND ')}`;

  const countRes = await db.query(
    `SELECT COUNT(*)::INT AS total
     FROM ${db.t('articles')} a
     ${publicLanguageJoin(1)}
     LEFT JOIN ${db.t('categories')} c ON a.catid = c.id
     LEFT JOIN ${db.t('users')} u ON a.created_by = u.id
     ${whereSql}`,
    params
  );

  params.push(limit, offset);
  const itemsRes = await db.query(
    `SELECT a.id,
            tr.title,
            tr.slug,
            tr.slug AS alias,
            tr.introtext,
            a.created,
            a.created_by_alias,
            a.hits,
            tr.hits AS lang_hits,
            a.images,
            a.featured,
            a.issue_id,
            l_req.sef AS lang_sef,
            l_req.lang_code AS language,
            COALESCE(NULLIF(a.created_by_alias, ''), u.name, '') AS author_name,
            ct.title AS rubric,
            ct.slug AS rubric_alias,
            NULL::text AS issue_number,
            0::int AS comments_count
     FROM ${db.t('articles')} a
     ${publicLanguageJoin(1)}
     LEFT JOIN ${db.t('categories')} c ON a.catid = c.id
     LEFT JOIN ${db.t('category_translations')} ct ON ct.category_id = c.id AND ct.language_id = l_req.lang_id
     LEFT JOIN ${db.t('users')} u ON a.created_by = u.id
     ${whereSql}
     ORDER BY ${orderBy}
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    items: itemsRes.rows,
    total: countRes.rows[0]?.total || 0
  };
}

async function findUnassignedInPeriod(startIso, endIso, lang = 'en') {
  const { rows } = await db.query(
    `SELECT a.id,
            tr.title,
            tr.slug,
            tr.slug AS alias,
            tr.introtext,
            a.created,
            a.created_by_alias,
            a.hits,
            tr.hits AS lang_hits,
            a.images,
            a.featured,
            a.issue_id,
            l_req.sef AS lang_sef,
            l_req.lang_code AS language,
            COALESCE(NULLIF(a.created_by_alias, ''), u.name, '') AS author_name,
            ct.title AS rubric,
            ct.slug AS rubric_alias,
            NULL::text AS issue_number,
            0::int AS comments_count
     FROM ${db.t('articles')} a
     ${publicLanguageJoin(3)}
     LEFT JOIN ${db.t('categories')} c ON a.catid = c.id
     LEFT JOIN ${db.t('category_translations')} ct ON ct.category_id = c.id AND ct.language_id = l_req.lang_id
     LEFT JOIN ${db.t('users')} u ON a.created_by = u.id
     WHERE a.state = 1 AND (a.publish_up IS NULL OR a.publish_up <= NOW()) AND (a.publish_down IS NULL OR a.publish_down > NOW())
       AND a.catid > 0
       AND a.issue_id IS NULL
       AND a.created >= $1::timestamptz
       AND a.created <= $2::timestamptz
     ORDER BY a.created DESC`,
    [startIso, endIso, lang]
  );
  return rows;
}

async function findMostRead(limit = 5, lang = 'en') {
  const { rows } = await db.query(
    `SELECT a.id,
            tr.title,
            tr.slug,
            tr.slug AS alias,
            a.hits,
            tr.hits AS lang_hits
     FROM ${db.t('articles')} a
     ${publicLanguageJoin(1)}
     WHERE a.state = 1 AND (a.publish_up IS NULL OR a.publish_up <= NOW()) AND (a.publish_down IS NULL OR a.publish_down > NOW()) AND a.catid > 0
     ORDER BY tr.hits DESC, a.hits DESC
     LIMIT $2`,
    [lang, limit]
  );
  return rows;
}

async function findArchiveYears() {
  const { rows } = await db.query(
    `SELECT DISTINCT EXTRACT(YEAR FROM created)::INT AS year
     FROM ${db.t('articles')}
     WHERE state = 1 AND (publish_up IS NULL OR publish_up <= NOW()) AND (publish_down IS NULL OR publish_down > NOW()) AND catid > 0
     ORDER BY year ASC`
  );
  return rows;
}

async function findPaginated({ catid, year, q, lang = 'en', page = 1, limit = 15 }) {
  const offset = (page - 1) * limit;
  const conditions = ['a.state = 1 AND (a.publish_up IS NULL OR a.publish_up <= NOW()) AND (a.publish_down IS NULL OR a.publish_down > NOW())', 'a.catid > 0'];
  const params = [lang];

  if (catid) {
    params.push(Number(catid));
    conditions.push(`a.catid = $${params.length}`);
  }
  if (year) {
    params.push(Number(year));
    conditions.push(`EXTRACT(YEAR FROM a.created)::INT = $${params.length}`);
  }
  if (q) {
    params.push(q);
    conditions.push(
      `to_tsvector('simple', coalesce(tr.title, '') || ' ' || coalesce(tr.introtext, '') || ' ' || coalesce(tr."fulltext", '')) @@ plainto_tsquery('simple', $${params.length})`
    );
  }

  const joinSql = publicLanguageJoin(1);
  const whereSql = `WHERE ${conditions.join(' AND ')}`;
  const countRes = await db.query(`SELECT COUNT(*)::INT AS total FROM ${db.t('articles')} a ${joinSql} ${whereSql}`, params);

  params.push(limit, offset);
  const itemsRes = await db.query(
    `SELECT a.id,
            tr.title,
            tr.slug,
            tr.slug AS alias,
            tr.introtext,
            tr."fulltext",
            a.state,
              a.publish_up,
              a.publish_down,
              a.catid,
            a.created,
            a.hits,
            tr.hits AS lang_hits,
            a.images,
            a.featured,
            l_req.sef AS lang_sef,
            l_req.lang_code AS language,
            ct.title AS rubric,
            ct.slug AS rubric_alias
     FROM ${db.t('articles')} a
     ${joinSql}
     LEFT JOIN ${db.t('categories')} c ON a.catid = c.id
     LEFT JOIN ${db.t('category_translations')} ct ON ct.category_id = c.id AND ct.language_id = l_req.lang_id
     ${whereSql}
     ORDER BY a.created DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return { items: itemsRes.rows, total: countRes.rows[0].total };
}

async function findById(id, lang = null, { includeUnpublished = false } = {}) {
  if (!lang) {
    const { rows } = await db.query(
      `SELECT a.id,
              tr.title,
              tr.slug,
              tr.slug AS alias,
              tr.introtext,
              tr."fulltext",
              tr.meta_title,
              tr.meta_description,
              tr.meta_keywords,
              tr.meta_description AS metadesc,
              tr.og_image,
              tr.noindex,
              tr.status AS translation_status,
              tr.source_hash,
              tr.translated_by,
              a.state,
              a.publish_up,
              a.publish_down,
              a.catid,
              a.created,
              a.created_by,
              a.created_by_alias,
              a.modified,
              a.hits,
              tr.hits AS lang_hits,
              a.images,
              a.featured,
              a.original_language_id,
              l.sef AS lang_sef,
              l.lang_code AS language,
              ct.title AS rubric,
              ct.slug AS rubric_alias,
              a.issue_id,
              a.allow_comments
       FROM ${db.t('articles')} a
       JOIN ${db.t('languages')} l ON l.lang_id = a.original_language_id
       LEFT JOIN ${db.t('article_translations')} tr ON tr.article_id = a.id AND tr.language_id = a.original_language_id
       LEFT JOIN ${db.t('category_translations')} ct ON ct.category_id = a.catid AND ct.language_id = a.original_language_id
       WHERE a.id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  const statusFilter = includeUnpublished ? '' : `AND tr.status = 'published' AND a.state = 1 AND (a.publish_up IS NULL OR a.publish_up <= NOW()) AND (a.publish_down IS NULL OR a.publish_down > NOW())`;
  const { rows } = await db.query(
    `SELECT a.id,
            tr.title,
            tr.slug,
            tr.slug AS alias,
            tr.introtext,
            tr."fulltext",
            tr.meta_title,
            tr.meta_description,
            tr.meta_keywords,
            tr.meta_description AS metadesc,
            tr.og_image,
            tr.noindex,
            tr.status AS translation_status,
            tr.source_hash,
            tr.translated_by,
            a.state,
              a.publish_up,
              a.publish_down,
              a.catid,
            a.created,
            a.created_by,
            a.created_by_alias,
            a.modified,
            a.hits,
            tr.hits AS lang_hits,
            a.images,
            a.featured,
            a.original_language_id,
            l_req.sef AS lang_sef,
            l_req.lang_code AS language,
            l_orig.sef AS default_lang_sef,
            l_orig.lang_code AS default_language,
            ct.title AS rubric,
            ct.slug AS rubric_alias,
            a.issue_id,
            a.allow_comments
     FROM ${db.t('articles')} a
     JOIN ${db.t('languages')} l_req ON (
       LOWER(l_req.sef) = LOWER($2)
       OR LOWER(l_req.lang_code) = LOWER($2)
     )
     JOIN ${db.t('languages')} l_orig ON l_orig.lang_id = a.original_language_id
     JOIN ${db.t('article_translations')} tr ON tr.article_id = a.id
       AND tr.language_id = l_req.lang_id
       ${statusFilter}
     LEFT JOIN ${db.t('category_translations')} ct ON ct.category_id = a.catid AND ct.language_id = l_req.lang_id
     WHERE a.id = $1`,
    [id, lang]
  );
  return rows[0] || null;
}

async function findAllForAdmin(limit = 100) {
  const { rows } = await db.query(
    `SELECT a.id, a.catid, a.state, a.publish_up, a.publish_down, a.featured, a.created, a.modified, a.created_by_alias, a.issue_id,
            COALESCE(tr_orig.title, '') AS title,
            COALESCE(tr_orig.slug, '') AS slug,
            COALESCE(tr_orig.slug, '') AS alias,
            l_orig.sef AS lang_sef,
            l_orig.lang_code AS language,
            COALESCE(cat_tr.title, '') AS rubric,
            COALESCE((SELECT SUM(hits)::INT FROM ${db.t('article_translations')} WHERE article_id = a.id), 0) AS hits,
            COALESCE((
              SELECT json_agg(json_build_object(
                'id', tr.id,
                'lang_sef', l.sef,
                'language', l.lang_code,
                'title', tr.title,
                'slug', tr.slug,
                'status', tr.status,
                'hits', tr.hits
              ) ORDER BY l.ordering ASC, l.lang_id ASC)
              FROM ${db.t('article_translations')} tr
              JOIN ${db.t('languages')} l ON l.lang_id = tr.language_id
              WHERE tr.article_id = a.id
            ), '[]'::json) AS translations
     FROM ${db.t('articles')} a
     JOIN ${db.t('languages')} l_orig ON l_orig.lang_id = a.original_language_id
     LEFT JOIN ${db.t('article_translations')} tr_orig
       ON tr_orig.article_id = a.id AND tr_orig.language_id = a.original_language_id
     LEFT JOIN ${db.t('category_translations')} cat_tr
       ON cat_tr.category_id = a.catid AND cat_tr.language_id = a.original_language_id
     ORDER BY a.created DESC
     LIMIT $1`,
    [limit]
  );
  return rows;
}

async function findByIssue(issueId, lang = 'en') {
  const { rows } = await db.query(
    `SELECT a.id,
            tr.title,
            tr.slug,
            tr.slug AS alias,
            tr.introtext,
            a.created,
            a.created_by_alias,
            a.hits,
            tr.hits AS lang_hits,
            a.images,
            a.featured,
            a.issue_id,
            l_req.sef AS lang_sef,
            l_req.lang_code AS language,
            COALESCE(NULLIF(a.created_by_alias, ''), u.name, '') AS author_name,
            ct.title AS rubric,
            ct.slug AS rubric_alias,
            NULL::text AS issue_number,
            0::int AS comments_count
     FROM ${db.t('articles')} a
     ${publicLanguageJoin(2)}
     LEFT JOIN ${db.t('categories')} c ON a.catid = c.id
     LEFT JOIN ${db.t('category_translations')} ct ON ct.category_id = c.id AND ct.language_id = l_req.lang_id
     LEFT JOIN ${db.t('users')} u ON a.created_by = u.id
     WHERE a.state = 1 AND (a.publish_up IS NULL OR a.publish_up <= NOW()) AND (a.publish_down IS NULL OR a.publish_down > NOW()) AND a.catid > 0 AND a.issue_id = $1
     ORDER BY a.ordering ASC, a.created DESC`,
    [issueId, lang]
  );
  return rows;
}

async function findByAlias(slugOrAlias, lang = 'en') {
  const { rows } = await db.query(
    `SELECT a.id,
            tr.title,
            tr.slug,
            tr.slug AS alias,
            tr.introtext,
            tr."fulltext",
            tr.meta_title,
            tr.meta_description,
            tr.meta_keywords,
            tr.meta_description AS metadesc,
            tr.og_image,
            tr.noindex,
            a.state,
              a.publish_up,
              a.publish_down,
              a.catid,
            a.created,
            a.hits,
            tr.hits AS lang_hits,
            a.images,
            l_req.sef AS lang_sef,
            l_req.lang_code AS language,
            ct.title AS rubric,
            ct.slug AS rubric_alias
     FROM ${db.t('articles')} a
     ${publicLanguageJoin(2)}
     LEFT JOIN ${db.t('category_translations')} ct ON ct.category_id = a.catid AND ct.language_id = l_req.lang_id
     WHERE a.catid = 0
       AND (
         tr.slug = $1
         OR EXISTS (SELECT 1 FROM ${db.t('article_translations')} x WHERE x.article_id = a.id AND x.slug = $1)
       )
     LIMIT 1`,
    [slugOrAlias, lang]
  );
  return rows[0] || null;
}

async function findDistinctAuthors() {
  const { rows } = await db.query(
    `SELECT DISTINCT TRIM(COALESCE(NULLIF(TRIM(a.created_by_alias), ''), u.name)) AS author_name
     FROM ${db.t('articles')} a
     LEFT JOIN ${db.t('users')} u ON u.id = a.created_by
     WHERE a.state = 1
       AND a.catid > 0
       AND COALESCE(NULLIF(TRIM(a.created_by_alias), ''), TRIM(u.name), '') <> ''
     ORDER BY author_name ASC`
  );
  return rows.map((r) => r.author_name).filter(Boolean);
}

module.exports = {
  findDistinctAuthors,
  publicLanguageJoin,
  findLatest,
  findHomeFeed,
  findUnassignedInPeriod,
  findMostRead,
  findArchiveYears,
  findPaginated,
  findById,
  findAllForAdmin,
  findByIssue,
  findByAlias
};
