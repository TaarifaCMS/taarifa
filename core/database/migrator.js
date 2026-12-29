const fs = require('fs');
const path = require('path');
const { runner } = require('node-pg-migrate');
const env = require('../server/env');
const { discoverModules } = require('../module-loader');

const ROOT_DIR = path.resolve(__dirname, '../..');
const CORE_MIGRATIONS_DIR = path.join(__dirname, 'migrations');

function getDbUrl() {
  return {
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.database
  };
}

async function runCoreMigrations(direction = 'up', count = Infinity) {
  if (!fs.existsSync(CORE_MIGRATIONS_DIR)) return;
  await runner({
    databaseUrl: getDbUrl(),
    dir: CORE_MIGRATIONS_DIR,
    direction,
    migrationsTable: `${env.db.prefix}migrations_core`,
    count,
    log: (msg) => console.log(`[Migration:core] ${msg}`)
  });
}

async function runAllModuleMigrations(direction = 'up', count = Infinity) {
  const modules = discoverModules(path.join(ROOT_DIR, 'modules'));
  const ordered = direction === 'down' ? [...modules].reverse() : modules;

  for (const mod of ordered) {
    const modMigDir = path.join(mod.path, 'migrations');
    if (!fs.existsSync(modMigDir)) continue;
    const files = fs.readdirSync(modMigDir).filter((f) => f.endsWith('.js'));
    if (files.length === 0) continue;

    await runner({
      databaseUrl: getDbUrl(),
      dir: modMigDir,
      direction,
      migrationsTable: `${env.db.prefix}migrations_${mod.name.replace(/[^a-z0-9_]/gi, '_')}`,
      count,
      log: (msg) => console.log(`[Migration:${mod.name}] ${msg}`)
    });
  }
}

async function migrateUp() {
  await runCoreMigrations('up', Infinity);
  await runAllModuleMigrations('up', Infinity);
}

async function migrateDown(steps = 1) {
  await runAllModuleMigrations('down', steps);
  await runCoreMigrations('down', steps);
}

module.exports = {
  runCoreMigrations,
  runAllModuleMigrations,
  migrateUp,
  migrateDown
};
