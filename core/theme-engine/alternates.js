const { buildLangPath } = require('../i18n/urls');

function buildAlternateLinks({ translations = [], defaultLang = 'en', origin = '', buildSubPath }) {
  return (translations || [])
    .filter((tr) => tr && tr.status === 'published')
    .map((tr) => {
      const code = tr.lang_sef || tr.language;
      const subPath = buildSubPath(tr);
      const p = buildLangPath(code, defaultLang, subPath);
      return {
        lang: code,
        hreflang: tr.bcp47 || code,
        path: p,
        href: `${origin}${p}`
      };
    });
}

module.exports = { buildAlternateLinks };
