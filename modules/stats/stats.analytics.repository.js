const db = require('../../core/database/pool');

function getPeriodFilter(period, col = 'created') {
  switch (period) {
    case 'day':
      return `${col} >= NOW() - INTERVAL '1 day'`;
    case 'week':
      return `${col} >= NOW() - INTERVAL '7 days'`;
    case 'month':
      return `${col} >= NOW() - INTERVAL '30 days'`;
    case 'year':
      return `${col} >= NOW() - INTERVAL '365 days'`;
    case 'all':
    default:
      return '1=1';
  }
}

async function safeQuery(sql, params = [], fallback = []) {
  try {
    const { rows } = await db.query(sql, params);
    return rows;
  } catch {
    return fallback;
  }
}

async function getOverview(period = 'month') {
  const pvCond = getPeriodFilter(period, 'created');
  const usrCond = getPeriodFilter(period, '"registerDate"');
  const artCond = getPeriodFilter(period, 'created');

  const { rows: [pvStats] } = await db.query(`
    SELECT
      COUNT(*)::int AS total_views,
      COUNT(DISTINCT visitor_hash)::int AS unique_visitors,
      COUNT(DISTINCT CASE WHEN is_guest = 1 THEN visitor_hash END)::int AS guest_visitors,
      COUNT(DISTINCT CASE WHEN is_guest = 0 THEN visitor_hash END)::int AS auth_visitors,
      COALESCE(ROUND(AVG(NULLIF(duration_sec, 0))), 0)::int AS avg_duration_sec
    FROM ${db.t('page_views')}
    WHERE ${pvCond}
  `);

  const { rows: regRows } = await db.query(`
    SELECT
      CASE
        WHEN auth_provider = 'google' THEN 'Google'
        WHEN auth_provider = 'facebook' THEN 'Facebook'
        WHEN auth_provider = 'telegram' THEN 'Telegram'
        WHEN phone IS NOT NULL AND phone <> '' AND (email IS NULL OR email = '') THEN 'phone'
        ELSE 'E-mail'
      END AS method,
      COUNT(*)::int AS cnt
    FROM ${db.t('users')}
    WHERE ${usrCond}
    GROUP BY method
    ORDER BY cnt DESC
  `);
  const newUsersTotal = regRows.reduce((acc, r) => acc + r.cnt, 0);

  const [artRows, commRows, { rows: [shareStats] }] = await Promise.all([
    safeQuery(`SELECT COUNT(*)::int AS cnt FROM ${db.t('articles')} WHERE state = 1 AND catid > 0 AND ${artCond}`, [], [{ cnt: 0 }]),
    safeQuery(`SELECT COUNT(*)::int AS cnt FROM ${db.t('comments')} WHERE ${pvCond}`, [], [{ cnt: 0 }]),
    db.query(`SELECT COUNT(*)::int AS cnt FROM ${db.t('analytics_events')} WHERE event_type = 'share' AND ${pvCond}`)
  ]);

  const bucketExpr = period === 'day'
    ? `TO_CHAR(date_trunc('hour', created), 'HH24:00')`
    : (period === 'year' || period === 'all')
      ? `TO_CHAR(date_trunc('month', created), 'YYYY-MM')`
      : `TO_CHAR(date_trunc('day', created), 'DD.MM')`;

  const sortExpr = period === 'day'
    ? `date_trunc('hour', created)`
    : (period === 'year' || period === 'all')
      ? `date_trunc('month', created)`
      : `date_trunc('day', created)`;

  const { rows: timeline } = await db.query(`
    SELECT
      ${bucketExpr} AS label,
      COUNT(*)::int AS views,
      COUNT(DISTINCT visitor_hash)::int AS visitors,
      COUNT(DISTINCT CASE WHEN is_guest = 1 THEN visitor_hash END)::int AS guests
    FROM ${db.t('page_views')}
    WHERE ${pvCond}
    GROUP BY label, ${sortExpr}
    ORDER BY ${sortExpr} ASC
  `);

  const [devicesRes, osRes, browsersRes] = await Promise.all([
    db.query(`SELECT device_type AS label, COUNT(*)::int AS cnt FROM ${db.t('page_views')} WHERE ${pvCond} GROUP BY device_type ORDER BY cnt DESC`),
    db.query(`SELECT os_name AS label, COUNT(*)::int AS cnt FROM ${db.t('page_views')} WHERE ${pvCond} GROUP BY os_name ORDER BY cnt DESC`),
    db.query(`SELECT browser_name AS label, COUNT(*)::int AS cnt FROM ${db.t('page_views')} WHERE ${pvCond} GROUP BY browser_name ORDER BY cnt DESC`)
  ]);

  const { rows: topPages } = await db.query(`
    SELECT
      pv.path,
      COALESCE(MAX(NULLIF(NULLIF(pv.page_title, pv.path), '')), pv.path) AS title,
      COUNT(*)::int AS views,
      COUNT(DISTINCT pv.visitor_hash)::int AS unique_visitors,
      COALESCE(ROUND(AVG(NULLIF(pv.duration_sec, 0))), 0)::int AS avg_sec
    FROM ${db.t('page_views')} pv
    WHERE ${getPeriodFilter(period, 'pv.created')}
    GROUP BY pv.path
    ORDER BY views DESC
    LIMIT 15
  `);

  const bannerClicks = await safeQuery(`
    SELECT
      b.id,
      b.name,
      b.position,
      COUNT(e.id)::int AS clicks
    FROM ${db.t('banners')} b
    LEFT JOIN ${db.t('analytics_events')} e
      ON e.target_id = b.id AND e.event_type = 'banner_click' AND ${getPeriodFilter(period, 'e.created')}
    GROUP BY b.id, b.name, b.position
    ORDER BY clicks DESC, b.id ASC
  `, [], []);

  const [shareNetworksRes, topSharedArticles] = await Promise.all([
    db.query(`
      SELECT COALESCE(NULLIF(meta, ''), 'link') AS network, COUNT(*)::int AS cnt
      FROM ${db.t('analytics_events')}
      WHERE event_type = 'share' AND ${pvCond}
      GROUP BY network
      ORDER BY cnt DESC
    `),
    safeQuery(`
      SELECT a.id,
             COALESCE(tr_orig.title, '') AS title,
             COALESCE(tr_orig.slug, '') AS alias,
             COUNT(e.id)::int AS shares
      FROM ${db.t('analytics_events')} e
      JOIN ${db.t('articles')} a ON a.id = e.target_id
      LEFT JOIN ${db.t('article_translations')} tr_orig
        ON tr_orig.article_id = a.id AND tr_orig.language_id = a.original_language_id
      WHERE e.event_type = 'share' AND ${getPeriodFilter(period, 'e.created')}
      GROUP BY a.id, tr_orig.title, tr_orig.slug
      ORDER BY shares DESC
      LIMIT 10
    `, [], [])
  ]);

  return {
    period,
    summary: {
      total_views: pvStats.total_views,
      unique_visitors: pvStats.unique_visitors,
      guest_visitors: pvStats.guest_visitors,
      auth_visitors: pvStats.auth_visitors,
      avg_duration_sec: pvStats.avg_duration_sec,
      new_users: newUsersTotal,
      published_articles: artRows[0]?.cnt || 0,
      comments_count: commRows[0]?.cnt || 0,
      shares_count: shareStats.cnt
    },
    registrations: regRows,
    timeline,
    devices: devicesRes.rows,
    os: osRes.rows,
    browsers: browsersRes.rows,
    topPages,
    bannerClicks,
    shareNetworks: shareNetworksRes.rows,
    topSharedArticles
  };
}

module.exports = { getOverview };
