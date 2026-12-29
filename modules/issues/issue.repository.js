const db = require('../../core/database/pool');
const { resolveAlias } = require('../../core/utils/slugify');
const trRepo = require('../../core/i18n/translations.repository');

async function getArticleCountsByIssue() {
  try {
    const { rows } = await db.query(
      `SELECT issue_id, COUNT(*)::INT AS cnt
       FROM ${db.t('articles')}
       WHERE issue_id IS NOT NULL AND state = 1
       GROUP BY issue_id`
    );
    return new Map(rows.map((r) => [Number(r.issue_id), r.cnt]));
  } catch {
    return new Map();
  }
}

async function findAll(lang = 'en') {
  const [{ rows }, countsMap] = await Promise.all([
    db.query(
      `SELECT i.id,
              i.number,
              COALESCE(tr_req.title, tr_def.title, '') AS title,
              COALESCE(tr_req.slug, tr_def.slug, '') AS slug,
              i.period_type,
              i.published_date,
              i.is_current,
              i.state,
              i.created,
              0::INT AS articles_count
       FROM ${db.t('issues')} i
       LEFT JOIN ${db.t('languages')} l_req ON (
         LOWER(l_req.sef) = LOWER($1)
         OR LOWER(l_req.lang_code) = LOWER($1)
       )
       LEFT JOIN ${db.t('languages')} l_def ON l_def.is_default = TRUE
       LEFT JOIN ${db.t('issue_translations')} tr_req
         ON tr_req.issue_id = i.id AND tr_req.language_id = l_req.lang_id
       LEFT JOIN ${db.t('issue_translations')} tr_def
         ON tr_def.issue_id = i.id AND tr_def.language_id = l_def.lang_id
       ORDER BY i.is_current DESC, i.published_date DESC, i.id DESC`,
      [lang]
    ),
    getArticleCountsByIssue()
  ]);

  return rows.map((r) => ({
    ...r,
    articles_count: countsMap.get(Number(r.id)) || 0
  }));
}

async function findPublishedList(lang = 'en') {
  const { rows } = await db.query(
    `SELECT i.id,
            i.number,
            COALESCE(tr_req.title, tr_def.title, '') AS title,
            COALESCE(tr_req.slug, tr_def.slug, '') AS slug,
            i.published_date,
            i.period_type,
            i.is_current
     FROM ${db.t('issues')} i
     LEFT JOIN ${db.t('languages')} l_req ON (
       LOWER(l_req.sef) = LOWER($1)
       OR LOWER(l_req.lang_code) = LOWER($1)
     )
     LEFT JOIN ${db.t('languages')} l_def ON l_def.is_default = TRUE
     LEFT JOIN ${db.t('issue_translations')} tr_req
       ON tr_req.issue_id = i.id AND tr_req.language_id = l_req.lang_id
     LEFT JOIN ${db.t('issue_translations')} tr_def
       ON tr_def.issue_id = i.id AND tr_def.language_id = l_def.lang_id
     WHERE i.state = 1
     ORDER BY i.published_date DESC, i.id DESC`,
    [lang]
  );
  return rows;
}

async function findCurrent(lang = 'en') {
  const { rows } = await db.query(
    `SELECT i.*,
            COALESCE(tr_req.title, tr_def.title, '') AS title,
            COALESCE(tr_req.slug, tr_def.slug, '') AS slug
     FROM ${db.t('issues')} i
     LEFT JOIN ${db.t('languages')} l_req ON (
       LOWER(l_req.sef) = LOWER($1)
       OR LOWER(l_req.lang_code) = LOWER($1)
     )
     LEFT JOIN ${db.t('languages')} l_def ON l_def.is_default = TRUE
     LEFT JOIN ${db.t('issue_translations')} tr_req
       ON tr_req.issue_id = i.id AND tr_req.language_id = l_req.lang_id
     LEFT JOIN ${db.t('issue_translations')} tr_def
       ON tr_def.issue_id = i.id AND tr_def.language_id = l_def.lang_id
     WHERE i.is_current = TRUE AND i.state = 1
     LIMIT 1`,
    [lang]
  );
  if (rows[0]) return rows[0];

  const fallback = await db.query(
    `SELECT i.*,
            COALESCE(tr_req.title, tr_def.title, '') AS title,
            COALESCE(tr_req.slug, tr_def.slug, '') AS slug
     FROM ${db.t('issues')} i
     LEFT JOIN ${db.t('languages')} l_req ON (
       LOWER(l_req.sef) = LOWER($1)
       OR LOWER(l_req.lang_code) = LOWER($1)
     )
     LEFT JOIN ${db.t('languages')} l_def ON l_def.is_default = TRUE
     LEFT JOIN ${db.t('issue_translations')} tr_req
       ON tr_req.issue_id = i.id AND tr_req.language_id = l_req.lang_id
     LEFT JOIN ${db.t('issue_translations')} tr_def
       ON tr_def.issue_id = i.id AND tr_def.language_id = l_def.lang_id
     WHERE i.state = 1
     ORDER BY i.published_date DESC, i.id DESC
     LIMIT 1`,
    [lang]
  );
  return fallback.rows[0] || null;
}

