const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '../..');
const CORE_LOCALES_DIR = path.join(ROOT_DIR, 'core', 'locales');
const MODULES_DIR = path.join(ROOT_DIR, 'modules');
const KNOWN_ROOT_NAMESPACES = new Set(['meta', 'common', 'public', 'admin', 'editor', 'taarifa_editor', 'errors', 'settings']);

let cache = null;
let extraLocaleDirs = [];

function registerModuleLocalesDir(dirPath) {
  if (dirPath && fs.existsSync(dirPath) && !extraLocaleDirs.includes(dirPath)) {
    extraLocaleDirs.push(dirPath);
    cache = null;
  }
}

function resetModuleLocaleDirs() {
  extraLocaleDirs = [];
  cache = null;
}

function deepMerge(target, source, options = {}) {
  const { seenKeys = null, sourceName = '', isCore = false, strict = false, prefix = '' } = options;

  for (const [key, val] of Object.entries(source || {})) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      if (!target[key] || typeof target[key] !== 'object') target[key] = {};
      deepMerge(target[key], val, { seenKeys, sourceName, isCore, strict, prefix: fullKey });
    } else {
      if (seenKeys && seenKeys.has(fullKey)) {
        const existing = seenKeys.get(fullKey);
        const msg = `[i18n] Duplicate key "${fullKey}" in ${sourceName} (already defined in ${existing.sourceName})`;
        if (strict) throw new Error(msg);
        if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
          console.warn(msg);
        }
        if (existing.isCore && !isCore) continue;
      }
      if (seenKeys) {
        seenKeys.set(fullKey, { sourceName, isCore });
      }
      target[key] = val;
    }
  }
  return target;
}

function collectJsonFiles(dir, out = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectJsonFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith('.json')) {
      out.push(full);
    }
  }
  return out;
}

function loadEntryIntoDict(targetDict, entryPath, options) {
  const stat = fs.statSync(entryPath);
  if (stat.isFile() && entryPath.endsWith('.json')) {
    const data = JSON.parse(fs.readFileSync(entryPath, 'utf8'));
    deepMerge(targetDict, data, { ...options, sourceName: path.relative(ROOT_DIR, entryPath).replace(/\\/g, '/') });
    return;
  }
  if (stat.isDirectory()) {
    const files = collectJsonFiles(entryPath);
    for (const fullPath of files) {
      const ns = path.basename(fullPath, '.json');
      const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      const topKeys = Object.keys(data || {});
      const sourceName = path.relative(ROOT_DIR, fullPath).replace(/\\/g, '/');

      if (ns === 'meta') {
        deepMerge(targetDict, { meta: data }, { ...options, sourceName });
      } else if (topKeys.length > 0 && topKeys.every((k) => KNOWN_ROOT_NAMESPACES.has(k))) {
        deepMerge(targetDict, data, { ...options, sourceName });
      } else {
        deepMerge(targetDict, { [ns]: data }, { ...options, sourceName });
      }
    }
  }
}

function loadLocales(forceReload = false, options = {}) {
  if (cache && !forceReload && !options.strict) return cache;

  const dictionaries = {};
  const availableLocales = [];
  const seenByLang = new Map();

  if (fs.existsSync(CORE_LOCALES_DIR)) {
    for (const entry of fs.readdirSync(CORE_LOCALES_DIR).sort()) {
      const fullPath = path.join(CORE_LOCALES_DIR, entry);
      const stat = fs.statSync(fullPath);
      if (stat.isFile() && !entry.endsWith('.json')) continue;

      const code = stat.isFile() ? path.basename(entry, '.json') : entry;
      dictionaries[code] = {};
      const seenKeys = new Map();
      seenByLang.set(code, seenKeys);

      loadEntryIntoDict(dictionaries[code], fullPath, {
        seenKeys,
        isCore: true,
        strict: Boolean(options.strict)
      });

      const meta = dictionaries[code].meta || {};
      availableLocales.push({
        code: meta.code || code,
        joomlaCode: meta.joomlaCode || 'en-GB',
        bcp47: meta.bcp47 || meta.joomlaCode || 'en-US',
        name: meta.name || code,
        order: typeof meta.order === 'number' ? meta.order : Number.MAX_SAFE_INTEGER
      });
    }
  }

  for (const modLocaleDir of extraLocaleDirs) {
    if (!fs.existsSync(modLocaleDir)) continue;
    for (const entry of fs.readdirSync(modLocaleDir).sort()) {
      const fullPath = path.join(modLocaleDir, entry);
      const stat = fs.statSync(fullPath);
      if (stat.isFile() && !entry.endsWith('.json')) continue;

      const code = stat.isFile() ? path.basename(entry, '.json') : entry;
      if (!dictionaries[code]) continue;

      loadEntryIntoDict(dictionaries[code], fullPath, {
        seenKeys: seenByLang.get(code),
        isCore: false,
        strict: Boolean(options.strict)
      });
    }
  }

  availableLocales.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.code.localeCompare(b.code);
  });

  cache = { dictionaries, availableLocales };
  return cache;
}

function getDictionary(lang) {
  const { dictionaries } = loadLocales();
  return dictionaries[lang] || dictionaries.en || dictionaries.ru || {};
}

function getAvailableLocales() {
  return loadLocales().availableLocales;
}

module.exports = {
  CORE_LOCALES_DIR,
  MODULES_DIR,
  registerModuleLocalesDir,
  resetModuleLocaleDirs,
  loadLocales,
  getDictionary,
  getAvailableLocales
};
