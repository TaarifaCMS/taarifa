const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '../..');
const THEMES_DIR = path.join(ROOT_DIR, 'themes');
const MODULES_DIR = path.join(ROOT_DIR, 'modules');

function resolveActiveTheme(requestedTheme) {
  const clean = String(requestedTheme || 'default').trim();
  if (!clean || clean === 'default' || !/^[a-zA-Z0-9_-]+$/.test(clean)) {
    return 'default';
  }
  const themeDir = path.join(THEMES_DIR, clean);
  return fs.existsSync(themeDir) ? clean : 'default';
}

function resolveThemeView(activeTheme, relPath) {
  const theme = resolveActiveTheme(activeTheme);
  const cleanRel = relPath.endsWith('.ejs') ? relPath : `${relPath}.ejs`;
  if (theme !== 'default') {
    const customPath = path.join(THEMES_DIR, theme, cleanRel);
    if (fs.existsSync(customPath)) return customPath;
  }
  return path.join(THEMES_DIR, 'default', cleanRel);
}

function resolveModuleView(activeTheme, moduleName, relViewPath) {
  const theme = resolveActiveTheme(activeTheme);
  const cleanRel = relViewPath.endsWith('.ejs') ? relViewPath : `${relViewPath}.ejs`;

  if (theme !== 'default') {
    const customOverride = path.join(THEMES_DIR, theme, 'modules', moduleName, cleanRel);
    if (fs.existsSync(customOverride)) return customOverride;
  }

  const defaultOverride = path.join(THEMES_DIR, 'default', 'modules', moduleName, cleanRel);
  if (fs.existsSync(defaultOverride)) return defaultOverride;

  return path.join(MODULES_DIR, moduleName, 'views', cleanRel);
}

function createThemeViewHelper(activeTheme) {
  return function themeView(relPath) {
    return resolveThemeView(activeTheme, relPath);
  };
}

module.exports = {
  THEMES_DIR,
  MODULES_DIR,
  resolveActiveTheme,
  resolveThemeView,
  resolveModuleView,
  createThemeViewHelper
};
