const { getDictionary } = require('./loader');

function getClientBundle(lang = 'en', fallbackLang = 'en') {
  const dict = getDictionary(lang);
  const fallback = lang === fallbackLang ? dict : getDictionary(fallbackLang);
  const meta = dict.meta || {};

  return {
    lang,
    bcp47: meta.bcp47 || meta.joomlaCode || 'en-US',
    common: { ...(fallback.common || {}), ...(dict.common || {}) },
    admin: { ...(fallback.admin || {}), ...(dict.admin || {}) },
    editor: { ...(fallback.editor || {}), ...(dict.editor || {}) },
    taarifa_editor: { ...(fallback.taarifa_editor || {}), ...(dict.taarifa_editor || {}) },
    errors: { ...(fallback.errors || {}), ...(dict.errors || {}) }
  };
}

module.exports = { getClientBundle };
