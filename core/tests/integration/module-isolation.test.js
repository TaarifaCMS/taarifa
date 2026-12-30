const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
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

  it('boots cleanly when any single module folder is removed (zero hard coupling)', async () => {
    for (const target of allModules) {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'taarifa-mod-'));
      try {
        for (const mod of allModules) {
          if (mod.name === target.name) continue;
          fs.symlinkSync(path.join(modulesDir, mod.name), path.join(tmpDir, mod.name), 'junction');
        }
        const created = await createApp({ modulesDir: tmpDir });
        const app = created?.app || created;
        const ctx = created?.context || app?.locals?.context;
        assert.equal(typeof app, 'function', `App failed to boot when module "${target.name}" was removed`);
        assert.ok(ctx, 'App context must be initialized');
        if (ctx.modules instanceof Map) {
          assert.equal(ctx.modules.has(target.name), false);
        }
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    }
  });
});
