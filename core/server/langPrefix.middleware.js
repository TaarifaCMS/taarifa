const { getAvailableLocales } = require('../i18n/loader');
const { normalizeLangCode } = require('../i18n/detectLang');

const RESERVED_PREFIXES = new Set([
  'admin', 'api', 'auth', 'media', 'modules', 'themes', 'vendor',
  'sitemap.xml', 'robots.txt', 'favicon.ico'
]);

module.exports = function langPrefixMiddleware(req, res, next) {
  const siteConfig = res.locals.siteConfig || {};
  const allLocales = getAvailableLocales();
  const allCodes = allLocales.map((l) => l.code);
  const defaultLang = normalizeLangCode(siteConfig.default_language, allCodes) || 'en';

  req.langPrefix = '';
  req.urlLang = null;

  const match = req.url.match(/^\/([a-z]{2}(?:-[a-z]{4})?)(\/|$|\?)/i);
  if (!match) {
    return next();
  }

  const rawSeg = match[1];
  if (RESERVED_PREFIXES.has(rawSeg.toLowerCase())) {
    return next();
  }

  const matchedCode = normalizeLangCode(rawSeg, allCodes);
  if (!matchedCode || matchedCode.toLowerCase() !== rawSeg.toLowerCase()) {
    return next();
  }

  const strippedUrl = req.url.slice(rawSeg.length + 1) || '/';
  const normalizedStripped = strippedUrl.startsWith('/') ? strippedUrl : `/${strippedUrl}`;

  if (matchedCode.toLowerCase() === defaultLang.toLowerCase() && (req.method === 'GET' || req.method === 'HEAD')) {
    return res.redirect(302, normalizedStripped);
  }

  req.urlLang = matchedCode;
  req.langPrefix = `/${matchedCode.toLowerCase()}`;
  req.url = normalizedStripped;

  next();
};
