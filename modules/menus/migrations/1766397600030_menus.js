const env = require('../../../core/server/env');

exports.up = (pgm) => {
  const p = env.db.prefix;

  pgm.sql(`
    CREATE TABLE IF NOT EXISTS ${p}menu_types (
      id SERIAL PRIMARY KEY,
      menutype VARCHAR(64) NOT NULL UNIQUE,
      title VARCHAR(255) NOT NULL,
      description VARCHAR(500) NOT NULL DEFAULT '',
      position VARCHAR(32) NOT NULL DEFAULT 'none',
      ordering INT NOT NULL DEFAULT 0,
      show_home SMALLINT NOT NULL DEFAULT 0,
      show_articles SMALLINT NOT NULL DEFAULT 1,
      show_subcategories SMALLINT NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS ${p}menu (
      id SERIAL PRIMARY KEY,
      menutype VARCHAR(64) NOT NULL REFERENCES ${p}menu_types(menutype) ON UPDATE CASCADE ON DELETE CASCADE,
      type VARCHAR(50) NOT NULL DEFAULT 'url',
      target_id INT NULL,
      parent_id INT NOT NULL DEFAULT 0,
      level INT NOT NULL DEFAULT 1,
      ordering INT NOT NULL DEFAULT 0,
      published SMALLINT NOT NULL DEFAULT 1,
      browser_nav SMALLINT NOT NULL DEFAULT 0,
      icon VARCHAR(255) NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_${p}menu_menutype_pub ON ${p}menu (menutype, published, ordering);
    CREATE INDEX IF NOT EXISTS idx_${p}menu_parent_id ON ${p}menu (parent_id);

    CREATE TABLE IF NOT EXISTS ${p}menu_translations (
      id SERIAL PRIMARY KEY,
      menu_id INT NOT NULL REFERENCES ${p}menu(id) ON DELETE CASCADE,
      language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE RESTRICT,
      title VARCHAR(255) NOT NULL,
      slug VARCHAR(255) NOT NULL DEFAULT '',
      link VARCHAR(1024) NOT NULL DEFAULT '',
      status VARCHAR(16) NOT NULL DEFAULT 'published',
      source_hash VARCHAR(64) NOT NULL DEFAULT '',
      translated_by VARCHAR(32) NOT NULL DEFAULT 'human',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_${p}menu_tr_status CHECK (status IN ('draft', 'machine', 'reviewed', 'published')),
      UNIQUE (menu_id, language_id)
    );

    INSERT INTO ${p}menu_types (menutype, title, description, position, ordering, show_home, show_articles, show_subcategories)
    VALUES ('mainmenu', 'Main Menu', 'Primary site navigation', 'header_nav', 1, 1, 1, 1)
    ON CONFLICT (menutype) DO NOTHING;
  `);
};

exports.down = (pgm) => {
  const p = env.db.prefix;
  pgm.sql(`
    DROP TABLE IF EXISTS ${p}menu_translations CASCADE;
    DROP TABLE IF EXISTS ${p}menu CASCADE;
    DROP TABLE IF EXISTS ${p}menu_types CASCADE;
  `);
};
