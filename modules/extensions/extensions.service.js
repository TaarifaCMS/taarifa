const fs = require("fs");
const path = require("path");
const os = require("os");
const AdmZip = require("adm-zip");
const settingsService = require("../../core/settings");
const { BadRequestError, ForbiddenError, NotFoundError, ConflictError } = require("../../core/server/AppError");

const DEFAULT_MODULES_ROOT = path.resolve(process.cwd(), "modules");
const DEFAULT_THEMES_ROOT = path.resolve(process.cwd(), "themes");
const BUILTIN_CATALOG_PATH = path.join(__dirname, "catalog.default.json");
const SAFE_NAME_RE = /^[a-zA-Z0-9_-]+$/;
const PROTECTED_MODULES = new Set(["extensions"]);
const PROTECTED_THEMES = new Set(["default"]);
const IGNORED_ROOT_FILES = new Set(["readme.md", "license", "license.md", ".gitignore", ".npmrc", "package-lock.json"]);
const DEFAULT_REGISTRY_URL = "github:TaarifaCMS/taarifa-extensions/CATALOG.md";
const RAW_BASE = "https://raw.githubusercontent.com/";
const API_BASE = "https://api.github.com/repos/";

let catalogCache = { key: "", expiresAt: 0, data: null };

function invalidateCatalogCache() {
  catalogCache = { key: "", expiresAt: 0, data: null };
}

const BUILTIN_MODULES = new Set([
  "ai-seo", "ai-translator", "articles", "banners", "categories",
  "comments", "configurator", "extensions", "issues", "logs",
  "media", "menus", "polls", "stats", "trash", "users"
]);
const BUILTIN_THEMES = new Set(["default", "editorial-clean"]);

function addExtensionToGitExclude(type, name) {
  if (type === "theme" && BUILTIN_THEMES.has(name)) return;
  if (type !== "theme" && BUILTIN_MODULES.has(name)) return;

  const gitDir = path.join(__dirname, "..", "..", ".git");
  if (!fs.existsSync(gitDir)) return;
  const excludePath = path.join(gitDir, "info", "exclude");
  const entry = type === "theme" ? `themes/${name}/` : `modules/${name}/`;
  try {
    let content = fs.existsSync(excludePath) ? fs.readFileSync(excludePath, "utf8") : "";
    const lines = content.split(/\r?\n/).map((l) => l.trim());
    if (!lines.includes(entry)) {
      const prefix = content.length > 0 && !content.endsWith("\n") ? "\n" : "";
      fs.writeFileSync(excludePath, `${content}${prefix}${entry}\n`, "utf8");
    }
  } catch {}
}

function removeExtensionFromGitExclude(type, name) {
  if (type === "theme" && BUILTIN_THEMES.has(name)) return;
  if (type !== "theme" && BUILTIN_MODULES.has(name)) return;

  const gitDir = path.join(__dirname, "..", "..", ".git");
  if (!fs.existsSync(gitDir)) return;
  const excludePath = path.join(gitDir, "info", "exclude");
  const entry = type === "theme" ? `themes/${name}/` : `modules/${name}/`;
  try {
    if (!fs.existsSync(excludePath)) return;
    const content = fs.readFileSync(excludePath, "utf8");
    const filtered = content.split(/\r?\n/).filter((l) => l.trim() !== entry);
    fs.writeFileSync(excludePath, filtered.join("\n"), "utf8");
  } catch {}
}

function assertSafeExtensionName(name) {
  const clean = String(name || "").trim();
  if (!clean || !SAFE_NAME_RE.test(clean)) {
    throw new BadRequestError({ code: "ext_invalid_name" });
  }
  return clean;
}

