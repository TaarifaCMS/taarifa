function getSiteOrigin(req, res) {
  const cfg = res?.locals?.siteConfig || {};
  const host = typeof req?.get === 'function' ? req.get('host') : (req?.headers?.host || 'localhost');
  return String(cfg.site_url || `${req?.protocol || 'http'}://${host}`).replace(/\/+$/, '');
}

module.exports = { getSiteOrigin };
