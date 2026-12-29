const path = require('path');
const posModRepo = require('./position-module.repository');
const { discoverModules } = require('../../core/module-loader');
const { NotFoundError } = require('../../core/server/AppError');

const SYSTEM_MODULE_DEFINITIONS = [
  {
    code: 'gallery',
    titleKey: 'admin.wm_mod_gallery_title',
    descKey: 'admin.wm_mod_gallery_desc',
    settingKey: 'gallery_enabled',
    positionKey: 'gallery_position',
    defaultPosition: 'article_top',
    type: 'positioned_module'
  },
  {
    code: 'home_news_feed',
    titleKey: 'admin.wm_mod_home_feed_title',
    descKey: 'admin.wm_mod_home_feed_desc',
    settingKey: 'home_feed_enabled',
    hasSettings: true,
    type: 'setting'
  },
  {
    code: 'issues_module',
    titleKey: 'admin.wm_mod_issues_title',
    descKey: 'admin.wm_mod_issues_desc',
    settingKey: 'issue_module_enabled',
    positionKey: 'issue_feed_position',
    defaultPosition: 'component',
    hasSettings: true,
    type: 'positioned_module'
  },
  {
    code: 'site_logo',
    titleKey: 'admin.wm_mod_logo_title',
    descKey: 'admin.wm_mod_logo_desc',
    settingKey: 'logo_enabled',
    positionKey: 'logo_position',
    defaultPosition: 'header_top',
    type: 'positioned_module'
  },
  {
    code: 'comments_module',
    titleKey: 'admin.wm_mod_comments_title',
    descKey: 'admin.wm_mod_comments_desc',
    settingKey: 'comments_enabled',
    type: 'setting'
  },
  {
    code: 'readers_auth',
    titleKey: 'admin.wm_mod_readers_title',
    descKey: 'admin.wm_mod_readers_desc',
    settingKey: 'registration_enabled',
    type: 'setting'
  },
  {
    code: 'language_switcher',
    titleKey: 'admin.wm_mod_lang_title',
    descKey: 'admin.wm_mod_lang_desc',
    settingKey: 'language_switcher_enabled',
    positionKey: 'language_switcher_position',
    defaultPosition: 'header_top',
    hasSettings: true,
    type: 'positioned_module'
  }
];

function getSystemModules(siteConfig = {}) {
  const items = SYSTEM_MODULE_DEFINITIONS.map((def) => ({
    code: def.code,
    canonicalId: `core:${def.code}`,
    titleKey: def.titleKey,
    descKey: def.descKey,
    enabled: String(siteConfig[def.settingKey] ?? '1') !== '0',
    position: def.positionKey ? (siteConfig[def.positionKey] || def.defaultPosition || 'header_top') : '',
    healthy: true,
    errorMsg: '',
    settingKey: def.settingKey,
    positionKey: def.positionKey || '',
    hasSettings: Boolean(def.hasSettings),
    type: def.type
  }));

  const discovered = discoverModules(path.join(process.cwd(), 'modules'));
  for (const mod of discovered) {
    items.push({
      code: mod.name,
      canonicalId: `module:${mod.name}`,
      title: mod.manifest.title || mod.name,
      description: mod.manifest.description || '',
      titleKey: mod.manifest.titleKey || '',
      descKey: mod.manifest.descKey || '',
      enabled: mod.manifest.enabled !== false && String(siteConfig[`module_${mod.name}_enabled`] ?? '1') !== '0',
      position: '',
      healthy: true,
      errorMsg: '',
      settingKey: `module_${mod.name}_enabled`,
      positionKey: '',
      hasSettings: false,
      type: 'feature_module'
    });
  }

  return items;
}

async function listPositionModules(lang = 'en') {
  return posModRepo.findAll(lang);
}

async function listActiveGrouped(lang = 'en') {
  return posModRepo.findActiveGrouped(lang);
}

async function updatePositionModule(id, data) {
  const updated = await posModRepo.update(Number(id), data);
  if (!updated) throw new NotFoundError({ code: 'position_module_not_found' });
  return updated;
}

module.exports = {
  getSystemModules,
  listPositionModules,
  listActiveGrouped,
  updatePositionModule
};