async function findById(id, lang = 'en') {
  const { rows } = await db.query(
    `SELECT i.*,
            COALESCE(tr_req.title, tr_def.title, '') AS title,
            COALESCE(tr_req.slug, tr_def.slug, '') AS slug
     FROM ${db.t('issues')} i
     LEFT JOIN ${db.t('languages')} l_req ON (
       LOWER(l_req.sef) = LOWER($2)
       OR LOWER(l_req.lang_code) = LOWER($2)
     )
     LEFT JOIN ${db.t('languages')} l_def ON l_def.is_default = TRUE
     LEFT JOIN ${db.t('issue_translations')} tr_req
       ON tr_req.issue_id = i.id AND tr_req.language_id = l_req.lang_id
     LEFT JOIN ${db.t('issue_translations')} tr_def
       ON tr_def.issue_id = i.id AND tr_def.language_id = l_def.lang_id
     WHERE i.id = $1`,
    [id, lang]
  );
  return rows[0] || null;
}

async function create({ number, title = '', slug = '', published_date, period_type = 'weekly', is_current = true, language = 'en' }) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    if (is_current) {
      await client.query(`UPDATE ${db.t('issues')} SET is_current = FALSE`);
    }

    const { rows } = await client.query(
      `INSERT INTO ${db.t('issues')} (number, published_date, period_type, is_current, state)
       VALUES ($1, COALESCE($2::date, CURRENT_DATE), $3, $4, 1)
       RETURNING *`,
      [number, published_date || null, period_type || 'weekly', Boolean(is_current)]
    );
    const issue = rows[0];

    const langObj = await trRepo.resolveLanguage(language, client);
    const finalTitle = title || `№ ${number}`;
    const finalSlug = resolveAlias(slug, `issue-${number}`);

    await trRepo.upsertTranslation(
      'issue',
      issue.id,
      langObj.lang_id,
      {
        title: finalTitle,
        slug: finalSlug,
        status: 'published',
        translated_by: 'human'
      },
      { forceOverwrite: true },
      client
    );

    await client.query('COMMIT');
    return { ...issue, title: finalTitle, slug: finalSlug };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function update(id, { number, title = '', slug = '', published_date, period_type = 'weekly', language = 'en' }) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `UPDATE ${db.t('issues')}
       SET number = $1,
           published_date = COALESCE($2::date, published_date),
           period_type = COALESCE($3, period_type)
       WHERE id = $4
       RETURNING *`,
      [number, published_date || null, period_type || null, id]
    );
    const issue = rows[0];
    if (!issue) {
      await client.query('ROLLBACK');
      return null;
    }

    const langObj = await trRepo.resolveLanguage(language, client);
    const finalTitle = title || `№ ${number}`;
    const finalSlug = slug ? resolveAlias(slug, finalTitle) : undefined;

    const trRes = await trRepo.upsertTranslation(
      'issue',
      id,
      langObj.lang_id,
      {
        title: finalTitle,
        ...(finalSlug ? { slug: finalSlug } : {}),
        status: 'published',
        translated_by: 'human'
      },
      { forceOverwrite: true },
      client
    );

    await client.query('COMMIT');
    return { ...issue, title: trRes.translation.title, slug: trRes.translation.slug };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function updateState(id, state) {
  const { rows } = await db.query(
    `UPDATE ${db.t('issues')}
     SET state = $1::smallint,
         is_current = CASE WHEN $1::smallint = 0 THEN FALSE ELSE is_current END
     WHERE id = $2
     RETURNING *`,
    [state, id]
  );
  return rows[0] || null;
}

async function setCurrent(id) {
  await db.query(`UPDATE ${db.t('issues')} SET is_current = FALSE`);
  const { rows } = await db.query(
    `UPDATE ${db.t('issues')} SET is_current = TRUE, state = 1 WHERE id = $1 RETURNING *`,
    [id]
  );
  return rows[0] || null;
}

async function remove(id) {
  await db.query(`DELETE FROM ${db.t('issues')} WHERE id = $1`, [id]);
}

module.exports = {
  findAll,
  findPublishedList,
  findCurrent,
  findById,
  create,
  update,
  updateState,
  setCurrent,
  remove
};
