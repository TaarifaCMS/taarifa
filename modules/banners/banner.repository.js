const db = require('../../core/database/pool');

async function findAll() {
  const { rows } = await db.query(
    `SELECT * FROM ${db.t('banners')} ORDER BY position ASC, ordering ASC, id DESC`
  );
  return rows;
}

async function findActiveGrouped() {
  const { rows } = await db.query(
    `SELECT * FROM ${db.t('banners')} WHERE state = 1 ORDER BY ordering ASC, id DESC`
  );
  const grouped = {
    top: [],
    left: [],
    right: [],
    center_top: [],
    center_bottom: [],
    before_article: [],
    after_article: [],
    footer: []
  };
  for (const b of rows) {
    const pos = String(b.position || '').trim();
    if (!pos) continue;
    if (!grouped[pos]) grouped[pos] = [];
    grouped[pos].push(b);
  }
  return grouped;
}

async function create(data) {
  const { rows } = await db.query(
    `INSERT INTO ${db.t('banners')} (name, position, banner_type, image_url, click_url, custom_html, max_width, max_height, state, ordering)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      data.name,
      data.position,
      data.banner_type || 'image',
      data.image_url || '',
      data.click_url || '#',
      data.custom_html || '',
      Number(data.max_width) || 0,
      Number(data.max_height) || 0,
      data.state ?? 1,
      Number(data.ordering) || 0
    ]
  );
  return rows[0];
}

async function updateState(id, state) {
  const { rows } = await db.query(
    `UPDATE ${db.t('banners')} SET state = $1::smallint WHERE id = $2 RETURNING *`,
    [state, id]
  );
  return rows[0] || null;
}

async function remove(id) {
  await db.query(`DELETE FROM ${db.t('banners')} WHERE id = $1`, [id]);
}

async function update(id, data) {
  const { rows } = await db.query(
    `UPDATE ${db.t('banners')}
     SET name = $1, position = $2, banner_type = $3, image_url = $4, click_url = $5,
         custom_html = $6, max_width = $7::int, max_height = $8::int, ordering = $9::int, state = $10::smallint
     WHERE id = $11
     RETURNING *`,
    [
      data.name,
      data.position,
      data.banner_type || 'image',
      data.image_url || '',
      data.click_url || '#',
      data.custom_html || '',
      Number(data.max_width) || 0,
      Number(data.max_height) || 0,
      Number(data.ordering) || 0,
      data.state !== undefined ? Number(data.state) : 1,
      id
    ]
  );
  return rows[0] || null;
}

module.exports = { findAll, findActiveGrouped, create, updateState, remove, update };
