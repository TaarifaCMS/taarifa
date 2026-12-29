const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const settingsService = require('../settings');
const { createTranslator } = require('../i18n/translate');
const { resolveActiveTheme } = require('./themeResolver');
const { BadRequestError, ForbiddenError, NotFoundError, ConflictError } = require('../server/AppError');

const THEMES_ROOT = path.resolve(process.cwd(), 'themes');
const ALLOWED_EXT = new Set(['.ejs', '.css', '.json']);

const DEFAULT_ROW_TITLE_KEYS = {
  top: 'admin.themes_row_top',
  header_nav: 'admin.themes_row_header_nav',
  main_body: 'admin.themes_row_main_body',
  bottom: 'admin.themes_row_bottom',
  footer: 'admin.themes_row_footer'
};

const DEFAULT_LAYOUT_ROWS = [
  {
    id: 'top',
    title: 'Header (Top)',
    zone: 'header',
    columns: [
      { slot: 'logo_top', percent: 40, color: '#4f46e5', isCore: false },
      { slot: 'auth_top', percent: 60, color: '#0284c7', isCore: false }
    ]
  },
  {
    id: 'header_nav',
    title: 'Navigation (Header Nav)',
    zone: 'header',
    columns: [
      { slot: 'header_nav', percent: 100, color: '#0d9488', isCore: false }
    ]
  },
  {
    id: 'main_body',
    title: 'Main Grid (Main Body)',
    zone: 'main',
    columns: [
      { slot: 'left', percent: 18, color: '#059669', isCore: false },
      { slot: 'component', percent: 60, color: '#1e293b', isCore: true },
      { slot: 'right', percent: 22, color: '#d97706', isCore: false }
    ]
  },
  {
    id: 'bottom',
    title: 'Bottom Section (Bottom)',
    zone: 'after_main',
    columns: [
      { slot: 'bottom', percent: 100, color: '#7c3aed', isCore: false }
    ]
  },
  {
    id: 'footer',
    title: 'Footer',
    zone: 'footer',
    columns: [
      { slot: 'footer_left', percent: 34, color: '#334155', isCore: false },
      { slot: 'footer_center', percent: 33, color: '#475569', isCore: false },
      { slot: 'footer_right', percent: 33, color: '#1e293b', isCore: false }
    ]
  }
];

const DEFAULT_THEME_CONFIG = {
  containerMaxWidth: 1320,
  leftSidebarWidth: 210,
  rightSidebarWidth: 320,
  columnGap: 24,
  layoutOrder: 'left-main-right',
  primaryColor: '#0B132B',
  accentColor: '#10B981',
  bgColor: '#F8FAFC',
  fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif",
  baseFontSize: 15,
  layoutRows: DEFAULT_LAYOUT_ROWS
};

const themeConfigCache = new Map();

function assertSafeThemeName(name) {
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
    throw new BadRequestError({ code: 'theme_invalid_name' });
  }
}

function validateThemeManifest(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new BadRequestError({ code: "theme_invalid_manifest" });
  }
  if (raw.layoutRows !== undefined && !Array.isArray(raw.layoutRows)) {
    throw new BadRequestError({ code: "theme_invalid_layout_rows" });
  }
  return true;
}

function cloneDefaultRows() {
  return JSON.parse(JSON.stringify(DEFAULT_LAYOUT_ROWS));
}

function getThemeConfig(theme = 'default') {
  const safeTheme = resolveActiveTheme(theme);
  if (themeConfigCache.has(safeTheme)) {
    return themeConfigCache.get(safeTheme);
  }
  let config = { ...DEFAULT_THEME_CONFIG, layoutRows: cloneDefaultRows() };
  try {
    const cfgPath = path.join(THEMES_ROOT, safeTheme, 'theme.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      config = {
        ...config,
        ...parsed,
        layoutRows: Array.isArray(parsed.layoutRows) && parsed.layoutRows.length > 0
          ? parsed.layoutRows
          : cloneDefaultRows()
      };
    }
  } catch {}
  themeConfigCache.set(safeTheme, config);
  return config;
}

function getThemeLayoutSlots(theme = 'default', lang = 'en') {
  const cfg = getThemeConfig(theme);
  const { t } = createTranslator(lang);
  const seen = new Set();
  const slots = [];

  for (const row of cfg.layoutRows || []) {
    const titleKey = DEFAULT_ROW_TITLE_KEYS[row.id];
    const rowTitle = (titleKey && !row.title) ? t(titleKey) : (row.title || (titleKey ? t(titleKey) : row.id));

    for (const col of row.columns || []) {
      const slotName = String(col.slot || '').trim();
      if (!slotName || seen.has(slotName)) continue;
      if (slotName === 'component') {
        seen.add('center_top');
        seen.add('center_bottom');
        slots.push(
          { value: 'center_top', label: `center_top (${rowTitle} — ↑)`, rowId: row.id, zone: row.zone },
          { value: 'center_bottom', label: `center_bottom (${rowTitle} — ↓)`, rowId: row.id, zone: row.zone }
        );
        continue;
      }
      seen.add(slotName);
      slots.push({
        value: slotName,
        label: `${slotName} (${rowTitle})`,
        rowId: row.id,
        zone: row.zone
      });
    }
  }

  return slots;
}

