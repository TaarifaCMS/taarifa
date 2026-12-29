const db = require('../database/pool');

module.exports = async function redirectMiddleware(req, res, next) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return next();
  }
  if (req.path.startsWith('/admin') || req.path.startsWith('/api/')) {
    return next();
  }

  try {
    const rawPath = req.originalUrl.split('?')[0];
    const queryPart = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';

    const { rows } = await db.query(
      `SELECT target_path, status_code
       FROM ${db.t('redirects')}
       WHERE source_path = $1 AND is_active = TRUE
       LIMIT 1`,
      [rawPath]
    );

    if (rows[0]) {
      const code = [301, 302, 307, 308].includes(Number(rows[0].status_code)) ? Number(rows[0].status_code) : 301;
      return res.redirect(code, `${rows[0].target_path}${queryPart}`);
    }
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('[redirects] Lookup failed:', err.message);
    }
  }

  next();
};