function compareSemver(a = "0.0.0", b = "0.0.0") {
  const pa = String(a).replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

function normalizeRegistryRawUrl(inputUrl) {
  const clean = String(inputUrl || "").trim();
  if (!clean) return "";
  const ghBlob = clean.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/i);
  if (ghBlob) {
    return `${RAW_BASE}${ghBlob[1]}/${ghBlob[2]}/${ghBlob[3]}/${ghBlob[4]}`;
  }
  const ghShort = clean.match(/^github:([^/@]+)\/([^/@]+)(?:@([^/]+))?\/(.+)$/i);
  if (ghShort) {
    const branch = ghShort[3] || "main";
    return `${RAW_BASE}${ghShort[1]}/${ghShort[2]}/${branch}/${ghShort[4]}`;
  }
  return clean;
}

function parseGithubFolderTarget(source) {
  const clean = String(source || "").trim();
  if (/\.zip(\?.*)?$/i.test(clean)) return null;

  const shortMatch = clean.match(/^github:([^/@]+)\/([^/@]+)(?:@([^/]+))?(?:\/(.*))?$/i);
  if (shortMatch) {
    return {
      owner: shortMatch[1],
      repo: shortMatch[2],
      branch: shortMatch[3] || "main",
      subpath: String(shortMatch[4] || "").replace(/^\/+|\/+$/g, "")
    };
  }

  const treeMatch = clean.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/tree\/([^/]+)(?:\/(.*))?$/i);
  if (treeMatch) {
    return {
      owner: treeMatch[1],
      repo: treeMatch[2],
      branch: treeMatch[3],
      subpath: String(treeMatch[4] || "").replace(/^\/+|\/+$/g, "")
    };
  }

  return null;
}

function parseMarkdownCatalog(mdText) {
  const lines = String(mdText || "").split(/\r?\n/);
  const items = [];
  let headers = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line.startsWith("|") || !line.endsWith("|")) {
      if (headers && items.length > 0) break;
      continue;
    }
    const cells = line.slice(1, -1).split("|").map((c) => c.trim().replace(/^`+|`+$/g, ""));
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;

    if (!headers) {
      headers = cells.map((h) => h.toLowerCase());
      continue;
    }

    const row = {};
    headers.forEach((h, idx) => {
      row[h] = cells[idx] || "";
    });

    const name = String(row.name || row.id || "").trim();
    if (!name || !SAFE_NAME_RE.test(name)) continue;

    items.push({
      id: name,
      type: String(row.type || "module").toLowerCase() === "theme" ? "theme" : "module",
      name,
      title: row.title || name,
      version: String(row.version || "1.0.0").replace(/^v/i, ""),
      category: row.category || "",
      author: row.author || "",
      description: row.description || "",
      downloadUrl: row.source || row.downloadurl || row.url || ""
    });
  }

  return { catalogVersion: 1, items };
}

