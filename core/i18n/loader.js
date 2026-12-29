const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '../..');
const CORE_LOCALES_DIR = path.join(ROOT_DIR, 'core', 'locales');
const MODULES_DIR = path.join(ROOT_DIR, 'modules');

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
        if (strict) {
          throw new Error(msg);
        }
        if (process.env.NODE_ENV !== 'production') {
          console.warn(msg);
        }
        if (existing.isCore && !isCore) {
          continue; // Ядро главнее модуля
        }
      }
      if (seenKeys) {
        seenKeys.set(fullKey, { sourceName, isCore });
      }
      target[key] = val;
    }
  }
  return target;
}

function loadJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function loadLocales(forceReload = false, options = {}) {
  if (cache && !forceReload && !options.strict) return cache;

  const dictionaries = {};
  const availableLocales = [];
  const seenByLang = new Map();

  if (fs.existsSync(CORE_LOCALES_DIR)) {
    const coreFiles = fs.readdirSync(CORE_LOCALES_DIR).filter((f) => f.endsWith('.json')).sort();
    for (const file of coreFiles) {
      const code = path.basename(file, '.json');
      const fullPath = path.join(CORE_LOCALES_DIR, file);
      const data = loadJsonIfExists(fullPath);
      if (!data) continue;

      dictionaries[code] = {};
      const seenKeys = new Map();
      seenByLang.set(code, seenKeys);

      deepMerge(dictionaries[code], data, {
        seenKeys,
        sourceName: `core/locales/${file}`,
        isCore: true,
        strict: Boolean(options.strict)
      });

      const meta = data.meta || {};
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
    const modFiles = fs.readdirSync(modLocaleDir).filter((f) => f.endsWith('.json')).sort();
    for (const file of modFiles) {
      const code = path.basename(file, '.json');
      if (!dictionaries[code]) continue; // Модуль добавляет переводы только к языкам ядра

      const fullPath = path.join(modLocaleDir, file);
      const data = loadJsonIfExists(fullPath);
      if (!data) continue;

      const relSource = path.relative(ROOT_DIR, fullPath).replace(/\\/g, '/');
      deepMerge(dictionaries[code], data, {
        seenKeys: seenByLang.get(code),
        sourceName: relSource,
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
