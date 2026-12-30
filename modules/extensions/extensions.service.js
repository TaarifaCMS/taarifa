const fs = require('fs');
const path = require('path');
const os = require('os');
const AdmZip = require('adm-zip');
const settingsService = require('../../core/settings');
const { BadRequestError, ForbiddenError, NotFoundError, ConflictError } = require('../../core/server/AppError');

const DEFAULT_MODULES_ROOT = path.resolve(process.cwd(), 'modules');
const DEFAULT_THEMES_ROOT = path.resolve(process.cwd(), 'themes');
const BUILTIN_CATALOG_PATH = path.join(__dirname, 'catalog.default.json');
const SAFE_NAME_RE = /^[a-zA-Z0-9_-]+$/;
const PROTECTED_MODULES = new Set(['extensions']);
const PROTECTED_THEMES = new Set(['default']);

function assertSafeExtensionName(name) {
  const clean = String(name || '').trim();
  if (!clean || !SAFE_NAME_RE.test(clean)) {
    throw new BadRequestError({ code: 'ext_invalid_name' });
  }
  return clean;
}

function compareSemver(a = '0.0.0', b = '0.0.0') {
  const pa = String(a).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

function listInstalledModules(modulesRoot = DEFAULT_MODULES_ROOT) {
  if (!fs.existsSync(modulesRoot)) return [];
  return fs.readdirSync(modulesRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && SAFE_NAME_RE.test(d.name))
    .map((d) => {
      const modDir = path.join(modulesRoot, d.name);
      const manifestPath = path.join(modDir, 'module.json');
      if (!fs.existsSync(manifestPath)) return null;
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        const migDir = path.join(modDir, 'migrations');
        const hasMigrations = fs.existsSync(migDir) && fs.readdirSync(migDir).some((f) => f.endsWith('.js'));
        return {
          name: String(manifest.name || d.name).trim(),
          dirName: d.name,
          version: String(manifest.version || '1.0.0'),
          enabled: manifest.enabled !== false,
          order: Number.isFinite(Number(manifest.order)) ? Number(manifest.order) : 100,
          requires: Array.isArray(manifest.requires) ? manifest.requires : [],
          hasMigrations,
          protected: PROTECTED_MODULES.has(d.name)
        };
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => (a.order - b.order) || a.name.localeCompare(b.name));
}

function listInstalledThemes(themesRoot = DEFAULT_THEMES_ROOT, activeTheme = 'default') {
  if (!fs.existsSync(themesRoot)) return [];
  return fs.readdirSync(themesRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && SAFE_NAME_RE.test(d.name))
    .map((d) => {
      const cfgPath = path.join(themesRoot, d.name, 'theme.json');
      let meta = {};
      if (fs.existsSync(cfgPath)) {
        try {
          meta = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
        } catch {}
      }
      return {
        name: d.name,
        title: String(meta.title || d.name),
        version: String(meta.version || '1.0.0'),
        author: String(meta.author || ''),
        description: String(meta.description || ''),
        isActive: d.name === activeTheme,
        protected: PROTECTED_THEMES.has(d.name) || d.name === activeTheme
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function getRegistryUrl() {
  const cfg = await settingsService.getSettings();
  return String(cfg.extensions_registry_url || '').trim();
}

async function setRegistryUrl(url) {
  const clean = String(url || '').trim();
  if (clean && !/^https?:\/\//i.test(clean)) {
    throw new BadRequestError({ code: 'ext_invalid_registry_url' });
  }
  await settingsService.updateSettings({ extensions_registry_url: clean });
  return { registry_url: clean };
}

async function fetchCatalog({ modulesRoot = DEFAULT_MODULES_ROOT, themesRoot = DEFAULT_THEMES_ROOT } = {}) {
  const registryUrl = await getRegistryUrl();
  let rawCatalog = JSON.parse(fs.readFileSync(BUILTIN_CATALOG_PATH, 'utf8'));
  let source = 'builtin';
  let fetchError = null;

  if (registryUrl) {
    try {
      const opts = {};
      if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
        opts.signal = AbortSignal.timeout(15_000);
      }
      const res = await fetch(registryUrl, opts);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const remote = await res.json();
      if (remote && Array.isArray(remote.items)) {
        rawCatalog = remote;
        source = 'remote';
      }
    } catch (err) {
      fetchError = err.message;
    }
  }

  const cfg = await settingsService.getSettings().catch(() => ({}));
  const installedMods = new Map(listInstalledModules(modulesRoot).map((m) => [m.name, m]));
  const installedThemes = new Map(listInstalledThemes(themesRoot, cfg.active_theme || 'default').map((t) => [t.name, t]));

  const items = (rawCatalog.items || []).map((item) => {
    const type = item.type === 'theme' ? 'theme' : 'module';
    const name = String(item.name || item.id || '').trim();
    const installed = type === 'theme' ? installedThemes.get(name) : installedMods.get(name);
    let status = 'available';
    if (installed) {
      status = compareSemver(item.version, installed.version) > 0 ? 'update_available' : 'installed';
    }
    return {
      id: String(item.id || name),
      type,
      name,
      title: String(item.title || name),
      version: String(item.version || '1.0.0'),
      category: String(item.category || ''),
      author: String(item.author || ''),
      description: String(item.description || ''),
      downloadUrl: String(item.downloadUrl || ''),
      installedVersion: installed ? installed.version : null,
      status
    };
  });

  return {
    source,
    registryUrl,
    fetchError,
    updatedAt: rawCatalog.updatedAt || null,
    items
  };
}

function installFromZipBuffer(zipBuffer, { overwrite = false, modulesRoot = DEFAULT_MODULES_ROOT, themesRoot = DEFAULT_THEMES_ROOT } = {}) {
  if (!zipBuffer || !Buffer.isBuffer(zipBuffer) || zipBuffer.length === 0) {
    throw new BadRequestError({ code: 'ext_zip_empty' });
  }

  const zip = new AdmZip(zipBuffer);
  const entries = zip.getEntries();
  if (!entries.length) {
    throw new BadRequestError({ code: 'ext_zip_empty' });
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'taarifa-ext-'));
  try {
    for (const entry of entries) {
      const resolved = path.resolve(tmpDir, entry.entryName);
      if (!resolved.startsWith(tmpDir + path.sep) && resolved !== tmpDir) {
        throw new BadRequestError({ code: 'ext_zip_unsafe_path' });
      }
    }

    zip.extractAllTo(tmpDir, true);

    let packageRoot = tmpDir;
    const topEntries = fs.readdirSync(tmpDir).filter((n) => n !== '__MACOSX' && !n.startsWith('.'));
    if (topEntries.length === 1 && fs.statSync(path.join(tmpDir, topEntries[0])).isDirectory()) {
      packageRoot = path.join(tmpDir, topEntries[0]);
    }

    const modManifestPath = path.join(packageRoot, 'module.json');
    const themeManifestPath = path.join(packageRoot, 'theme.json');

    let extType = null;
    let manifest = null;

    if (fs.existsSync(modManifestPath)) {
      extType = 'module';
      manifest = JSON.parse(fs.readFileSync(modManifestPath, 'utf8'));
    } else if (fs.existsSync(themeManifestPath)) {
      extType = 'theme';
      manifest = JSON.parse(fs.readFileSync(themeManifestPath, 'utf8'));
    } else {
      throw new BadRequestError({ code: 'ext_manifest_missing' });
    }

    const extName = assertSafeExtensionName(manifest.name || path.basename(packageRoot));
    const baseRoot = extType === 'module' ? modulesRoot : themesRoot;
    const targetDir = path.join(baseRoot, extName);

    if (fs.existsSync(targetDir) && !overwrite) {
      throw new ConflictError({ code: 'ext_already_exists', params: { name: extName } });
    }

    fs.mkdirSync(baseRoot, { recursive: true });
    if (fs.existsSync(targetDir)) {
      fs.rmSync(targetDir, { recursive: true, force: true });
    }
    fs.cpSync(packageRoot, targetDir, { recursive: true });

    const migDir = path.join(targetDir, 'migrations');
    const hasMigrations = extType === 'module' && fs.existsSync(migDir) && fs.readdirSync(migDir).some((f) => f.endsWith('.js'));

    return {
      type: extType,
      name: extName,
      version: String(manifest.version || '1.0.0'),
      hasMigrations,
      restartRequired: extType === 'module'
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function installFromRemoteUrl(downloadUrl, options = {}) {
  const cleanUrl = String(downloadUrl || '').trim();
  if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
    throw new BadRequestError({ code: 'ext_invalid_download_url' });
  }

  const fetchOpts = {};
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    fetchOpts.signal = AbortSignal.timeout(30_000);
  }
  const res = await fetch(cleanUrl, fetchOpts);
  if (!res.ok) {
    throw new BadRequestError({ code: 'ext_download_failed', params: { status: res.status } });
  }
  const arrBuf = await res.arrayBuffer();
  return installFromZipBuffer(Buffer.from(arrBuf), options);
}

function toggleModuleEnabled(name, enabled, modulesRoot = DEFAULT_MODULES_ROOT) {
  const cleanName = assertSafeExtensionName(name);
  if (PROTECTED_MODULES.has(cleanName) && !enabled) {
    throw new ForbiddenError({ code: 'ext_protected_module' });
  }
  const manifestPath = path.join(modulesRoot, cleanName, 'module.json');
  if (!fs.existsSync(manifestPath)) {
    throw new NotFoundError({ code: 'ext_not_found' });
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.enabled = Boolean(enabled);
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return { name: cleanName, enabled: manifest.enabled, restartRequired: true };
}

function uninstallModule(name, modulesRoot = DEFAULT_MODULES_ROOT) {
  const cleanName = assertSafeExtensionName(name);
  if (PROTECTED_MODULES.has(cleanName)) {
    throw new ForbiddenError({ code: 'ext_protected_module' });
  }
  const modDir = path.join(modulesRoot, cleanName);
  if (!fs.existsSync(modDir)) {
    throw new NotFoundError({ code: 'ext_not_found' });
  }
  fs.rmSync(modDir, { recursive: true, force: true });
  return { deleted: true, name: cleanName, restartRequired: true };
}

async function uninstallTheme(name, themesRoot = DEFAULT_THEMES_ROOT) {
  const cleanName = assertSafeExtensionName(name);
  const cfg = await settingsService.getSettings().catch(() => ({}));
  if (PROTECTED_THEMES.has(cleanName) || cleanName === (cfg.active_theme || 'default')) {
    throw new ForbiddenError({ code: 'ext_protected_theme' });
  }
  const themeDir = path.join(themesRoot, cleanName);
  if (!fs.existsSync(themeDir)) {
    throw new NotFoundError({ code: 'ext_not_found' });
  }
  fs.rmSync(themeDir, { recursive: true, force: true });
  return { deleted: true, name: cleanName };
}

module.exports = {
  compareSemver,
  listInstalledModules,
  listInstalledThemes,
  getRegistryUrl,
  setRegistryUrl,
  fetchCatalog,
  installFromZipBuffer,
  installFromRemoteUrl,
  toggleModuleEnabled,
  uninstallModule,
  uninstallTheme
};
