const db = require('../database/pool');
const { getAvailableLocales, getDictionary } = require('../i18n/loader');
const { createTranslator } = require('../i18n/translate');
const {
  COOKIE_NAME,
  COOKIE_MAX_AGE,
  normalizeLangCode,
  detectLanguage,
  buildLangSwitchUrl
} = require('../i18n/detectLang');
const { getClientBundle } = require('../i18n/clientBundle');
const {
  getLocale,
  formatShortDate,
  formatDateTime,
  formatNewspaperDate,
  formatNumber
} = require('../utils/dateFormatter');

function parseEnabledLanguages(raw) {
  if (!raw) return null;
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : null;
      } catch {
        return null;
      }
    }
    return trimmed.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return null;
}

async function persistUserUiLang(userId, lang) {
  try {
    await db.query(
      `UPDATE ${db.t('users')} SET ui_lang = $1 WHERE id = $2`,
      [lang, userId]
    );
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[i18n] Could not persist users.ui_lang:', err.message);
    }
  }
}

module.exports = function localeMiddleware(req, res, next) {
  const allLocales = getAvailableLocales();
  const fullPath = req.originalUrl || req.path || "";
  if (/^\/(favicon\.ico|robots\.txt|sitemap\.xml|images\/|uploads\/|assets\/|vendor\/)/i.test(fullPath)) {
    return next();
  }
  const isAdminArea = fullPath.startsWith("/admin") || fullPath.startsWith("/api/");
  const siteConfig = res.locals.siteConfig || {};
  const defaultLang = normalizeLangCode(siteConfig.default_language, allLocales.map((l) => l.code)) || 'en';

  const enabledSiteCodes = parseEnabledLanguages(siteConfig.enabled_languages);
  const enabledLower = new Set((enabledSiteCodes || []).map((c) => String(c).toLowerCase()));
  const availableLocales = isAdminArea || !enabledLower.size
    ? allLocales
    : allLocales.filter((l) => enabledLower.has(String(l.code).toLowerCase()));

  const finalLocales = availableLocales.length ? availableLocales : allLocales;

  const { lang, explicit } = detectLanguage(req, {
    allowedCodes: finalLocales.map((l) => l.code),
    defaultLang,
    isPublicPage: !isAdminArea
  });

  if (explicit) {
    res.cookie(COOKIE_NAME, lang, {
      maxAge: COOKIE_MAX_AGE,
      httpOnly: false,
      sameSite: 'lax',
      path: '/'
    });

    if (req.session) {
      if (isAdminArea) req.session.adminLang = lang;
      else req.session.lang = lang;
      if (req.session.user && req.session.user.ui_lang !== lang) {
        req.session.user.ui_lang = lang;
        persistUserUiLang(req.session.user.id, lang);
      }
      if (req.session.adminUser && req.session.adminUser.ui_lang !== lang) {
        req.session.adminUser.ui_lang = lang;
        persistUserUiLang(req.session.adminUser.id, lang);
      }
    }
  }

  const dict = getDictionary(lang);
  const meta = dict.meta || {};
  const { t, tn } = createTranslator(lang, defaultLang);
  const langPrefix = req.langPrefix || (lang.toLowerCase() === defaultLang.toLowerCase() ? '' : `/${lang.toLowerCase()}`);

  res.locals.currentLang = lang;
  res.locals.defaultLang = defaultLang;
  res.locals.langPrefix = langPrefix;
  res.locals.htmlLang = meta.bcp47 || getLocale(lang);
  res.locals.joomlaLangCode = meta.joomlaCode || 'en-GB';
  res.locals.availableLocales = finalLocales;
  res.locals.t = t;
  res.locals.tn = tn;
  res.locals.alternateLinks = [];

  res.locals.localeUrl = (targetPath = '/') => {
    const clean = String(targetPath || '/');
    if (/^https?:\/\//i.test(clean) || clean.startsWith('#')) return clean;
    const withSlash = clean.startsWith('/') ? clean : `/${clean}`;
    if (!langPrefix) return withSlash;
    return withSlash === '/' ? langPrefix : `${langPrefix}${withSlash}`;
  };

  res.locals.buildLangUrl = (targetLang) => {
    const alternateMap = {};
    for (const alt of res.locals.alternateLinks || []) {
      if (alt.lang && alt.path) alternateMap[alt.lang] = alt.path;
    }
    return buildLangSwitchUrl(req.originalUrl, targetLang, { defaultLang, alternateMap });
  };

  res.locals.formatDate = (dateInput) => formatShortDate(dateInput, lang);
  res.locals.formatDateTime = (dateInput) => formatDateTime(dateInput, lang);
  res.locals.formatNewspaperDate = (dateInput) => formatNewspaperDate(dateInput, lang);
  res.locals.formatNumber = (num, opts) => formatNumber(num, lang, opts);

  if (isAdminArea) {
    res.locals.clientI18nJson = JSON.stringify(getClientBundle(lang, defaultLang)).replace(/</g, '\\u003c');
  }

  next();
};
