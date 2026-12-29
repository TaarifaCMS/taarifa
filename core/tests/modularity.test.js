const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const CORE_DIR = path.join(ROOT, 'core');
const MODULES_DIR = path.join(ROOT, 'modules');

function collectJsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'tests' || entry.name === 'node_modules') continue;
      collectJsFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      out.push(full);
    }
  }
  return out;
}

describe('Architecture & Modularity Guard', () => {
  it('core/ must never import directly from modules/', () => {
    const coreFiles = collectJsFiles(CORE_DIR);
    const violations = [];

    for (const file of coreFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(ROOT, file).replace(/\\/g, '/');
      if (/require\s*\(\s*['"][^'"]*\/modules\/[^'"]*['"]\s*\)/.test(content)) {
        violations.push(rel);
      }
    }

    assert.deepEqual(violations, [], `Forbidden direct imports from modules/ in core/: ${violations.join(', ')}`);
  });

  it('modules/ must never import directly from sibling modules/', () => {
    if (!fs.existsSync(MODULES_DIR)) return;
    const modules = fs.readdirSync(MODULES_DIR, { withFileTypes: true }).filter((d) => d.isDirectory());
    const violations = [];

    for (const mod of modules) {
      const modRoot = path.join(MODULES_DIR, mod.name);
      const modFiles = collectJsFiles(modRoot);
      for (const file of modFiles) {
        const content = fs.readFileSync(file, 'utf8');
        const rel = path.relative(ROOT, file).replace(/\\/g, '/');
        const reqRegex = /require\s*\(\s*['"](\.[^'"]+)['"]\s*\)/g;
        let match;
        while ((match = reqRegex.exec(content)) !== null) {
          const target = path.resolve(path.dirname(file), match[1]);
          if (target.startsWith(MODULES_DIR + path.sep) && !target.startsWith(modRoot + path.sep)) {
            violations.push(`${rel} -> ${match[1]}`);
          }
        }
      }
    }

    assert.deepEqual(violations, [], `Forbidden cross-module imports: ${violations.join('; ')}`);
  });
});
