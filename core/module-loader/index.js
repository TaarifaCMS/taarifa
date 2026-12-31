const fs = require('fs');
const path = require('path');
const express = require('express');
const { registerAdminMenuItems } = require('./adminMenu');
const { registerModuleLocalesDir } = require('../i18n/loader');
const { NotFoundError } = require('../server/AppError');

const DEFAULT_MODULES_DIR = path.resolve(__dirname, '../../modules');

function discoverModules(modulesDir = DEFAULT_MODULES_DIR, options = {}) {
  if (!fs.existsSync(modulesDir)) return [];
  const excluded = new Set(
    (Array.isArray(options.excludeModules) ? options.excludeModules : [])
      .map((n) => String(n || '').trim().toLowerCase())
      .filter(Boolean)
  );

  const entries = fs.readdirSync(modulesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b));

  const discovered = [];
  for (const dirName of entries) {
    const modPath = path.join(modulesDir, dirName);
    const manifestPath = path.join(modPath, 'module.json');
    if (!fs.existsSync(manifestPath)) continue;

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (manifest.enabled === false) continue;

    const name = String(manifest.name || dirName).trim().toLowerCase();
    if (excluded.has(name) || excluded.has(dirName.toLowerCase())) continue;
    discovered.push({
      name,
      dirName,
      path: modPath,
      manifest,
      requires: Array.isArray(manifest.requires) ? manifest.requires : [],
      order: Number.isFinite(Number(manifest.order)) ? Number(manifest.order) : 100
    });
  }

  discovered.sort((a, b) => (a.order - b.order) || a.name.localeCompare(b.name));
  const resolved = [];
  const resolvedNames = new Set();
  const pending = [...discovered];

  let progress = true;
  while (pending.length > 0 && progress) {
    progress = false;
    for (let i = 0; i < pending.length; i++) {
      const mod = pending[i];
      const depsMet = mod.requires.every((dep) => resolvedNames.has(dep));
      if (depsMet) {
        resolved.push(mod);
        resolvedNames.add(mod.name);
        pending.splice(i, 1);
        i--;
        progress = true;
      }
    }
  }

  for (const unresolved of pending) {
    const missing = unresolved.requires.filter((dep) => !resolvedNames.has(dep));
    console.warn(`[ModuleLoader] Skipping module "${unresolved.name}": missing required dependencies [${missing.join(', ')}]`);
  }

  return resolved;
}

function isModuleActiveInConfig(mod, siteConfig = {}) {
  const flag = mod.manifest.featureFlag;
  if (!flag) return true;
  return String(siteConfig[flag] ?? '1') !== '0';
}

function createModuleGuard(mod) {
  const prefixes = Array.isArray(mod.manifest.routePrefixes) ? mod.manifest.routePrefixes : [`/${mod.name}`];
  return (req, res, next) => {
    const matches = prefixes.some((p) => req.path === p || req.path.startsWith(`${p}/`) || (p === '/' && req.path === '/'));
    if (!matches) return next();

    const cfg = res.locals?.siteConfig || {};
    if (!isModuleActiveInConfig(mod, cfg)) {
      return next(new NotFoundError({ code: 'module_disabled' }));
    }
    next();
  };
}

function loadAndMountModules({ app, adminRouter, publicRouter, context, modulesDir = DEFAULT_MODULES_DIR, excludeModules = [] }) {
  const modules = discoverModules(modulesDir, { excludeModules });
  const loaded = [];

  for (const mod of modules) {
    try {
      const localesDir = path.join(mod.path, 'locales');
      if (fs.existsSync(localesDir)) {
        registerModuleLocalesDir(localesDir);
      }

      if (Array.isArray(mod.manifest.adminMenu)) {
        registerAdminMenuItems(
          mod.manifest.adminMenu.map((item) => ({
            ...item,
            moduleName: mod.name,
            featureFlag: item.featureFlag || mod.manifest.featureFlag || null
          }))
        );
      }

      const publicDir = path.join(mod.path, 'public');
      if (fs.existsSync(publicDir)) {
        app.use(`/modules/${mod.name}`, express.static(publicDir, { redirect: false }));
      }

      const entryFile = path.join(mod.path, 'index.js');
      if (fs.existsSync(entryFile)) {
        const modExports = require(entryFile);
        if (typeof modExports.init === 'function') {
          modExports.init(app, context);
        }
        const guard = createModuleGuard(mod);
        if (modExports.adminRouter && adminRouter) {
          adminRouter.use(guard, modExports.adminRouter);
        }
        if (modExports.publicRouter && publicRouter) {
          publicRouter.use(guard, modExports.publicRouter);
        }
      }

      loaded.push(mod);
    } catch (err) {
      console.error(`[ModuleLoader] Failed to initialize module "${mod.name}":`, err);
    }
  }

  context.loadedModules = loaded;
  return loaded;
}

module.exports = {
  DEFAULT_MODULES_DIR,
  discoverModules,
  isModuleActiveInConfig,
  loadAndMountModules
};
