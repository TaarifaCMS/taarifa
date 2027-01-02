const { getAvailableLocales } = require('./loader');

const COOKIE_NAME = 'ta_lang';
const COOKIE_MAX_AGE = 365 * 24 * 60 * 60 * 1000; // 1 year

function normalizeLangCode(raw, allowedCodes) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (allowedCodes.includes(trimmed)) return trimmed;

  const lower = trimmed.toLowerCase();
  const ciMatch = allowedCodes.find((c) => c.toLowerCase() === lower);
  if (ciMatch) return ciMatch;

  if ((lower === 'sr-latn-rs' || lower === 'sr-rs-latn') && allowedCodes.includes('sr-Latn')) {
    return 'sr-Latn';
  }

  const base = lower.split('-')[0];
  const baseMatch = allowedCodes.find((c) => c.toLowerCase() === base);
  return baseMatch || null;
}

function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function parseAcceptLanguage(header, allowedCodes) {
  if (!header || typeof header !== 'string') return null;
  const items = header
    .split(',')
    .map((part) => {
      const [tagPart, qPart] = part.trim().split(';');
      const q = qPart && qPart.startsWith('q=') ? parseFloat(qPart.slice(2)) : 1;
      return { tag: tagPart.trim(), q: Number.isFinite(q) ? q : 0 };
    })
    .sort((a, b) => b.q - a.q);

  for (const { tag } of items) {
    const matched = normalizeLangCode(tag, allowedCodes);
    if (matched) return matched;
  }
  return null;
}

function detectLanguage(req, options = {}) {
  const allLocales = getAvailableLocales();
  const allCodes = allLocales.map((l) => l.code);
  const allowedCodes = Array.isArray(options.allowedCodes) && options.allowedCodes.length
    ? options.allowedCodes.filter((c) => allCodes.includes(c))
    : allCodes;

  const fallback = normalizeLangCode(options.defaultLang, allowedCodes)
    || (allowedCodes.includes('ru') ? 'ru' : allowedCodes[0] || 'ru');

  const cookies = parseCookies(req.headers?.cookie);

  // 1. Language prefix from the URL (e.g. /en/..., /sr-latn/...)
  const fromPath = normalizeLangCode(req.urlLang, allowedCodes);
  if (fromPath) {
    return { lang: fromPath, source: 'path', explicit: true };
  }

  // 2. Explicit ?lang= query parameter
  const fromQuery = normalizeLangCode(req.query?.lang, allowedCodes);
  if (fromQuery) {
    return { lang: fromQuery, source: 'query', explicit: true };
  }

  // 3. For public pages without a language prefix in the URL (and without ?lang=)
  // use the default language (defaultLang), so going from "/en" to "/" restores it and updates the cookie
  if (options.isPublicPage) {
    const cookieLang = normalizeLangCode(cookies[COOKIE_NAME], allowedCodes);
    const needCookieReset = Boolean(cookieLang && cookieLang.toLowerCase() !== fallback.toLowerCase());
    return { lang: fallback, source: 'default_path', explicit: needCookieReset };
  }

  // 4. Interface language from the signed-in user's profile (admin / API)
  const userUiLang = req.session?.adminLang || req.session?.adminUser?.ui_lang || req.session?.user?.ui_lang || req.user?.ui_lang;
  const fromUser = normalizeLangCode(userUiLang, allowedCodes);
  if (fromUser) {
    return { lang: fromUser, source: 'user', explicit: false };
  }

  // 5. ta_lang cookie (admin / API)
  const fromCookie = normalizeLangCode(cookies[COOKIE_NAME], allowedCodes);
  if (fromCookie) {
    return { lang: fromCookie, source: 'cookie', explicit: false };
  }

  // 6. Browser Accept-Language header
  const fromHeader = parseAcceptLanguage(req.headers?.['accept-language'], allowedCodes);
  if (fromHeader) {
    return { lang: fromHeader, source: 'header', explicit: false };
  }

  // 7. Default language
  return { lang: fallback, source: 'default', explicit: false };
}

function buildLangSwitchUrl(originalUrl, targetLang, options = {}) {
  const allLocales = getAvailableLocales();
  const allCodes = allLocales.map((l) => l.code);
  const defaultLang = normalizeLangCode(options.defaultLang, allCodes) || 'ru';
  const normalizedTarget = normalizeLangCode(targetLang, allCodes) || defaultLang;

  try {
    const url = new URL(originalUrl || '/', 'http://localhost');

    // Admin and API do not use /{lang}/ URL prefixes: always pass an explicit ?lang=
    if (url.pathname.startsWith('/admin') || url.pathname.startsWith('/api/')) {
      url.searchParams.set('lang', normalizedTarget);
      return `${url.pathname}${url.search}`;
    }

    url.searchParams.delete('lang');

    // If an exact alternate URL is given for the page (e.g. an article with its own slug)
    if (options.alternateMap && options.alternateMap[normalizedTarget]) {
      const altUrl = new URL(options.alternateMap[normalizedTarget], 'http://localhost');
      return `${altUrl.pathname}${url.search}`;
    }

    // Strip the old language prefix from pathname, if present
    const segments = url.pathname.split('/');
    if (segments.length > 1 && segments[1]) {
      const firstSeg = normalizeLangCode(segments[1], allCodes);
      if (firstSeg && segments[1].toLowerCase() === firstSeg.toLowerCase()) {
        segments.splice(1, 1);
      }
    }
    let cleanPath = segments.join('/') || '/';
    if (!cleanPath.startsWith('/')) cleanPath = `/${cleanPath}`;

    const isTargetDefault = normalizedTarget.toLowerCase() === defaultLang.toLowerCase();
    const targetPrefix = isTargetDefault ? '' : `/${normalizedTarget.toLowerCase()}`;
    const finalPath = cleanPath === '/'
      ? (targetPrefix || '/')
      : `${targetPrefix}${cleanPath}`;

    return `${finalPath}${url.search}`;
  } catch {
    return `?lang=${encodeURIComponent(targetLang)}`;
  }
}

module.exports = {
  COOKIE_NAME,
  COOKIE_MAX_AGE,
  normalizeLangCode,
  detectLanguage,
  buildLangSwitchUrl
};
