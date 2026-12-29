const db = require('../../core/database/pool');
const { parseUserAgent } = require('../../core/utils/userAgent');

async function recordPageView({ visitorHash, userId, path, pageTitle, articleId, userAgent }) {
  const { deviceType, osName, browserName } = parseUserAgent(userAgent);
  const isGuest = userId ? 0 : 1;
  const { rows } = await db.query(
    `INSERT INTO ${db.t('page_views')}
       (visitor_hash, user_id, is_guest, path, page_title, article_id, device_type, os_name, browser_name, duration_sec, created)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, NOW())
     RETURNING id`,
    [visitorHash, userId || null, isGuest, path.slice(0, 500), (pageTitle || '').slice(0, 300), articleId || null, deviceType, osName, browserName]
  );
  return rows[0]?.id || null;
}

async function updateDuration(viewId, durationSec, pageTitle = '') {
  const safeSec = Math.min(Math.max(Number(durationSec) || 0, 0), 7200);
  const cleanTitle = String(pageTitle || '').trim().slice(0, 300);
  await db.query(
    `UPDATE ${db.t('page_views')}
     SET duration_sec = LEAST(duration_sec + $1, 7200),
         page_title = COALESCE(NULLIF($3, ''), page_title)
     WHERE id = $2`,
    [safeSec, viewId, cleanTitle]
  );
}

async function recordEvent({ eventType, targetId = null, meta = '', visitorHash = '' }) {
  await db.query(
    `INSERT INTO ${db.t('analytics_events')} (event_type, target_id, meta, visitor_hash, created)
     VALUES ($1, $2, $3, $4, NOW())`,
    [eventType, targetId, String(meta || '').slice(0, 120), visitorHash]
  );
}

module.exports = {
  recordPageView,
  updateDuration,
  recordEvent
};
