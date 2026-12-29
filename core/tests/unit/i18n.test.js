const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { loadLocales, getDictionary } = require('../../i18n/loader');

function collectLeafKeys(obj, prefix = '', out = []) {
  for (const [k, v] of Object.entries(obj || {})) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      collectLeafKeys(v, full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

describe('Core i18n Dictionaries', () => {
  it('loads all 4 locales without duplicate key conflicts', () => {
    const { dictionaries } = loadLocales(true, { strict: true });
    assert.deepEqual(Object.keys(dictionaries).sort(), ['en', 'ru', 'sr', 'sr-Latn']);
  });

  it('has identical key sets across en, ru, sr and sr-Latn in core', () => {
    const baseKeys = collectLeafKeys(getDictionary('en')).sort();
    for (const lang of ['ru', 'sr', 'sr-Latn']) {
      const langKeys = collectLeafKeys(getDictionary(lang)).sort();
      assert.deepEqual(langKeys, baseKeys, `Key mismatch in core locale "${lang}"`);
    }
  });
});
