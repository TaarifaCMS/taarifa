(function () {
  let bundle = { lang: 'ru', bcp47: '', common: {}, admin: {}, editor: {}, errors: {} };

  const el = document.getElementById('taI18n');
  if (el && el.textContent) {
    try {
      bundle = JSON.parse(el.textContent);
    } catch (e) {
      console.error('[TaarifaI18n] Failed to parse #taI18n JSON:', e);
    }
  }

  const activeLocale = bundle.bcp47 || document.documentElement.lang || undefined;

  function resolveKey(obj, key) {
    if (!obj || !key) return undefined;
    const parts = String(key).split('.');
    let cur = obj;
    for (let i = 0; i < parts.length; i += 1) {
      if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, parts[i])) {
        cur = cur[parts[i]];
      } else {
        return undefined;
      }
    }
    return typeof cur === 'string' ? cur : undefined;
  }

  function interpolate(template, params) {
    if (!params || typeof template !== 'string') return template;
    return template.replace(/\{([a-zA-Z0-9_]+)\}/g, function (match, token) {
      if (!Object.prototype.hasOwnProperty.call(params, token) || params[token] === undefined || params[token] === null) {
        return match;
      }
      return String(params[token]);
    });
  }

  function t(key, params) {
    const raw = resolveKey(bundle, key);
    if (raw === undefined) return String(key);
    return interpolate(raw, params);
  }

  function tn(baseKey, count, params) {
    const num = Number(count);
    let category = 'other';
    if (Number.isFinite(num) && typeof Intl !== 'undefined' && Intl.PluralRules) {
      try {
        category = new Intl.PluralRules(activeLocale).select(num);
      } catch (e) {
        category = num === 1 ? 'one' : 'other';
      }
    }

    const candidates = [baseKey + '_' + category, baseKey + '_other', baseKey];
    for (let i = 0; i < candidates.length; i += 1) {
      const raw = resolveKey(bundle, candidates[i]);
      if (raw !== undefined) {
        return interpolate(raw, Object.assign({ count: count }, params || {}));
      }
    }
    return String(baseKey);
  }

  function formatDate(dateInput, withTime) {
    if (!dateInput) return '';
    const d = new Date(dateInput);
    if (Number.isNaN(d.getTime())) return '';
    if (withTime) {
      return d.toLocaleString(activeLocale, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    }
    return d.toLocaleDateString(activeLocale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  window.TaarifaI18n = {
    lang: bundle.lang || 'ru',
    bcp47: activeLocale || '',
    t: t,
    tn: tn,
    formatDate: formatDate
  };
})();
