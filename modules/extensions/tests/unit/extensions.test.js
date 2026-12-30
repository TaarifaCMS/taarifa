const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const AdmZip = require('adm-zip');
const extService = require('../../extensions.service');

describe('Extensions Store & Manager Unit Tests', () => {
  it('parses Markdown catalog tables and GitHub folder targets', () => {
    const md = [
      '# Taarifa Extensions',
      '| name | type | version | title | description | source |',
      '| :--- | :--- | :--- | :--- | :--- | :--- |',
      '| redirects | module | 1.1.0 | Redirects | 301 & 404 monitor | github:TaarifaCMS/taarifa-extensions/modules/redirects |',
      '| clean-dark | theme | 1.0.0 | Clean Dark | Dark news theme | github:TaarifaCMS/taarifa-extensions@main/themes/clean-dark |'
    ].join('\n');

    const parsed = extService.parseMarkdownCatalog(md);
    assert.equal(parsed.items.length, 2);
    assert.equal(parsed.items[0].name, 'redirects');
    assert.equal(parsed.items[0].version, '1.1.0');
    assert.equal(parsed.items[1].type, 'theme');

    const gh = extService.parseGithubFolderTarget('github:TaarifaCMS/taarifa-extensions/modules/redirects');
    assert.deepEqual(gh, {
      owner: 'TaarifaCMS',
      repo: 'taarifa-extensions',
      branch: 'main',
      subpath: 'modules/redirects'
    });

    assert.equal(
      extService.normalizeRegistryRawUrl('github:TaarifaCMS/taarifa-extensions/CATALOG.md'),
      "https://raw.githubusercontent.com/TaarifaCMS/taarifa-extensions/main/CATALOG.md"
    );
  });

  it('installs module from valid ZIP archive and blocks Zip Slip paths', () => {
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
