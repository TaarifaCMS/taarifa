const settingsService = require('../settings');
const { resolveActiveTheme, createThemeViewHelper } = require('../theme-engine/themeResolver');

module.exports = async function siteConfigMiddleware(req, res, next) {
  try {
    const config = await settingsService.getSettings();
    const activeTheme = resolveActiveTheme(config.active_theme);

    res.locals.siteConfig = settingsService.stripSecretSettings(config);
    res.locals.activeTheme = activeTheme;
    res.locals.themeView = createThemeViewHelper(activeTheme);

    res.locals.buildPageTitle = (pageName) => {
      const site = config.sitename || 'Taarifa';
      const sep = config.title_separator || ' — ';
      if (!pageName) return site;
      if (config.title_mode === 'prefix') return `${site}${sep}${pageName}`;
      if (config.title_mode === 'suffix') return `${pageName}${sep}${site}`;
      return pageName;
    };

    next();
  } catch (err) {
    next(err);
  }
};
