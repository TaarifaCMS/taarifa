const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const AdmZip = require('adm-zip');
const extService = require('../../extensions.service');

describe('Extensions Store & Manager Unit Tests', () => {
  it('compares semantic versions accurately', () => {
    assert.equal(extService.compareSemver('1.2.0', '1.1.9'), 1);
    assert.equal(extService.compareSemver('1.0.0', '1.0.0'), 0);
    assert.equal(extService.compareSemver('0.9.5', '1.0.0'), -1);
  });

  it('installs module and theme from valid ZIP archives and blocks Zip Slip paths', () => {
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'taarifa-ext-test-'));
    const modRoot = path.join(tmpBase, 'modules');
    const themeRoot = path.join(tmpBase, 'themes');

    try {
      const modZip = new AdmZip();
      modZip.addFile('sample-mod/module.json', Buffer.from(JSON.stringify({ name: 'sample-mod', version: '1.2.3' })));
      modZip.addFile('sample-mod/index.js', Buffer.from('module.exports = { init() {} };'));

      const installedMod = extService.installFromZipBuffer(modZip.toBuffer(), {
        modulesRoot: modRoot,
        themesRoot: themeRoot
      });
      assert.equal(installedMod.type, 'module');
      assert.equal(installedMod.name, 'sample-mod');
      assert.equal(installedMod.version, '1.2.3');
      assert.ok(fs.existsSync(path.join(modRoot, 'sample-mod', 'module.json')));

      const toggled = extService.toggleModuleEnabled('sample-mod', false, modRoot);
      assert.equal(toggled.enabled, false);

      const evilZip = new AdmZip();
      evilZip.addFile('../evil.txt', Buffer.from('malicious'));
      assert.throws(() => {
        extService.installFromZipBuffer(evilZip.toBuffer(), { modulesRoot: modRoot, themesRoot: themeRoot });
      });
    } finally {
      fs.rmSync(tmpBase, { recursive: true, force: true });
    }
  });
});
