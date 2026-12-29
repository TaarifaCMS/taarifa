const { getDictionary } = require('./loader');
const { getLocale } = require('../utils/dateFormatter');

const pluralRulesCache = new Map();
const isDev = process.env.NODE_ENV !== 'production';

function getPluralRules(lang) {
  if (!pluralRulesCache.has(lang)) {
    pluralRulesCache.set(lang, new Intl.PluralRules(getLocale(lang)));
  }
  return pluralRulesCache.get(lang);
}

function resolveKey(dict, key) {
  if (!dict || !key) return undefined;
  const parts = String(key).split('.');
  let cur = dict;
  for (const part of parts) {
    if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, part)) {
      cur = cur[part];
    } else {
      return undefined;
    }
  }
  return typeof cur === 'string' ? cur : undefined;
}

function interpolate(template, params) {
  if (!params || typeof template !== 'string') return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, token) => {
    if (!Object.prototype.hasOwnProperty.call(params, token) || params[token] === undefined || params[token] === null) {
      return match;
    }
    return String(params[token]);
  });
}

function createTranslator(lang = 'en', fallbackLang = 'en') {
  const activeDict = getDictionary(lang);
  const fallbackDict = lang === fallbackLang ? activeDict : getDictionary(fallbackLang);

  function t(key, params) {
    let raw = resolveKey(activeDict, key);
    if (raw === undefined && lang !== fallbackLang) {
      raw = resolveKey(fallbackDict, key);
      if (isDev && raw !== undefined) {
        console.warn(`[i18n] Fallback to '${fallbackLang}' for key: "${key}" (lang="${lang}")`);
      }
    }
    if (raw === undefined) {
      if (isDev && process.env.NODE_ENV !== 'test') {
        console.warn(`[i18n] Missing translation key: "${key}" (lang="${lang}")`);
      }
      return String(key);
    }
    return interpolate(raw, params);
  }

  function tn(baseKey, count, params = {}) {
    const num = Number(count);
    const category = Number.isFinite(num) ? getPluralRules(lang).select(num) : 'other';
    const candidates = [
      `${baseKey}_${category}`,
      `${baseKey}_other`,
      baseKey
    ];

    for (const candidate of candidates) {
      const raw = resolveKey(activeDict, candidate) ?? (lang !== fallbackLang ? resolveKey(fallbackDict, candidate) : undefined);
      if (raw !== undefined) {
        return interpolate(raw, { count, ...params });
      }
    }

    if (isDev && process.env.NODE_ENV !== 'test') {
      console.warn(`[i18n] Missing plural key: "${baseKey}_${category}" (lang="${lang}")`);
    }
    return String(baseKey);
  }

  return { t, tn };
}

module.exports = {
  createTranslator,
  resolveKey,
  interpolate
};
