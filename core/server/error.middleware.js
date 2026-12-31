const { logger } = require('../logger');
const { createTranslator } = require('../i18n/translate');
const { formatDateTime } = require('../utils/dateFormatter');
const { escapeHtml } = require('../utils/html');

function localizeErrorParams(params, lang) {
  if (!params || typeof params !== 'object') return {};
  const result = { ...params };
  if (result.until) {
    const formatted = formatDateTime(result.until, lang);
    if (formatted) result.until = formatted;
  }
  return result;
}

module.exports = function errorMiddleware(err, req, res, next) {
  const status = err.status || 500;
  if (status >= 500) {
    logger.child('http').error(err.message || 'Unhandled server error', { requestId: req.requestId, url: req.originalUrl, err });
  }

  const lang = res.locals?.currentLang || 'en';
  const t = res.locals?.t || createTranslator(lang).t;
  const code = err.code || (status >= 500 ? 'internal_error' : 'bad_request');
  const i18nKey = `errors.${code}`;
  const params = localizeErrorParams(err.params, lang);
  const translated = t(i18nKey, params);

  const isProd = process.env.NODE_ENV === 'production';
  const message = translated !== i18nKey
    ? translated
    : (status >= 500 && isProd ? t('errors.internal_error') : (err.message || t('errors.internal_error')));

  if (req.path.startsWith('/api/') || req.originalUrl.startsWith('/api/')) {
    return res.status(status).json({
      code,
      message,
      error: message
    });
  }

  const heading = t('errors.page_heading', { status });
  res.status(status).send(`<h1>${escapeHtml(heading)}</h1><p>${escapeHtml(message)}</p>`);
};
