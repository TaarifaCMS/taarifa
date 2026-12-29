const db = require('../pool');

async function seedBase(client = db) {
  const p = db.prefix;

  await client.query(`
    INSERT INTO ${p}languages (lang_code, bcp47, title, title_native, sef, is_default, published, ordering) VALUES
      ('en-GB', 'en-GB', 'English (UK)', 'English', 'en', TRUE, 1, 1),
      ('ru-RU', 'ru-RU', 'Russian (RU)', 'Русский', 'ru', FALSE, 1, 2),
      ('sr-RS', 'sr-Cyrl-RS', 'Serbian Cyrillic (RS)', 'Српски', 'sr', FALSE, 1, 3),
      ('sr-Latn', 'sr-Latn-RS', 'Serbian Latin (RS)', 'Srpski (latinica)', 'sr-latn', FALSE, 1, 4)
    ON CONFLICT (sef) DO NOTHING;
  `);

  await client.query(`
    INSERT INTO ${p}config (param_key, param_value, param_group, description) VALUES
      ('sitename', 'Taarifa', 'site', 'Site title'),
      ('edition_label', 'Open-Source Modular CMS', 'site', 'Header subtitle'),
      ('site_url', '', 'site', 'Canonical site URL'),
      ('title_mode', 'suffix', 'seo', 'Title mode: none | prefix | suffix'),
      ('title_separator', ' — ', 'seo', 'Title separator'),
      ('metadesc', '', 'seo', 'Global meta description'),
      ('items_per_page', '15', 'reading', 'Items per page'),
      ('active_theme', 'default', 'appearance', 'Active frontend theme'),
      ('logo_type', 'text', 'appearance', 'Logo type: text | image'),
      ('logo_top_text', 'TAARIFA', 'appearance', 'Text logo title'),
      ('logo_image', '/images/logo.png', 'appearance', 'Image logo path'),
      ('default_language', 'en', 'i18n', 'Default site language'),
      ('admin_language', 'en', 'i18n', 'Default admin language'),
      ('footer_left', '<p>© 2026 Taarifa CMS</p>', 'footer', 'Left footer column'),
      ('footer_center', '', 'footer', 'Center footer column'),
      ('footer_right', '<p>Powered by <strong>Taarifa CMS</strong></p>', 'footer', 'Right footer column')
    ON CONFLICT (param_key) DO NOTHING;
  `);
}

module.exports = { seedBase };
