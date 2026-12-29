const db = require('../../core/database/pool');
const trRepo = require('../../core/i18n/translations.repository');

async function findAllMenuTypes() {
  const { rows } = await db.query(
    `SELECT mt.id, mt.menutype, mt.title, mt.description, mt.position, mt.ordering, mt.show_home, mt.show_articles, mt.show_subcategories,
            COUNT(m.id)::int AS items_count
     FROM ${db.t('menu_types')} mt
     LEFT JOIN ${db.t('menu')} m ON m.menutype = mt.menutype
     GROUP BY mt.id
     ORDER BY mt.ordering ASC, mt.id ASC`
  );
  return rows;
}

async function findMenuTypeById(id) {
  const { rows } = await db.query(
    `SELECT id, menutype, title, description, position, ordering, show_home, show_articles, show_subcategories FROM ${db.t('menu_types')} WHERE id = $1`,
    [id]
  );
  return rows[0] || null;
}

async function findMenuTypeByCode(menutype) {
  const { rows } = await db.query(
    `SELECT id, menutype, title, description, position, ordering, show_home, show_articles, show_subcategories FROM ${db.t('menu_types')} WHERE menutype = $1`,
    [menutype]
  );
  return rows[0] || null;
}

async function createMenuType({ menutype, title, description = '', position = 'none', ordering = 0, show_home = 0, show_articles = 1, show_subcategories = 1 }) {
  const { rows } = await db.query(
    `INSERT INTO ${db.t('menu_types')} (menutype, title, description, position, ordering, show_home, show_articles, show_subcategories)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, menutype, title, description, position, ordering, show_home, show_articles, show_subcategories`,
    [menutype, title, description, position, Number(ordering) || 0, Number(show_home) ? 1 : 0, Number(show_articles) ? 1 : 0, Number(show_subcategories) ? 1 : 0]
  );
  return rows[0];
}

async function updateMenuType(id, { menutype, title, description, position, ordering, show_home, show_articles, show_subcategories }) {
  const existing = await findMenuTypeById(id);
  if (!existing) return null;

  const nextCode = menutype !== undefined ? menutype : existing.menutype;
  const nextTitle = title !== undefined ? title : existing.title;
  const nextDesc = description !== undefined ? description : existing.description;
  const nextPos = position !== undefined ? position : existing.position;
  const nextOrder = ordering !== undefined ? Number(ordering) : existing.ordering;
  const nextShowHome = show_home !== undefined ? (Number(show_home) ? 1 : 0) : existing.show_home;
  const nextShowArticles = show_articles !== undefined ? (Number(show_articles) ? 1 : 0) : (existing.show_articles ?? 1);
  const nextShowSubcats = show_subcategories !== undefined ? (Number(show_subcategories) ? 1 : 0) : (existing.show_subcategories ?? 1);

  const { rows } = await db.query(
    `UPDATE ${db.t('menu_types')}
     SET menutype = $1, title = $2, description = $3, position = $4, ordering = $5, show_home = $6, show_articles = $7, show_subcategories = $8
     WHERE id = $9
     RETURNING id, menutype, title, description, position, ordering, show_home, show_articles, show_subcategories`,
    [nextCode, nextTitle, nextDesc, nextPos, nextOrder, nextShowHome, nextShowArticles, nextShowSubcats, id]
  );
  return rows[0] || null;
}

async function deleteMenuType(id) {
  const { rowCount } = await db.query(`DELETE FROM ${db.t('menu_types')} WHERE id = $1`, [id]);
  return rowCount > 0;
}

