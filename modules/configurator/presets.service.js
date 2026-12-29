const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const db = require('../../core/database/pool');
const settingsService = require('../../core/settings');
const { createTranslator } = require('../../core/i18n/translate');
const { slugify } = require('../../core/utils/slugify');
const { BadRequestError, NotFoundError } = require('../../core/server/AppError');

const PRESETS_DIR = path.join(process.cwd(), 'configs/presets');
const BUILTIN_PRESET_CODES = new Set(['one-page', 'blog-portal', 'newspaper', 'ecommerce']);
const REGISTRY_FILE = path.join(PRESETS_DIR, 'registry.json');

function sanitizeCode(raw) {
  const code = String(raw || '').trim().toLowerCase();
  if (!/^[a-z0-9_-]{2,64}$/.test(code)) {
    throw new BadRequestError({ code: 'invalid_preset_code' });
  }
  return code;
}

function readRegistry() {
  if (!fs.existsSync(REGISTRY_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRegistry(list) {
  fs.mkdirSync(PRESETS_DIR, { recursive: true });
  fs.writeFileSync(REGISTRY_FILE, JSON.stringify(list, null, 2) + '\n', 'utf8');
}

function resolveLocalizedText(val, lang = 'en') {
  if (!val) return '';
  if (typeof val === 'string') return val;
  return val[lang] || val.en || val.ru || Object.values(val)[0] || '';
}

function listPresets(lang = 'en', activeCode = '') {
  fs.mkdirSync(PRESETS_DIR, { recursive: true });
  const { t } = createTranslator(lang);
  const registry = readRegistry();
  const seenCodes = new Set();
  const result = [];

  for (const item of registry) {
    if (!item || !item.code) continue;
    seenCodes.add(item.code);
    const filePath = path.join(PRESETS_DIR, item.file || `${item.code}.json`);
    const downloaded = fs.existsSync(filePath);
    let fileJson = null;
    if (downloaded) {
      try { fileJson = JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch {}
    }
    const norm = item.code.replace(/-/g, '_');
    const titleKey = (fileJson && fileJson.titleKey) || item.titleKey || `admin.preset_${norm}_title`;
    const descKey = (fileJson && fileJson.descKey) || item.descKey || `admin.preset_${norm}_desc`;
    const trTitle = t(titleKey);
    const trDesc = t(descKey);

    result.push({
      code: item.code,
      title: trTitle !== titleKey ? trTitle : (resolveLocalizedText((fileJson && fileJson.name) || item.name, lang) || item.code),
      description: trDesc !== descKey ? trDesc : resolveLocalizedText((fileJson && fileJson.description) || item.description, lang),
      downloaded,
      isBuiltin: BUILTIN_PRESET_CODES.has(item.code),
      rawJson: fileJson ? JSON.stringify(fileJson, null, 2) : '',
      active: downloaded && item.code === activeCode,
      theme: (fileJson && fileJson.theme && fileJson.theme.active_theme) || 'default'
    });
  }

  for (const f of fs.readdirSync(PRESETS_DIR)) {
    if (!f.endsWith('.json') || f === 'registry.json') continue;
    try {
      const data = JSON.parse(fs.readFileSync(path.join(PRESETS_DIR, f), 'utf8'));
      const code = data.code || f.replace(/\.json$/, '');
      if (seenCodes.has(code)) continue;
      seenCodes.add(code);
      result.push({
        code,
        title: resolveLocalizedText(data.name, lang) || code,
        description: resolveLocalizedText(data.description, lang),
        downloaded: true,
        isBuiltin: BUILTIN_PRESET_CODES.has(code),
        rawJson: JSON.stringify(data, null, 2),
        active: code === activeCode,
        theme: (data.theme && data.theme.active_theme) || 'default'
      });
    } catch {}
  }

  return result;
}

async function safeQuery(sql, params = []) {
  try {
    return await db.query(sql, params);
  } catch {
    return { rows: [] };
  }
}

async function applyPreset(rawCode) {
  const code = sanitizeCode(rawCode);
  const filePath = path.join(PRESETS_DIR, `${code}.json`);
  if (!fs.existsSync(filePath)) {
    throw new NotFoundError({ code: 'preset_not_downloaded' });
  }

  const preset = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const sysMods = (preset.systemModules && typeof preset.systemModules === 'object')
    ? preset.systemModules
    : ((preset.systemWidgets && typeof preset.systemWidgets === 'object') ? preset.systemWidgets : {});
  const dbMods = (preset.positionModules && typeof preset.positionModules === 'object')
    ? preset.positionModules
    : ((preset.widgets && typeof preset.widgets === 'object') ? preset.widgets : {});
  const menusMap = (preset.menus && typeof preset.menus === 'object') ? preset.menus : {};
  const extra = preset.settings || {};

  const patch = {
    active_config_preset: code,
    active_theme: (preset.theme && preset.theme.active_theme) || 'default',
    home_feed_enabled: sysMods.home_news_feed ? '1' : '0',
    logo_enabled: sysMods.site_logo ? '1' : '0',
    readers_auth_enabled: sysMods.readers_auth ? '1' : '0',
    registration_enabled: sysMods.readers_auth ? '1' : '0',
    language_switcher_enabled: sysMods.language_switcher ? '1' : '0',
    gallery_enabled: sysMods.gallery ? '1' : '0'
  };

  if (sysMods.issues_module) {
    patch.issue_module_enabled = '1';
    if (sysMods.issues_module.position) patch.issue_feed_position = sysMods.issues_module.position;
  }
  if (sysMods.comments_module) patch.comments_enabled = '1';
  if (sysMods.site_logo?.position) patch.logo_position = sysMods.site_logo.position;
  if (sysMods.language_switcher?.position) patch.language_switcher_position = sysMods.language_switcher.position;
  if (sysMods.gallery?.position) patch.gallery_position = sysMods.gallery.position;
  if (extra.editor_default_mode) {
    patch.editor_default_mode = extra.editor_default_mode === 'joomla' ? 'joomla' : 'modern';
  }

  const enabledModCodes = Object.keys(dbMods);
  if (enabledModCodes.length > 0) {
    await safeQuery(`UPDATE ${db.t('position_modules')} SET state = 0 WHERE NOT (code = ANY($1::text[]))`, [enabledModCodes]);
    for (const [mCode, mCfg] of Object.entries(dbMods)) {
      if (mCfg?.position) {
        await safeQuery(`UPDATE ${db.t('position_modules')} SET state = 1, position = $2 WHERE code = $1`, [mCode, String(mCfg.position)]);
      } else {
        await safeQuery(`UPDATE ${db.t('position_modules')} SET state = 1 WHERE code = $1`, [mCode]);
      }
    }
  } else {
    await safeQuery(`UPDATE ${db.t('position_modules')} SET state = 0`);
  }

  const enabledMenuTypes = Object.keys(menusMap);
  if (enabledMenuTypes.length > 0) {
    await safeQuery(`UPDATE ${db.t('menu_types')} SET position = $1 WHERE NOT (menutype = ANY($2::text[]))`, ['none', enabledMenuTypes]);
    for (const [mType, mCfg] of Object.entries(menusMap)) {
      const pos = mCfg?.position ? String(mCfg.position) : 'header_nav';
      await safeQuery(`UPDATE ${db.t('menu_types')} SET position = $2 WHERE menutype = $1`, [mType, pos]);
    }
  } else {
    await safeQuery(`UPDATE ${db.t('menu_types')} SET position = $1`, ['none']);
  }

  await settingsService.updateSettings(patch);
  return { applied: true, code };
}

async function downloadAndInstallPreset(rawCode) {
  return applyPreset(rawCode);
}

async function saveCurrentAsPreset({ title, code: rawCode, description = '' } = {}) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) throw new BadRequestError({ code: 'preset_title_required' });
  const code = sanitizeCode(slugify(rawCode || cleanTitle) || `preset-${Date.now()}`);
  const cfg = await settingsService.getSettings();
  const snapshot = {
    code,
    name: { en: cleanTitle, ru: cleanTitle },
    description: { en: description, ru: description },
    theme: { active_theme: cfg.active_theme || 'default' },
    settings: { editor_default_mode: cfg.editor_default_mode || 'modern' }
  };
  fs.mkdirSync(PRESETS_DIR, { recursive: true });
  fs.writeFileSync(path.join(PRESETS_DIR, `${code}.json`), JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
  const registry = readRegistry();
  if (!registry.some((r) => r.code === code)) {
    registry.push({ code, file: `${code}.json`, name: snapshot.name, description: snapshot.description });
    writeRegistry(registry);
  }
  await settingsService.updateSettings({ active_config_preset: code });
  return { saved: true, code };
}

async function updateCustomPresetJson(rawCode, rawJsonText) {
  const code = sanitizeCode(rawCode);
  if (BUILTIN_PRESET_CODES.has(code)) throw new BadRequestError({ code: 'builtin_preset_readonly' });
  const filePath = path.join(PRESETS_DIR, `${code}.json`);
  if (!fs.existsSync(filePath)) throw new NotFoundError({ code: 'preset_not_downloaded' });
  const parsed = typeof rawJsonText === 'string' ? JSON.parse(rawJsonText) : rawJsonText;
  parsed.code = code;
  fs.writeFileSync(filePath, JSON.stringify(parsed, null, 2) + '\n', 'utf8');
  await applyPreset(code);
  return { updated: true, code };
}

async function exportCurrentToZip() {
  const cfg = await settingsService.getSettings();
  const code = cfg.active_config_preset || 'custom';
  const zip = new AdmZip();
  zip.addFile('preset.json', Buffer.from(JSON.stringify({ code, theme: { active_theme: cfg.active_theme || 'default' } }, null, 2), 'utf8'));
  return { filename: `taarifa-config-${code}.zip`, buffer: zip.toBuffer() };
}

async function importPresetFromZip(zipBuffer, applyAfterImport = true) {
  if (!zipBuffer || !Buffer.isBuffer(zipBuffer)) throw new BadRequestError({ code: 'invalid_zip_archive' });
  const zip = new AdmZip(zipBuffer);
  const entry = zip.getEntries().find((e) => !e.isDirectory && e.entryName.toLowerCase().endsWith('.json'));
  if (!entry) throw new BadRequestError({ code: 'preset_json_missing_in_zip' });
  const parsed = JSON.parse(entry.getData().toString('utf8'));
  const code = sanitizeCode(parsed.code || 'imported-preset');
  parsed.code = code;
  fs.mkdirSync(PRESETS_DIR, { recursive: true });
  fs.writeFileSync(path.join(PRESETS_DIR, `${code}.json`), JSON.stringify(parsed, null, 2) + '\n', 'utf8');
  if (applyAfterImport) await applyPreset(code);
  return { imported: true, code };
}

module.exports = {
  PRESETS_DIR,
  listPresets,
  applyPreset,
  downloadAndInstallPreset,
  saveCurrentAsPreset,
  updateCustomPresetJson,
  exportCurrentToZip,
  importPresetFromZip
};
