#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const scope = args[0] || 'all';
const isUnit = args.includes('--unit');
const isIntegration = args.includes('--integration');

function findTestFiles(dir, result = []) {
  if (!fs.existsSync(dir)) return result;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      findTestFiles(fullPath, result);
    } else if (entry.isFile() && entry.name.endsWith('.test.js')) {
      if (isUnit && !fullPath.includes(`${path.sep}unit${path.sep}`)) continue;
      if (isIntegration && !fullPath.includes(`${path.sep}integration${path.sep}`)) continue;
      result.push(fullPath);
    }
  }
  return result;
}

let testFiles = [];

if (scope === 'core') {
  testFiles = findTestFiles(path.join(ROOT, 'core', 'tests'));
} else if (scope === 'module') {
  const moduleName = args[1];
  if (!moduleName || moduleName.startsWith('--')) {
    console.error('Usage: npm run test:module -- <moduleName>');
    process.exit(1);
  }
  testFiles = findTestFiles(path.join(ROOT, 'modules', moduleName, 'tests'));
} else if (scope === 'modularity') {
  const modTest = path.join(ROOT, 'core', 'tests', 'modularity.test.js');
  if (fs.existsSync(modTest)) testFiles.push(modTest);
} else {
  testFiles = [
    ...findTestFiles(path.join(ROOT, 'core', 'tests')),
    ...findTestFiles(path.join(ROOT, 'modules')),
    ...findTestFiles(path.join(ROOT, 'tests'))
  ];
}

if (testFiles.length === 0) {
  console.log(`No test files found for scope: "${scope}"`);
  process.exit(0);
}

const res = spawnSync(process.execPath, ['--test', ...testFiles], {
  stdio: 'inherit',
  cwd: ROOT
});

process.exit(res.status ?? 1);
