const { buildAdminMenuForRole } = require('../module-loader/adminMenu');
const { createTranslator } = require('../i18n/translate');
const { escapeHtml } = require('../utils/html');

const STAFF_ROLES = ['admin', 'moderator', 'author'];

function getTranslator(res) {
  if (typeof res.locals?.t === 'function') return res.locals.t;
  return createTranslator(res.locals?.currentLang || 'en').t;
}

function attachAdminLocals(req, res, staff) {
  res.locals.adminUser = staff;
  res.locals.getAdminMenu = (activeTab) => buildAdminMenuForRole(staff.role, activeTab, {
    siteConfig: res.locals.siteConfig
  });

  if (staff.role === 'admin') {
    const configurator = req.app?.locals?.context?.services?.get('configurator');
    if (configurator && typeof configurator.listPresets === 'function') {
      res.locals.configPresets = configurator.listPresets(
        res.locals.currentLang || 'en',
        res.locals.siteConfig?.active_config_preset || 'blog-portal'
      );
    }
  }
}

function requireAdminWeb(req, res, next) {
  const staff = req.session?.adminUser;
  if (staff && STAFF_ROLES.includes(staff.role)) {
    attachAdminLocals(req, res, staff);
    return next();
  }
  res.redirect('/admin/login');
}

function requireRole(...roles) {
  return (req, res, next) => {
    const staff = req.session?.adminUser;
    if (staff && roles.includes(staff.role)) {
      attachAdminLocals(req, res, staff);
      return next();
    }
    const t = getTranslator(res);
    if (req.originalUrl.startsWith('/api/')) {
      if (!staff) {
        const msg = t('errors.staff_auth_required');
        return res.status(401).json({ code: 'staff_auth_required', message: msg, error: msg });
      }
      const msg = t('errors.forbidden');
      return res.status(403).json({ code: 'forbidden', message: msg, error: msg });
    }
    const heading = t('errors.forbidden_page_heading');
    const backText = t('errors.back_to_admin');
    return res
      .status(403)
      .send(`<h1>${escapeHtml(heading)}</h1><p><a href="/admin">${escapeHtml(backText)}</a></p>`);
  };
}

function requireAdminApi(req, res, next) {
  const staff = req.session?.adminUser;
  if (staff && STAFF_ROLES.includes(staff.role)) {
    return next();
  }
  const t = getTranslator(res);
  const msg = t('errors.staff_auth_required');
  res.status(401).json({ code: 'staff_auth_required', message: msg, error: msg });
}

function verifySameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }
  const origin = req.get('origin');
  if (!origin) {
    return next();
  }
  const host = req.get('host');
  try {
    const originHost = new URL(origin).host;
    if (originHost !== host) {
      return res.status(403).json({ error: 'CSRF check failed: Origin mismatch' });
    }
  } catch {
    return res.status(403).json({ error: 'CSRF check failed: Invalid Origin' });
  }
  next();
}

module.exports = {
  STAFF_ROLES,
  requireAdminWeb,
  requireAdminApi,
  requireRole,
  verifySameOrigin
};
