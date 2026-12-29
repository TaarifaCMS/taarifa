const db = require('../../core/database/pool');
const trRepo = require('../../core/i18n/translations.repository');

async function findAll(lang = 'en') {
  const { rows } = await db.query(
    `SELECT m.id,
            m.code,
            COALESCE(tr_req.title, tr_def.title, m.code) AS title,
            m.position,
            m.ordering,
            m.items_limit,
            m.state,
            TRUE AS healthy,
            ''::text AS "errorMsg",
            TRUE AS healthy,
            ''::text AS "errorMsg"
     FROM ${db.t('position_modules')} m
     LEFT JOIN ${db.t('languages')} l_req ON (
       LOWER(l_req.sef) = LOWER($1)
       OR LOWER(l_req.lang_code) = LOWER($1)
     )
     LEFT JOIN ${db.t('languages')} l_def ON l_def.is_default = TRUE
     LEFT JOIN ${db.t('position_module_translations')} tr_req
       ON tr_req.module_id = m.id AND tr_req.language_id = l_req.lang_id
     LEFT JOIN ${db.t('position_module_translations')} tr_def
       ON tr_def.module_id = m.id AND tr_def.language_id = l_def.lang_id
     ORDER BY m.position ASC, m.ordering ASC, m.id ASC`,
    [lang]
  );
  return rows;
}

async function findActiveGrouped(lang = 'en') {
  const rows = await findAll(lang);
  const grouped = { header_nav: [], left: [], right: [], center_top: [], center_bottom: [] };
  const limits = { most_read: 5, recently_read: 4, most_discussed: 3 };

  for (const m of rows) {
    if (Number(m.state) !== 1) continue;
    const pos = String(m.position || '').trim();
    if (pos) {
      if (!grouped[pos]) grouped[pos] = [];
      grouped[pos].push(m);
    }
    if (m.items_limit >= 0) limits[m.code] = m.items_limit;
  }
  return { grouped, limits };
}

async function update(id, { title, position, ordering, items_limit, state, language = 'en' }) {
  const cleanPos = String(position || '').trim().toLowerCase();
  const { rows } = await db.query(
    `UPDATE ${db.t('position_modules')}
     SET position = $1, ordering = $2::int, items_limit = $3::int, state = $4::smallint
     WHERE id = $5
     RETURNING *`,
    [cleanPos, ordering, items_limit, state, id]
  );
  if (!rows[0]) return null;

  if (title !== undefined) {
    await trRepo.upsertTranslation('position_module', id, language, {
      title,
      status: 'published',
      translated_by: 'human'
    });
  }

  return { ...rows[0], title };
}

module.exports = { findAll, findActiveGrouped, update };
