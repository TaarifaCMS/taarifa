const fs = require('fs');
const path = require('path');

const SEED_ROOT = '/app/.builtin-seed';
const APP_ROOT = '/app';

function copyDirRecursive(src, dest, { preserveFiles = [] } = {}) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const relPath = entry.name;
    const srcPath = path.join(src, relPath);
    const destPath = path.join(dest, relPath);

    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath, {
        preserveFiles: preserveFiles
          .filter((p) => p.startsWith(relPath + '/'))
          .map((p) => p.slice(relPath.length + 1))
      });
    } else if (entry.isFile()) {
      if (preserveFiles.includes(relPath) && fs.existsSync(destPath)) {
        continue;
      }
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function syncCategory(kind, preserveFiles = []) {
  const seedDir = path.join(SEED_ROOT, kind);
  const targetDir = path.join(APP_ROOT, kind);
  if (!fs.existsSync(seedDir)) return;
  fs.mkdirSync(targetDir, { recursive: true });

  for (const entry of fs.readdirSync(seedDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    copyDirRecursive(path.join(seedDir, entry.name), path.join(targetDir, entry.name), { preserveFiles });
  }
}

syncCategory('modules', []);
syncCategory('themes', ['assets/css/custom.css']);
console.log('[Docker] Built-in modules and themes synchronized (custom.css and 3rd-party extensions preserved).');
