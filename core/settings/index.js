const db = require('../database/pool');
const trRepo = require('../i18n/translations.repository');
const { BadRequestError } = require('../server/AppError');
const env = require('../server/env');
const configRepo = require('./config.repository');
const { encryptSecret } = require('../utils/cryptoSecrets');

const SECRET_SETTING_KEYS = [
  'auth_google_client_secret',
  'auth_facebook_app_secret',
  'auth_telegram_bot_token',
  'ai_api_key'
];

function stripSecretSettings(settings) {
  const safe = { ...(settings || {}) };
  for (const key of SECRET_SETTING_KEYS) {
    delete safe[key];
  }
  return safe;
}

function maskSecretSettings(settings) {
  const masked = { ...(settings || {}) };
  for (const key of SECRET_SETTING_KEYS) {
    if (masked[key]) {
      masked[key] = '••••••••';
    }
  }
  return masked;
}

async function getSettings() {
  const map = await configRepo.getAllAsMap();
  return {
    ...map,
    sitename: map.sitename || 'Taarifa CMS',
    edition_label: map.edition_label || '',
    site_url: map.site_url || '',
    current_issue: map.current_issue || '1',
    logo_enabled: map.logo_enabled ?? '1',
    logo_position: map.logo_position || 'header_top',
    logo_type: map.logo_type || 'text',
    logo_top_text: map.logo_top_text || '',
    logo_image: map.logo_image || '',
    active_theme: map.active_theme || 'default',
    default_language: map.default_language || 'en',
    log_level: map.log_level || 'info',
    log_retention_days: map.log_retention_days || '14',
    log_file_enabled: map.log_file_enabled ?? '1',
    log_http_requests: map.log_http_requests ?? '1',
    title_mode: map.title_mode || 'suffix',
    title_separator: map.title_separator || ' — ',
    metadesc: map.metadesc || '',
    metakey: map.metakey || '',
    items_per_page: parseInt(map.items_per_page, 10) || 15,
    footer_left: map.footer_left || '',
    footer_center: map.footer_center || '',
    footer_right: map.footer_right || '',
    comments_enabled: map.comments_enabled ?? '1',
    comments_moderation: map.comments_moderation ?? '1',
    registration_enabled: map.registration_enabled ?? '1',
    language_switcher_enabled: map.language_switcher_enabled ?? '1',
    language_switcher_position: map.language_switcher_position || 'header_top',
    enabled_languages: map.enabled_languages || '',
    editor_joomla_enabled: map.editor_joomla_enabled ?? '1',
    editor_modern_enabled: map.editor_modern_enabled ?? '1',
    editor_default_mode: map.editor_default_mode === 'joomla' ? 'joomla' : 'modern',
    active_config_preset: map.active_config_preset || 'blog-portal',
    auth_google_enabled: map.auth_google_enabled ?? '0',
    auth_google_client_id: map.auth_google_client_id || '',
    auth_google_client_secret: map.auth_google_client_secret || '',
    auth_facebook_enabled: map.auth_facebook_enabled ?? '0',
    auth_facebook_app_id: map.auth_facebook_app_id || '',
    auth_facebook_app_secret: map.auth_facebook_app_secret || '',
    auth_telegram_enabled: map.auth_telegram_enabled ?? '0',
    auth_telegram_bot_username: map.auth_telegram_bot_username || '',
    auth_telegram_bot_token: map.auth_telegram_bot_token || '',
    user_activation_mode: ['none', 'self', 'admin'].includes(map.user_activation_mode) ? map.user_activation_mode : 'none',
    smtp_enabled: map.smtp_enabled ?? '0',
    smtp_host: map.smtp_host || '',
    smtp_port: map.smtp_port || '587',
    smtp_secure: map.smtp_secure ?? '0',
    smtp_user: map.smtp_user || '',
    smtp_pass: map.smtp_pass || '',
    smtp_from_name: map.smtp_from_name || '',
    smtp_from_email: map.smtp_from_email || '',
    system: {
      db_prefix: env.db.prefix,
      pg_database: env.db.database,
      pg_host: env.db.host
    }
  };
}

async function updateSettings(payload) {
  const next = { ...payload };
  const current = await getSettings();

  const joomlaEnabled = String(next.editor_joomla_enabled ?? current.editor_joomla_enabled ?? '1') === '1' ? '1' : '0';
  const modernEnabled = String(next.editor_modern_enabled ?? current.editor_modern_enabled ?? '1') === '1' ? '1' : '0';

  if (joomlaEnabled === '0' && modernEnabled === '0') {
    throw new BadRequestError({ code: 'at_least_one_editor_mode_required' });
  }

  let defaultMode = String(next.editor_default_mode ?? current.editor_default_mode ?? 'modern');
  if (defaultMode !== 'joomla' && defaultMode !== 'modern') defaultMode = 'modern';
  if (defaultMode === 'joomla' && joomlaEnabled === '0') defaultMode = 'modern';
  if (defaultMode === 'modern' && modernEnabled === '0') defaultMode = 'joomla';

  if (next.editor_joomla_enabled !== undefined || next.editor_modern_enabled !== undefined || next.editor_default_mode !== undefined) {
    next.editor_joomla_enabled = joomlaEnabled;
    next.editor_modern_enabled = modernEnabled;
    next.editor_default_mode = defaultMode;
  }

  for (const key of SECRET_SETTING_KEYS) {
    if (next[key] !== undefined && String(next[key]).includes('••••')) {
      delete next[key];
    }
  }

  await configRepo.upsertMany(next);
  if (next.default_language) {
    const defLang = await trRepo.resolveLanguage(next.default_language).catch(() => null);
    if (defLang) {
      await db.query(`UPDATE ${db.t('languages')} SET is_default = FALSE WHERE is_default = TRUE AND lang_id <> $1`, [defLang.lang_id]);
      await db.query(`UPDATE ${db.t('languages')} SET is_default = TRUE, published = 1 WHERE lang_id = $1`, [defLang.lang_id]);
      trRepo.invalidateLanguagesCache();
    }
  }
  if (next.enabled_languages !== undefined) {
    const codes = String(next.enabled_languages || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    if (codes.length > 0) {
      const all = await trRepo.getAllLanguages();
      for (const l of all) {
        const pub = (l.is_default || codes.includes(String(l.sef).toLowerCase())) ? 1 : 0;
        await db.query(`UPDATE ${db.t('languages')} SET published = $1 WHERE lang_id = $2`, [pub, l.lang_id]);
      }
      trRepo.invalidateLanguagesCache();
    }
  }
  return getSettings();
}

function initSettings(context) {
  const contract = Object.freeze({
    getAll: getSettings,
    async get(key, defaultValue = null) {
      const map = await configRepo.getAllAsMap();
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : defaultValue;
    },
    async set(key, value) {
      await configRepo.upsertMany({ [key]: value });
    },
    updateMany: updateSettings
  });

  context.settings = contract;
  return contract;
}

module.exports = {
  SECRET_SETTING_KEYS,
  stripSecretSettings,
  maskSecretSettings,
  getSettings,
  updateSettings,
  initSettings
};