function buildGithubHeaders(cfg = {}) {
  const headers = {
    "Accept": "application/vnd.github+json",
    "User-Agent": "TaarifaCMS-Extensions"
  };
  const token = String(process.env.GITHUB_TOKEN || cfg.extensions_github_token || "").trim();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

function listInstalledModules(modulesRoot = DEFAULT_MODULES_ROOT) {
  if (!fs.existsSync(modulesRoot)) return [];
  return fs.readdirSync(modulesRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && SAFE_NAME_RE.test(d.name))
    .map((d) => {
      const modDir = path.join(modulesRoot, d.name);
      const manifestPath = path.join(modDir, "module.json");
      if (!fs.existsSync(manifestPath)) return null;
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
        const migDir = path.join(modDir, "migrations");
        const hasMigrations = fs.existsSync(migDir) && fs.readdirSync(migDir).some((f) => f.endsWith(".js"));
        return {
          name: String(manifest.name || d.name).trim(),
          dirName: d.name,
          version: String(manifest.version || "1.0.0"),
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

function listInstalledThemes(themesRoot = DEFAULT_THEMES_ROOT, activeTheme = "default") {
  if (!fs.existsSync(themesRoot)) return [];
  return fs.readdirSync(themesRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && SAFE_NAME_RE.test(d.name))
    .map((d) => {
      const cfgPath = path.join(themesRoot, d.name, "theme.json");
      let meta = {};
      if (fs.existsSync(cfgPath)) {
        try {
          meta = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
        } catch {}
      }
      return {
        name: d.name,
        title: String(meta.title || d.name),
        version: String(meta.version || "1.0.0"),
        author: String(meta.author || ""),
        description: String(meta.description || ""),
        isActive: d.name === activeTheme,
        protected: PROTECTED_THEMES.has(d.name) || d.name === activeTheme
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function getRegistryUrl() {
  const cfg = await settingsService.getSettings();
  const saved = String(cfg.extensions_registry_url || "").trim();
  return saved || DEFAULT_REGISTRY_URL;
}

async function setRegistryUrl(url) {
  const clean = String(url || "").trim() || DEFAULT_REGISTRY_URL;
  if (clean && !/^(https?:\/\/|github:)/i.test(clean)) {
    throw new BadRequestError({ code: "ext_invalid_registry_url" });
  }
  await settingsService.updateSettings({ extensions_registry_url: clean });
  invalidateCatalogCache();
  return { registry_url: clean || DEFAULT_REGISTRY_URL };
}

async function fetchCatalog({ forceRefresh = false, modulesRoot = DEFAULT_MODULES_ROOT, themesRoot = DEFAULT_THEMES_ROOT } = {}) {
  const registryUrl = await getRegistryUrl();
  const resolvedUrl = normalizeRegistryRawUrl(registryUrl);
  const cfg = await settingsService.getSettings().catch(() => ({}));
  let rawCatalog = JSON.parse(fs.readFileSync(BUILTIN_CATALOG_PATH, "utf8"));
  let source = "builtin";
  let fetchError = null;

  if (resolvedUrl) {
    if (!forceRefresh && catalogCache.data && catalogCache.key === resolvedUrl && catalogCache.expiresAt > Date.now()) {
      rawCatalog = catalogCache.data;
      source = "remote";
    } else {
      try {
        const opts = { headers: buildGithubHeaders(cfg) };
        if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
          opts.signal = AbortSignal.timeout(15_000);
        }
        const targetUrl = `${resolvedUrl}${resolvedUrl.includes("?") ? "&" : "?"}t=${Date.now()}`;
        const res = await fetch(targetUrl, opts);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const bodyText = await res.text();
        const parsed = bodyText.trim().startsWith("{")
          ? JSON.parse(bodyText)
          : parseMarkdownCatalog(bodyText);
        if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
          rawCatalog = parsed;
          source = "remote";
          catalogCache = { key: resolvedUrl, expiresAt: Date.now() + 10 * 60 * 1000, data: parsed };
        }
      } catch (err) {
        fetchError = err.message;
      }
    }
  }

  const installedMods = new Map(listInstalledModules(modulesRoot).map((m) => [m.name, m]));
  const installedThemes = new Map(listInstalledThemes(themesRoot, cfg.active_theme || "default").map((t) => [t.name, t]));

  const items = (rawCatalog.items || []).map((item) => {
    const type = item.type === "theme" ? "theme" : "module";
    const name = String(item.name || item.id || "").trim();
    const installed = type === "theme" ? installedThemes.get(name) : installedMods.get(name);
    let status = "available";
    if (installed) {
      status = compareSemver(item.version, installed.version) > 0 ? "update_available" : "installed";
    }
    return {
      id: String(item.id || name),
      type,
      name,
      title: String(item.title || name),
      version: String(item.version || "1.0.0"),
      category: String(item.category || ""),
      author: String(item.author || ""),
      description: String(item.description || ""),
      downloadUrl: String(item.downloadUrl || item.source || ""),
      installedVersion: installed ? installed.version : null,
      status
    };
  });

  return { source, registryUrl, fetchError, updatedAt: rawCatalog.updatedAt || null, items };
}

function finalizeExtractedDirectory(packageRoot, { overwrite = false, modulesRoot = DEFAULT_MODULES_ROOT, themesRoot = DEFAULT_THEMES_ROOT } = {}) {
  const modManifestPath = path.join(packageRoot, "module.json");
  const themeManifestPath = path.join(packageRoot, "theme.json");

  let extType = null;
  let manifest = null;

  if (fs.existsSync(modManifestPath)) {
    extType = "module";
    manifest = JSON.parse(fs.readFileSync(modManifestPath, "utf8"));
  } else if (fs.existsSync(themeManifestPath)) {
    extType = "theme";
    manifest = JSON.parse(fs.readFileSync(themeManifestPath, "utf8"));
  } else {
    throw new BadRequestError({ code: "ext_manifest_missing" });
  }

  const extName = assertSafeExtensionName(manifest.name || path.basename(packageRoot));
  const baseRoot = extType === "module" ? modulesRoot : themesRoot;
  const targetDir = path.join(baseRoot, extName);

  if (fs.existsSync(targetDir) && !overwrite) {
    throw new ConflictError({ code: "ext_already_exists", params: { name: extName } });
  }

  fs.mkdirSync(baseRoot, { recursive: true });
  if (fs.existsSync(targetDir)) {
    fs.rmSync(targetDir, { recursive: true, force: true });
  }
  fs.cpSync(packageRoot, targetDir, { recursive: true });

  const migDir = path.join(targetDir, "migrations");
  const hasMigrations = extType === "module" && fs.existsSync(migDir) && fs.readdirSync(migDir).some((f) => f.endsWith(".js"));

  addExtensionToGitExclude(extType, extName);

  return {
    type: extType,
    name: extName,
    version: String(manifest.version || "1.0.0"),
    hasMigrations,
    restartRequired: extType === "module"
  };
}

function installFromZipBuffer(zipBuffer, options = {}) {
  if (!zipBuffer || !Buffer.isBuffer(zipBuffer) || zipBuffer.length === 0) {
    throw new BadRequestError({ code: "ext_zip_empty" });
  }

  const zip = new AdmZip(zipBuffer);
  const entries = zip.getEntries();
  if (!entries.length) {
    throw new BadRequestError({ code: "ext_zip_empty" });
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "taarifa-ext-"));
  try {
    for (const entry of entries) {
      const resolved = path.resolve(tmpDir, entry.entryName);
      if (!resolved.startsWith(tmpDir + path.sep) && resolved !== tmpDir) {
        throw new BadRequestError({ code: "ext_zip_unsafe_path" });
      }
    }

    zip.extractAllTo(tmpDir, true);

    let packageRoot = tmpDir;
    const topEntries = fs.readdirSync(tmpDir).filter((n) => n !== "__MACOSX" && !n.startsWith("."));
    if (topEntries.length === 1 && fs.statSync(path.join(tmpDir, topEntries[0])).isDirectory()) {
      packageRoot = path.join(tmpDir, topEntries[0]);
    }

    return finalizeExtractedDirectory(packageRoot, options);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function installFromGithubFolder(ghTarget, options = {}) {
  const { owner, repo, branch, subpath } = ghTarget;
  const cfg = await settingsService.getSettings().catch(() => ({}));
  const headers = buildGithubHeaders(cfg);
  const treeApiUrl = `${API_BASE}${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`;

  const res = await fetch(treeApiUrl, { headers });
  if (!res.ok) {
    throw new BadRequestError({ code: "ext_download_failed", params: { status: res.status } });
  }

  const treeData = await res.json();
  const prefix = subpath ? `${subpath}/` : "";
  const blobs = (treeData.tree || []).filter((node) => {
    if (node.type !== "blob") return false;
    if (prefix && !node.path.startsWith(prefix)) return false;
    const rel = prefix ? node.path.slice(prefix.length) : node.path;
    const lowerRel = rel.toLowerCase();
    if (lowerRel.startsWith(".github/") || lowerRel.startsWith(".git/")) return false;
    if (!prefix && (IGNORED_ROOT_FILES.has(lowerRel) || lowerRel.startsWith("tests/"))) return false;
    return true;
  });

  if (!blobs.length) {
    throw new NotFoundError({ code: "ext_not_found" });
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "taarifa-gh-"));
  try {
    for (const blob of blobs) {
      const relPath = prefix ? blob.path.slice(prefix.length) : blob.path;
      const destPath = path.resolve(tmpDir, relPath);
      if (!destPath.startsWith(tmpDir + path.sep)) {
        throw new BadRequestError({ code: "ext_zip_unsafe_path" });
      }
      const rawUrl = `${RAW_BASE}${owner}/${repo}/${branch}/${blob.path}`;
      const fileRes = await fetch(rawUrl, { headers });
      if (!fileRes.ok) {
        throw new BadRequestError({ code: "ext_download_failed", params: { status: fileRes.status } });
      }
      const buf = Buffer.from(await fileRes.arrayBuffer());
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.writeFileSync(destPath, buf);
    }

    return finalizeExtractedDirectory(tmpDir, options);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function installFromRemoteUrl(downloadUrl, options = {}) {
  const cleanUrl = String(downloadUrl || "").trim();
  const ghFolder = parseGithubFolderTarget(cleanUrl);
  if (ghFolder) {
    return installFromGithubFolder(ghFolder, options);
  }

  if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
    throw new BadRequestError({ code: "ext_invalid_download_url" });
  }

  const fetchOpts = {};
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    fetchOpts.signal = AbortSignal.timeout(30_000);
  }
  const res = await fetch(cleanUrl, fetchOpts);
  if (!res.ok) {
    throw new BadRequestError({ code: "ext_download_failed", params: { status: res.status } });
  }
  const arrBuf = await res.arrayBuffer();
  return installFromZipBuffer(Buffer.from(arrBuf), options);
}

function toggleModuleEnabled(name, enabled, modulesRoot = DEFAULT_MODULES_ROOT) {
  const cleanName = assertSafeExtensionName(name);
  if (PROTECTED_MODULES.has(cleanName) && !enabled) {
    throw new ForbiddenError({ code: "ext_protected_module" });
  }
  const manifestPath = path.join(modulesRoot, cleanName, "module.json");
  if (!fs.existsSync(manifestPath)) {
    throw new NotFoundError({ code: "ext_not_found" });
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.enabled = Boolean(enabled);
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  return { name: cleanName, enabled: manifest.enabled, restartRequired: true };
}

function uninstallModule(name, modulesRoot = DEFAULT_MODULES_ROOT) {
  const cleanName = assertSafeExtensionName(name);
  if (PROTECTED_MODULES.has(cleanName)) {
    throw new ForbiddenError({ code: "ext_protected_module" });
  }
  const modDir = path.join(modulesRoot, cleanName);
  if (!fs.existsSync(modDir)) {
    throw new NotFoundError({ code: "ext_not_found" });
  }
  fs.rmSync(modDir, { recursive: true, force: true });
  removeExtensionFromGitExclude("module", cleanName);
  return { deleted: true, name: cleanName, restartRequired: true };
}

async function uninstallTheme(name, themesRoot = DEFAULT_THEMES_ROOT) {
  const cleanName = assertSafeExtensionName(name);
  const cfg = await settingsService.getSettings().catch(() => ({}));
  if (PROTECTED_THEMES.has(cleanName) || cleanName === (cfg.active_theme || "default")) {
    throw new ForbiddenError({ code: "ext_protected_theme" });
  }
  const themeDir = path.join(themesRoot, cleanName);
  if (!fs.existsSync(themeDir)) {
    throw new NotFoundError({ code: "ext_not_found" });
  }
  fs.rmSync(themeDir, { recursive: true, force: true });
  removeExtensionFromGitExclude("theme", cleanName);
  return { deleted: true, name: cleanName };
}

module.exports = {
  compareSemver,
  invalidateCatalogCache,
  normalizeRegistryRawUrl,
  parseGithubFolderTarget,
  parseMarkdownCatalog,
  listInstalledModules,
  listInstalledThemes,
  getRegistryUrl,
  setRegistryUrl,
  fetchCatalog,
  installFromZipBuffer,
  installFromGithubFolder,
  installFromRemoteUrl,
  toggleModuleEnabled,
  uninstallModule,
  uninstallTheme
};
