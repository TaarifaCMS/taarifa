const brand = require('../server/brand');
const themesService = require('./themes.service');
const { resolveActiveTheme } = require('./themeResolver');

const SHELL_CACHE_TTL_MS = 30_000;
const shellDataCache = new Map();

function invalidateShellCache() {
  shellDataCache.clear();
}

async function composeShellLocals(req, res, context) {
  const lang = res.locals.currentLang || 'en';
  const cfg = res.locals.siteConfig || {};
  const activeThemeName = resolveActiveTheme(res.locals.activeTheme || cfg.active_theme);
  const themeConfig = themesService.getThemeConfig(activeThemeName);

  const modulesByPos = {};
  const isLogoEnabled = String(cfg.logo_enabled ?? '1') !== '0';
  const logoPosition = cfg.logo_position || 'header_top';
  if (isLogoEnabled && ['left', 'right', 'center_top', 'center_bottom'].includes(logoPosition)) {
    modulesByPos[logoPosition] = [{
      code: 'site_logo',
      title: cfg.sitename || brand.name,
      position: logoPosition,
      ordering: -100
    }];
  }

  let categories = [];
  if (context && context.categories) {
    try {
      categories = await context.categories.getTree('articles', { lang });
    } catch {
      categories = [];
    }
  }

  res.locals.brand = brand;
  res.locals.currentPath = req.path;
  res.locals.themeConfig = themeConfig;
  res.locals.categories = categories;
  res.locals.mostRead = [];
  res.locals.mostDiscussed = [];
  res.locals.years = [];
  res.locals.recentlyRead = Array.isArray(req.session?.recentlyRead) ? req.session.recentlyRead.slice(0, Number(cfg.widget_recently_read_limit) || 4) : [];
  res.locals.positionModules = modulesByPos;
  res.locals.banners = { top: [], left: [], right: [], before_article: [], after_article: [], footer: [] };
  res.locals.pollsByPosition = {};
  res.locals.menusByPosition = {};
  res.locals.adminUser = req.session?.adminUser || null;
  res.locals.user = req.session?.user || null;
  res.locals.isIssueModuleEnabled = false;
  res.locals.currentIssue = null;
  res.locals.issuesFeedData = null;

  if (context && context.registry) {
    const contributors = context.registry.getAll('shellData');
    for (const [name, contributor] of contributors.entries()) {
      try {
        if (typeof contributor === 'function') {
          await contributor({ req, res, lang, cfg, activeThemeName, themeConfig, modulesByPos, categories, context });
        }
      } catch (err) {
        console.warn(`[Shell] Contributor "${name}" failed:`, err.message);
      }
    }
  }

  for (const pos of Object.keys(modulesByPos)) {
    modulesByPos[pos].sort((a, b) => (Number(a.ordering) || 0) - (Number(b.ordering) || 0));
  }
}

function createShellMiddleware(context) {
  return async function shellMiddleware(req, res, next) {
    try {
      await composeShellLocals(req, res, context);
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = {
  composeShellLocals,
  createShellMiddleware,
  invalidateShellCache
};