async function findMenuItems({ menutype = null, onlyPublished = false, lang = 'en' } = {}) {
  const conditions = [];
  const params = [lang];

  if (menutype) {
    params.push(menutype);
    conditions.push(`m.menutype = $${params.length}`);
  }
  if (onlyPublished) {
    conditions.push(`m.published = 1`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await db.query(
    `SELECT m.id,
            m.menutype,
            COALESCE(tr_req.title, tr_def.title, '') AS title,
            COALESCE(tr_req.slug, tr_def.slug, '') AS slug,
            COALESCE(tr_req.slug, tr_def.slug, '') AS alias,
            COALESCE(tr_req.link, tr_def.link, '') AS link,
            m.type,
            m.target_id,
            m.parent_id,
            m.level,
            m.ordering,
            m.published,
            m.browser_nav,
            m.icon,
            COALESCE(l_req.sef, l_def.sef) AS lang_sef,
            COALESCE(l_req.lang_code, l_def.lang_code) AS language,
            COALESCE(
              (SELECT json_agg(json_build_object(
                'language_id', tr.language_id,
                'lang_sef', l.sef,
                'language', l.lang_code,
                'title', tr.title,
                'slug', tr.slug,
                'link', tr.link,
                'status', tr.status
              ) ORDER BY l.ordering ASC, l.lang_id ASC)
              FROM ${db.t('menu_translations')} tr
              JOIN ${db.t('languages')} l ON l.lang_id = tr.language_id
              WHERE tr.menu_id = m.id),
              '[]'::json
            ) AS translations
     FROM ${db.t('menu')} m
     LEFT JOIN ${db.t('languages')} l_req ON (
       LOWER(l_req.sef) = LOWER($1)
       OR LOWER(l_req.lang_code) = LOWER($1)
     )
     LEFT JOIN ${db.t('languages')} l_def ON l_def.is_default = TRUE
     LEFT JOIN ${db.t('menu_translations')} tr_req
       ON tr_req.menu_id = m.id AND tr_req.language_id = l_req.lang_id
     LEFT JOIN ${db.t('menu_translations')} tr_def
       ON tr_def.menu_id = m.id AND tr_def.language_id = l_def.lang_id
     ${where}
     ORDER BY m.ordering ASC, m.id ASC`,
    params
  );
  return rows;
}

async function findMenuItemById(id, lang = null) {
  const { rows } = await db.query(
    `SELECT m.id,
            m.menutype,
            COALESCE(tr_req.title, tr_def.title, '') AS title,
            COALESCE(tr_req.slug, tr_def.slug, '') AS slug,
            COALESCE(tr_req.slug, tr_def.slug, '') AS alias,
            COALESCE(tr_req.link, tr_def.link, '') AS link,
            m.type,
            m.target_id,
            m.parent_id,
            m.level,
            m.ordering,
            m.published,
            m.browser_nav,
            m.icon,
            COALESCE(l_req.sef, l_def.sef) AS lang_sef,
            COALESCE(l_req.lang_code, l_def.lang_code) AS language
     FROM ${db.t('menu')} m
     LEFT JOIN ${db.t('languages')} l_def ON l_def.is_default = TRUE
     LEFT JOIN ${db.t('menu_translations')} tr_def
       ON tr_def.menu_id = m.id AND tr_def.language_id = l_def.lang_id
     LEFT JOIN ${db.t('languages')} l_req ON (
       $2::text IS NOT NULL AND (
         LOWER(l_req.sef) = LOWER($2)
         OR LOWER(l_req.lang_code) = LOWER($2)
       )
     )
     LEFT JOIN ${db.t('menu_translations')} tr_req
       ON tr_req.menu_id = m.id AND tr_req.language_id = l_req.lang_id
     WHERE m.id = $1`,
    [id, lang]
  );
  if (!rows[0]) return null;

  const translations = await trRepo.getTranslations('menu', id);
  return { ...rows[0], translations };
}

async function createMenuItem(data) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const langObj = await trRepo.resolveLanguage(data.language || 'en', client);

    const { rows } = await client.query(
      `INSERT INTO ${db.t('menu')}
        (menutype, type, target_id, parent_id, level, ordering, published, browser_nav, icon)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, menutype, type, target_id, parent_id, level, ordering, published, browser_nav, icon`,
      [
        data.menutype,
        data.type || 'url',
        data.target_id || null,
        Number(data.parent_id) || 0,
        Number(data.level) || 1,
        Number(data.ordering) || 0,
        data.published !== undefined ? Number(data.published) : 1,
        Number(data.browser_nav) || 0,
        data.icon || ''
      ]
    );
    const item = rows[0];

    const trRes = await trRepo.upsertTranslation(
      'menu',
      item.id,
      langObj.lang_id,
      {
        title: data.title || '',
        slug: data.slug || data.alias || '',
        link: data.link || '',
        status: 'published',
        translated_by: 'human'
      },
      { forceOverwrite: true },
      client
    );

    await client.query('COMMIT');
    const tr = trRes.translation;
    return {
      ...item,
      title: tr.title,
      slug: tr.slug,
      alias: tr.slug,
      link: tr.link,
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

async function updateMenuItem(id, patch) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const existing = await findMenuItemById(id, patch.language || null);
    if (!existing) {
      await client.query('ROLLBACK');
      return null;
    }

    const merged = { ...existing, ...patch };
    const langObj = await trRepo.resolveLanguage(patch.language || existing.lang_sef || 'en', client);

    const { rows } = await client.query(
      `UPDATE ${db.t('menu')}
       SET menutype = $1, type = $2, target_id = $3, parent_id = $4, level = $5,
           ordering = $6, published = $7, browser_nav = $8, icon = $9, updated_at = NOW()
       WHERE id = $10
       RETURNING id, menutype, type, target_id, parent_id, level, ordering, published, browser_nav, icon`,
      [
        merged.menutype,
        merged.type || 'url',
        merged.target_id || null,
        Number(merged.parent_id) || 0,
        Number(merged.level) || 1,
        Number(merged.ordering) || 0,
        merged.published !== undefined ? Number(merged.published) : 1,
        Number(merged.browser_nav) || 0,
        merged.icon || '',
        id
      ]
    );
    const item = rows[0];

    const trRes = await trRepo.upsertTranslation(
      'menu',
      id,
      langObj.lang_id,
      {
        title: merged.title || '',
        slug: merged.slug !== undefined ? merged.slug : (merged.alias || ''),
        link: merged.link || '',
        status: patch.translation_status || 'published',
        translated_by: 'human'
      },
      { forceOverwrite: true },
      client
    );

    await client.query('COMMIT');
    const tr = trRes.translation;
    return {
      ...item,
      title: tr.title,
      slug: tr.slug,
      alias: tr.slug,
      link: tr.link,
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

async function deleteMenuItem(id) {
  const item = await findMenuItemById(id);
  if (!item) return false;

  await db.query(
    `UPDATE ${db.t('menu')} SET parent_id = $1 WHERE parent_id = $2`,
    [item.parent_id || 0, id]
  );

  const { rowCount } = await db.query(`DELETE FROM ${db.t('menu')} WHERE id = $1`, [id]);
  return rowCount > 0;
}

module.exports = {
  findAllMenuTypes,
  findMenuTypeById,
  findMenuTypeByCode,
  createMenuType,
  updateMenuType,
  deleteMenuType,
  findMenuItems,
  findMenuItemById,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem
};
