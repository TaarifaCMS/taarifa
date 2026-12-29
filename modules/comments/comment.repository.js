const db = require('../../core/database/pool');
const trRepo = require('../../core/i18n/translations.repository');

async function findApprovedByArticle(articleId) {
  const { rows } = await db.query(
    `SELECT id, article_id, language_id, user_id, author_name, body, state, created
     FROM ${db.t('comments')}
     WHERE article_id = $1 AND state = 1
     ORDER BY created ASC`,
    [articleId]
  );
  return rows;
}

async function findAllForAdmin(limit = 100) {
  const { rows } = await db.query(
    `SELECT c.*,
            ''::text AS article_title,
            ''::text AS article_alias
     FROM ${db.t('comments')} c
     ORDER BY c.state ASC, c.created DESC
     LIMIT $1`,
    [limit]
  );
  return rows;
}

async function create({ article_id, language = null, user_id = null, author_name, author_email = '', body, state = 0, ip_address = '' }) {
  const languageId = language ? await trRepo.resolveLanguageId(language) : null;
  const { rows } = await db.query(
    `INSERT INTO ${db.t('comments')} (article_id, language_id, user_id, author_name, author_email, body, state, ip_address, created)
     VALUES ($1, $2, $3, $4, $5, $6, $7::smallint, $8, NOW())
     RETURNING id, article_id, language_id, user_id, author_name, author_email, body, state, created`,
    [article_id, languageId, user_id, author_name, author_email, body, state, ip_address]
  );
  return rows[0];
}

async function updateState(id, state) {
  const { rows } = await db.query(
    `UPDATE ${db.t('comments')} SET state = $1::smallint WHERE id = $2 RETURNING *`,
    [state, id]
  );
  return rows[0] || null;
}

async function remove(id) {
  await db.query(`DELETE FROM ${db.t('comments')} WHERE id = $1`, [id]);
}

async function removeByArticleId(articleId) {
  await db.query(`DELETE FROM ${db.t('comments')} WHERE article_id = $1`, [Number(articleId)]);
}

async function findMostDiscussed(limit = 3, lang = 'en') {
  try {
    const { rows } = await db.query(
      `SELECT a.id,
              tr.title,
              tr.slug,
              tr.slug AS alias,
              COUNT(c.id)::INT AS comments_count
       FROM ${db.t('articles')} a
       JOIN ${db.t('languages')} l_req ON (
         LOWER(l_req.sef) = LOWER($1)
         OR LOWER(l_req.lang_code) = LOWER($1)
       )
       JOIN ${db.t('article_translations')} tr
         ON tr.article_id = a.id
        AND tr.language_id = l_req.lang_id
        AND tr.status = 'published'
       JOIN ${db.t('comments')} c ON c.article_id = a.id AND c.state = 1
       WHERE a.state = 1 AND a.catid > 0
       GROUP BY a.id, tr.title, tr.slug
       ORDER BY comments_count DESC, a.created DESC
       LIMIT $2`,
      [lang, limit]
    );
    return rows;
  } catch {
    return [];
  }
}

module.exports = {
  findApprovedByArticle,
  findAllForAdmin,
  create,
  updateState,
  remove,
  removeByArticleId,
  findMostDiscussed
};
