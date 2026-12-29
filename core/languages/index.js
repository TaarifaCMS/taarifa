const db = require('../database/pool');
const settingsService = require('../settings');
const trRepo = require('../i18n/translations.repository');
const { getAvailableLocales } = require('../i18n/loader');

async function getLanguageStatsByEntity() {
  const entities = trRepo.getRegisteredEntities();
  const result = {};

  for (const [entityType, cfg] of Object.entries(entities)) {
    try {
      const { rows } = await db.query(
        `SELECT language_id, COUNT(*)::int AS cnt FROM ${db.t(cfg.table)} GROUP BY language_id`
      );
      const map = {};
      for (const r of rows) {
        map[r.language_id] = Number(r.cnt) || 0;
      }
      result[entityType] = map;
    } catch {
      result[entityType] = {};
    }
  }

  return result;
}

async function getLanguagesOverview() {
  const [settings, dbLangs, stats] = await Promise.all([
    settingsService.getSettings(),
    trRepo.getAllLanguages(),
    getLanguageStatsByEntity()
  ]);

  const uiLocales = getAvailableLocales();
  const uiLocaleMap = Object.fromEntries(uiLocales.map((l) => [l.code.toLowerCase(), l]));

  const rawEnabled = String(settings.enabled_languages || '').trim();
  const enabledSet = new Set(
    rawEnabled
      ? rawEnabled.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
      : dbLangs.filter((l) => Number(l.published) === 1).map((l) => l.sef.toLowerCase())
  );

  const defaultLangRow = dbLangs.find((l) => l.is_default) || dbLangs[0];
  const defaultCode = defaultLangRow ? defaultLangRow.sef : (settings.default_language || 'en');
  enabledSet.add(defaultCode.toLowerCase());

  const languages = dbLangs.map((lang) => {
    const uiMeta = uiLocaleMap[lang.sef.toLowerCase()] || {};
    return {
      langId: lang.lang_id,
      code: lang.sef,
      joomlaCode: lang.lang_code,
      bcp47: lang.bcp47,
      name: lang.title_native || uiMeta.name || lang.title,
      title: lang.title,
      hasUiLocale: Boolean(uiLocaleMap[lang.sef.toLowerCase()]),
      isDefault: Boolean(lang.is_default),
      enabled: enabledSet.has(lang.sef.toLowerCase()),
      articlesCount: (stats.article && stats.article[lang.lang_id]) || 0,
      categoriesCount: (stats.category && stats.category[lang.lang_id]) || 0,
      menusCount: (stats.menu && stats.menu[lang.lang_id]) || 0
    };
  });

  return {
    settings,
    languages,
    universalCounts: {
      articles: 0,
      categories: 0,
      menus: 0
    }
  };
}

function initLanguages(context) {
  const contract = Object.freeze({
    getAll: () => trRepo.getAllLanguages(),
    getOverview: getLanguagesOverview,
    async getDefault() {
      const all = await trRepo.getAllLanguages();
      return all.find((l) => l.is_default) || all[0] || null;
    },
    async getActive() {
      const all = await trRepo.getAllLanguages();
      return all.filter((l) => Number(l.published) === 1);
    }
  });

  context.languages = contract;
  return contract;
}

module.exports = {
  getLanguagesOverview,
  initLanguages
};
