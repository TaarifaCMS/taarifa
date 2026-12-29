function buildLangPath(sef, defaultLang, subPath) {
  const prefix = String(sef).toLowerCase() === String(defaultLang).toLowerCase()
    ? ''
    : `/${String(sef).toLowerCase()}`;
  if (!subPath || subPath === '/') return prefix || '/';
  return `${prefix}${subPath}`;
}

module.exports = { buildLangPath };
