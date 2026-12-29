const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { resolveActiveTheme, resolveModuleView, THEMES_DIR } = require('../../theme-engine/themeResolver');
const { getThemeConfig, getThemeLayoutSlots, validateThemeManifest } = require('../../theme-engine/themes.service');

describe('Theme Engine & Joomla Template Overrides', () => {
  it('resolves valid themes and safely falls back to default for missing or unsafe names', () => {
    assert.equal(resolveActiveTheme('default'), 'default');
    assert.equal(resolveActiveTheme('editorial-clean'), 'editorial-clean');
    assert.equal(resolveActiveTheme('non-existent-theme'), 'default');
    assert.equal(resolveActiveTheme('../etc/passwd'), 'default');
  });

  it('extracts distinct layout slots for default and editorial-clean themes', () => {
    const defSlots = getThemeLayoutSlots('default', 'en').map((s) => s.value);
    const edSlots = getThemeLayoutSlots('editorial-clean', 'en').map((s) => s.value);

    assert.ok(defSlots.includes('left'));
    assert.ok(defSlots.includes('right'));
    assert.ok(defSlots.includes('center_top'));
    assert.equal(edSlots.includes('left'), false);
    assert.ok(edSlots.includes('right'));
  });

  it('supports Joomla-style module view overrides inside active theme', () => {
    const defaultView = resolveModuleView('default', 'articles', 'public/article');
    assert.ok(defaultView.includes('modules'));

    const overrideDir = path.join(THEMES_DIR, 'editorial-clean', 'modules', 'articles', 'public');
    const overrideFile = path.join(overrideDir, 'article.ejs');
    fs.mkdirSync(overrideDir, { recursive: true });
    fs.writeFileSync(overrideFile, '<!-- theme override -->', 'utf8');
    try {
      const overriddenView = resolveModuleView('editorial-clean', 'articles', 'public/article');
      assert.equal(overriddenView, overrideFile);
    } finally {
      fs.rmSync(path.join(THEMES_DIR, 'editorial-clean', 'modules'), { recursive: true, force: true });
    }
  });

  it('validates theme.json manifest structure', () => {
    assert.equal(validateThemeManifest(getThemeConfig('editorial-clean')), true);
    assert.throws(() => validateThemeManifest(null), /theme_invalid_manifest/);
  });
});