function resolveSafeFilePath(theme, relativeFile) {
  assertSafeThemeName(theme);
  const themeDir = path.join(THEMES_ROOT, theme);
  const targetPath = path.resolve(themeDir, relativeFile);

  if (!targetPath.startsWith(themeDir + path.sep)) {
    throw new ForbiddenError({ code: 'theme_path_forbidden' });
  }
  const ext = path.extname(targetPath).toLowerCase();
  if (!ALLOWED_EXT.has(ext)) {
    throw new BadRequestError({ code: 'theme_file_ext_forbidden' });
  }
  return targetPath;
}

function scanThemeFiles(dir, baseDir) {
  let results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(scanThemeFiles(full, baseDir));
    } else if (ALLOWED_EXT.has(path.extname(entry.name).toLowerCase())) {
      results.push(path.relative(baseDir, full).replace(/\\/g, '/'));
    }
  }
  return results;
}

async function listThemes() {
  const cfg = await settingsService.getSettings();
  const activeTheme = resolveActiveTheme(cfg.active_theme);
  if (!fs.existsSync(THEMES_ROOT)) return [];
  const entries = fs.readdirSync(THEMES_ROOT, { withFileTypes: true });

  return entries
    .filter((e) => e.isDirectory() && /^[a-zA-Z0-9_-]+$/.test(e.name))
    .map((e) => {
      const themeDir = path.join(THEMES_ROOT, e.name);
      const meta = getThemeConfig(e.name);
      return {
        name: e.name,
        title: meta.title || e.name,
        version: meta.version || "1.0.0",
        description: meta.description || "",
        author: meta.author || "",
        isActive: e.name === activeTheme,
        files: scanThemeFiles(themeDir, themeDir)
      };
    });
}

async function getThemeFile(theme, filePath) {
  const fullPath = resolveSafeFilePath(theme, filePath);
  if (!fs.existsSync(fullPath)) {
    throw new NotFoundError({ code: 'theme_file_not_found' });
  }
  const content = fs.readFileSync(fullPath, 'utf8');
  return { theme, filePath, content };
}

async function saveThemeFile(theme, filePath, content) {
  const fullPath = resolveSafeFilePath(theme, filePath);
  if (!fs.existsSync(fullPath)) {
    throw new NotFoundError({ code: 'theme_file_not_found' });
  }
  fs.writeFileSync(fullPath, content, 'utf8');
  if (filePath === 'theme.json') {
    themeConfigCache.delete(theme);
  }
  return { theme, filePath, content };
}

async function activateTheme(theme) {
  assertSafeThemeName(theme);
  const themeDir = path.join(THEMES_ROOT, theme);
  if (!fs.existsSync(themeDir)) {
    throw new NotFoundError({ code: 'theme_not_found' });
  }
  await settingsService.updateSettings({ active_theme: theme });
}

async function cloneTheme(sourceTheme, targetTheme) {
  assertSafeThemeName(sourceTheme);
  assertSafeThemeName(targetTheme);

  const srcDir = path.join(THEMES_ROOT, sourceTheme);
  const dstDir = path.join(THEMES_ROOT, targetTheme);

  if (!fs.existsSync(srcDir)) {
    throw new NotFoundError({ code: 'theme_source_not_found' });
  }
  if (fs.existsSync(dstDir)) {
    throw new ConflictError({ code: 'theme_already_exists' });
  }

  fs.cpSync(srcDir, dstDir, { recursive: true });
}

async function exportThemeZip(theme) {
  assertSafeThemeName(theme);
  const themeDir = path.join(THEMES_ROOT, theme);
  if (!fs.existsSync(themeDir)) {
    throw new NotFoundError({ code: 'theme_not_found' });
  }
  const zip = new AdmZip();
  zip.addLocalFolder(themeDir);
  return zip.toBuffer();
}

async function importThemeZip(zipBuffer, themeName) {
  assertSafeThemeName(themeName);
  const targetDir = path.join(THEMES_ROOT, themeName);
  if (fs.existsSync(targetDir)) {
    throw new ConflictError({ code: 'theme_already_exists' });
  }

  const zip = new AdmZip(zipBuffer);
  const entries = zip.getEntries();

  for (const entry of entries) {
    const resolved = path.resolve(targetDir, entry.entryName);
    if (!resolved.startsWith(targetDir + path.sep) && resolved !== targetDir) {
      throw new BadRequestError({ code: 'theme_zip_unsafe_path' });
    }
  }

  fs.mkdirSync(targetDir, { recursive: true });
  zip.extractAllTo(targetDir, true);

  const topItems = fs.readdirSync(targetDir);
  if (topItems.length === 1 && fs.statSync(path.join(targetDir, topItems[0])).isDirectory()) {
    const innerDir = path.join(targetDir, topItems[0]);
    for (const item of fs.readdirSync(innerDir)) {
      fs.renameSync(path.join(innerDir, item), path.join(targetDir, item));
    }
    fs.rmdirSync(innerDir);
  }
}

module.exports = {
  DEFAULT_LAYOUT_ROWS,
  validateThemeManifest,
  getThemeConfig,
  getThemeLayoutSlots,
  listThemes,
  getThemeFile,
  saveThemeFile,
  activateTheme,
  cloneTheme,
  exportThemeZip,
  importThemeZip
};
