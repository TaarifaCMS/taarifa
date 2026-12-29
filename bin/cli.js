#!/usr/bin/env node
const path = require('path');
const bcrypt = require('bcryptjs');
const { runner } = require('node-pg-migrate');
const env = require('../core/server/env');
const db = require('../core/database/pool');
const { seedBase } = require('../core/database/seeds/base.seed');

const command = process.argv[2];
const args = process.argv.slice(3);

async function runMigrations(direction = 'up', count = Infinity) {
  await runner({
    databaseUrl: {
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      database: env.db.database
    },
    dir: path.join(__dirname, '../core/database/migrations'),
    direction,
    migrationsTable: `${env.db.prefix}migrations_core`,
    count,
    log: (msg) => console.log(`[Migration] ${msg}`)
  });
}

async function resetDatabase() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Command db:reset is blocked in NODE_ENV=production!');
  }

  const p = db.prefix;
  console.log(`[Taarifa CLI] Dropping all tables with prefix "${p}"...`);

  const { rows } = await db.query(
    `SELECT tablename FROM pg_tables
     WHERE schemaname = 'public' AND tablename LIKE $1`,
    [`${p.replace(/_/g, '\\_')}%`]
  );

  for (const row of rows) {
    await db.query(`DROP TABLE IF EXISTS "${row.tablename}" CASCADE`);
    console.log(`  - Dropped table ${row.tablename}`);
  }
}

async function run() {
  try {
    if (command === 'db:up') {
      console.log(`[Taarifa CLI] Applying core migrations (prefix: "${db.prefix}")...`);
      await runMigrations('up', Infinity);
      await seedBase();
      console.log('[Taarifa CLI] Core database schema and base seeds applied.');
    } else if (command === 'db:down') {
      const steps = args.includes('--all') ? Infinity : 1;
      console.log(`[Taarifa CLI] Rolling back migrations (${steps === Infinity ? 'all' : 'last'}, prefix: "${db.prefix}")...`);
      await runMigrations('down', steps);
      console.log('[Taarifa CLI] Rollback complete.');
    } else if (command === 'db:reset') {
      await resetDatabase();
      console.log(`[Taarifa CLI] Applying clean core migrations (prefix: "${db.prefix}")...`);
      await runMigrations('up', Infinity);
      await seedBase();
      console.log('[Taarifa CLI] Database reset complete.');
    } else if (command === 'admin:create') {
      const positional = args.filter((a) => !a.startsWith('--'));
      const [username, password, email] = positional;

      if (!username || !password || !email) {
        console.error('Error: username, password, and email are all required.');
        console.error('Usage: npm run cli -- admin:create <login> <password> <email> [--prefix=tf_]');
        process.exitCode = 1;
        return;
      }

      if (password.length < 8) {
        console.error('Error: password must be at least 8 characters long.');
        process.exitCode = 1;
        return;
      }

      const hash = await bcrypt.hash(password, 10);
      await db.query(
        `INSERT INTO ${db.t('users')} (name, username, email, password, role, ui_lang, block)
         VALUES ($1, $2, $3, $4, 'admin', 'en', 0)
         ON CONFLICT (username) DO UPDATE SET password = EXCLUDED.password, role = 'admin', block = 0`,
        ['Administrator', username, email, hash]
      );
      console.log(`[Taarifa CLI] Admin user "${username}" created/updated (prefix: "${db.prefix}").`);
    } else {
      console.log('Available commands:');
      console.log('  npm run cli -- db:up [--prefix=tf_]');
      console.log('  npm run cli -- db:down [--all] [--prefix=tf_]');
      console.log('  npm run cli -- db:reset [--prefix=tf_]');
      console.log('  npm run cli -- admin:create <login> <password> <email> [--prefix=tf_]');
    }
  } catch (err) {
    console.error('[Taarifa CLI] Error:', err.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}

run();
