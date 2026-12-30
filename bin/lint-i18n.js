#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const { getDictionary } = require('../core/i18n/loader');
const SUPPORTED_LOCALES = ['en', 'ru', 'sr', 'sr-Latn'];

const ROOT = path.resolve(__dirname, '..');

function flattenKeys(obj, prefix = '', out = new Set()) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      flattenKeys(v, next, out);
    } else {
      out.add(next);
    }
  }
  return out;
}

let hasErrors = false;

for (const lang of SUPPORTED_LOCALES) {
  try {
    getDictionary(lang);
  } catch (err) {
    console.error(`[i18n] Failed loading "${lang}": ${err.message}`);
    hasErrors = true;
  }
}

const modulesDir = path.join(ROOT, 'modules');
if (fs.existsSync(modulesDir)) {
  for (const entry of fs.readdirSync(modulesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const locDir = path.join(modulesDir, entry.name, 'locales');
    if (!fs.existsSync(locDir)) continue;

    const baseFile = path.join(locDir, 'en.json');
    if (!fs.existsSync(baseFile)) continue;
    const baseKeys = flattenKeys(JSON.parse(fs.readFileSync(baseFile, 'utf8')));

    for (const lang of SUPPORTED_LOCALES) {
      if (lang === 'en') continue;
      const targetFile = path.join(locDir, `${lang}.json`);
      if (!fs.existsSync(targetFile)) {
        console.error(`[i18n] Missing locale file: modules/${entry.name}/locales/${lang}.json`);
        hasErrors = true;
        continue;
      }
      const targetKeys = flattenKeys(JSON.parse(fs.readFileSync(targetFile, 'utf8')));
      for (const k of baseKeys) {
        if (!targetKeys.has(k)) {
          console.error(`[i18n] Missing key "${k}" in modules/${entry.name}/locales/${lang}.json`);
          hasErrors = true;
        }
      }
      for (const k of targetKeys) {
        if (!baseKeys.has(k)) {
          console.error(`[i18n] Extra key "${k}" in modules/${entry.name}/locales/${lang}.json`);
          hasErrors = true;
        }
      }
    }
  }
}

if (hasErrors) {
  process.exit(1);
}

console.log('[i18n] All 4 locales in core and modules are valid and synchronized.');
