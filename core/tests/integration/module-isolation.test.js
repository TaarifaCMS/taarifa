const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { discoverModules } = require('../../module-loader');
const { createApp } = require('../../server/app');

describe('Module Isolation & Contract Verification (Stage 5)', () => {
  const modulesDir = path.join(process.cwd(), 'modules');
  const allModules = discoverModules(modulesDir);

  it('discovers all 13 migrated modules cleanly', () => {
    const names = allModules.map((m) => m.name).sort();
    assert.deepEqual(names, [
      'ai-seo',
      'ai-translator',
      'articles',
      'banners',
      'comments',
      'configurator',
      'extensions',
      'issues',
      'menus',
      'polls',
      'stats',
      'system-logs',
      'trash'
    ]);
  });

  it('boots cleanly when any single module is excluded (zero hard coupling)', async () => {
    for (const target of allModules) {
      const created = await createApp({
        modulesDir,
        excludeModules: [target.name]
      });
      const app = created?.app || created;
      const ctx = created?.context || app?.locals?.context;
      assert.equal(typeof app, 'function', `App failed to boot when module "${target.name}" was removed`);
      assert.ok(ctx, 'App context must be initialized');
      assert.ok(Array.isArray(ctx.loadedModules), 'loadedModules must be an array');
      assert.equal(
        ctx.loadedModules.some((m) => m.name === target.name),
        false,
        `Module "${target.name}" must be excluded`
      );
    }
  });
});
