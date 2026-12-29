const env = require('../../../core/server/env');

exports.up = (pgm) => {
  const p = env.db.prefix;

  pgm.sql(`
    CREATE TABLE IF NOT EXISTS ${p}position_modules (
      id SERIAL PRIMARY KEY,
      code VARCHAR(64) NOT NULL UNIQUE,
      position VARCHAR(32) NOT NULL DEFAULT 'right',
      ordering INT NOT NULL DEFAULT 0,
      items_limit INT NOT NULL DEFAULT 5,
      state SMALLINT NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS ${p}position_module_translations (
      id SERIAL PRIMARY KEY,
      module_id INT NOT NULL REFERENCES ${p}position_modules(id) ON DELETE CASCADE,
      language_id INT NOT NULL REFERENCES ${p}languages(lang_id) ON DELETE RESTRICT,
      title VARCHAR(255) NOT NULL,
      UNIQUE (module_id, language_id)
    );

    INSERT INTO ${p}position_modules (code, position, ordering, items_limit, state)
    VALUES
      ('most_read', 'right', 1, 5, 1),
      ('recently_read', 'right', 2, 4, 1),
      ('most_discussed', 'right', 3, 3, 1)
    ON CONFLICT (code) DO NOTHING;

    INSERT INTO ${p}position_module_translations (module_id, language_id, title)
    SELECT m.id, l.lang_id,
      CASE m.code
        WHEN 'most_read' THEN CASE l.sef WHEN 'ru' THEN 'Популярное' WHEN 'sr' THEN 'Најчитаније' WHEN 'sr-Latn' THEN 'Najčitanije' ELSE 'Most Read' END
        WHEN 'recently_read' THEN CASE l.sef WHEN 'ru' THEN 'Вы читали' WHEN 'sr' THEN 'Читали сте' WHEN 'sr-Latn' THEN 'Čitali ste' ELSE 'Recently Read' END
        ELSE CASE l.sef WHEN 'ru' THEN 'Обсуждаемое' WHEN 'sr' THEN 'Најкоментарисаније' WHEN 'sr-Latn' THEN 'Najkomentarisanije' ELSE 'Most Discussed' END
      END
    FROM ${p}position_modules m
    CROSS JOIN ${p}languages l
    ON CONFLICT (module_id, language_id) DO NOTHING;
  `);
};

exports.down = (pgm) => {
  const p = env.db.prefix;
  pgm.sql(`
    DROP TABLE IF EXISTS ${p}position_module_translations CASCADE;
    DROP TABLE IF EXISTS ${p}position_modules CASCADE;
  `);
};
