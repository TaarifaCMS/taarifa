const { sanitizeSvgContent } = require('./svgSanitizer');
const fs = require('fs/promises');
const path = require('path');
const { BadRequestError, ForbiddenError } = require('../server/AppError');

const PUBLIC_DIR = path.join(process.cwd(), 'public');
const MEDIA_ROOT = path.join(PUBLIC_DIR, 'media');
const LEGACY_UPLOADS_DIR = path.join(PUBLIC_DIR, 'images', 'uploads');

const CATEGORY_EXT = {
  images: ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.ico', '.avif'],
  vectors: ['.svg', '.eps', '.ai'],
  videos: ['.mp4', '.webm', '.ogv', '.mov', '.mkv'],
  audio: ['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac'],
  docs: ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.csv', '.zip', '.rar', '.7z']
};

const EXT_MIME_PREFIXES = {
  '.jpg': ['image/jpeg', 'image/pjpeg'],
  '.jpeg': ['image/jpeg', 'image/pjpeg'],
  '.png': ['image/png'],
  '.gif': ['image/gif'],
  '.webp': ['image/webp'],
  '.ico': ['image/x-icon', 'image/vnd.microsoft.icon'],
  '.avif': ['image/avif'],
  '.svg': ['image/svg+xml'],
  '.eps': ['application/postscript', 'application/eps', 'image/x-eps'],
  '.ai': ['application/postscript', 'application/pdf', 'application/illustrator'],
  '.mp4': ['video/mp4'],
  '.webm': ['video/webm', 'audio/webm'],
  '.ogv': ['video/ogg', 'application/ogg'],
  '.mov': ['video/quicktime'],
  '.mkv': ['video/x-matroska'],
  '.mp3': ['audio/mpeg', 'audio/mp3'],
  '.wav': ['audio/wav', 'audio/x-wav', 'audio/wave'],
  '.ogg': ['audio/ogg', 'application/ogg'],
  '.m4a': ['audio/mp4', 'audio/x-m4a'],
  '.aac': ['audio/aac', 'audio/x-hx-aac-adts'],
  '.flac': ['audio/flac', 'audio/x-flac'],
  '.pdf': ['application/pdf'],
  '.doc': ['application/msword'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  '.xls': ['application/vnd.ms-excel'],
  '.xlsx': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  '.ppt': ['application/vnd.ms-powerpoint'],
  '.pptx': ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  '.txt': ['text/plain'],
  '.csv': ['text/csv', 'text/plain', 'application/csv'],
  '.zip': ['application/zip', 'application/x-zip-compressed'],
  '.rar': ['application/vnd.rar', 'application/x-rar-compressed'],
  '.7z': ['application/x-7z-compressed']
};

function detectCategoryByExt(ext) {
  const lower = String(ext || '').toLowerCase();
  for (const [cat, exts] of Object.entries(CATEGORY_EXT)) {
    if (exts.includes(lower)) return cat;
  }
  return null;
}

function isAllowedMimeForExt(ext, mimetype) {
  const lowerExt = String(ext || '').toLowerCase();
  const mime = String(mimetype || '').toLowerCase().split(';')[0].trim();
  const allowed = EXT_MIME_PREFIXES[lowerExt];
  if (!allowed) return false;
  return allowed.includes(mime);
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

class CoreLocalAdapter {
  async ensureDirs() {
    for (const cat of Object.keys(CATEGORY_EXT)) {
      await fs.mkdir(path.join(MEDIA_ROOT, cat), { recursive: true });
    }
    await fs.mkdir(LEGACY_UPLOADS_DIR, { recursive: true });
  }

  async _scanFolder(dirPath, urlPrefix, forcedCategory = null, isLegacy = false) {
    let entries = [];
    try {
      entries = await fs.readdir(dirPath, { withFileTypes: true });
    } catch {
      return [];
    }

    const items = [];
    for (const entry of entries) {
      if (!entry.isFile() || entry.name === '.gitkeep') continue;
      const ext = path.extname(entry.name).toLowerCase();
      const detectedCat = forcedCategory || detectCategoryByExt(ext);
      if (!detectedCat) continue;

      const fullPath = path.join(dirPath, entry.name);
      const stat = await fs.stat(fullPath);
      items.push({
        id: `${isLegacy ? 'legacy' : detectedCat}:${entry.name}`,
        filename: entry.name,
        category: detectedCat,
        storageGroup: isLegacy ? 'legacy' : detectedCat,
        url: `${urlPrefix}/${entry.name}`,
        ext: ext.replace('.', '').toUpperCase(),
        size: stat.size,
        sizeFormatted: formatBytes(stat.size),
        updatedAt: stat.mtime.toISOString(),
        mtimeMs: stat.mtimeMs
      });
    }
    return items;
  }

  async listFiles() {
    await this.ensureDirs();
    const groups = await Promise.all([
      ...Object.keys(CATEGORY_EXT).map((cat) =>
        this._scanFolder(path.join(MEDIA_ROOT, cat), `/media/${cat}`, cat, false)
      ),
      this._scanFolder(LEGACY_UPLOADS_DIR, '/images/uploads', null, true)
    ]);

    return groups
      .flat()
      .sort((a, b) => b.mtimeMs - a.mtimeMs)
      .map(({ mtimeMs, ...rest }) => rest);
  }

  async upload(file, options = {}) {
    await this.ensureDirs();
    const ext = path.extname(file.originalname || file.filename || '').toLowerCase();
    const cat = detectCategoryByExt(ext);
    if (!cat || !isAllowedMimeForExt(ext, file.mimetype)) {
      throw new BadRequestError({ code: 'media_unsupported_type' });
    }
    const safeName = path.basename(file.filename || `${Date.now()}${ext}`);
    const destPath = path.join(MEDIA_ROOT, cat, safeName);
    if (ext === '.svg') {
      const rawSvg = file.buffer ? file.buffer.toString('utf8') : await fs.readFile(file.path, 'utf8');
      const cleanSvg = sanitizeSvgContent(rawSvg);
      await fs.writeFile(destPath, cleanSvg, 'utf8');
      if (file.path && file.path !== destPath) {
        await fs.unlink(file.path).catch(() => {});
      }
    } else if (file.buffer) {
      await fs.writeFile(destPath, file.buffer);
    } else if (file.path && file.path !== destPath) {
      await fs.rename(file.path, destPath);
    }
    return {
      id: `${cat}:${safeName}`,
      filename: safeName,
      category: cat,
      storageGroup: cat,
      url: `/media/${cat}/${safeName}`,
      scope: options.scope || 'general'
    };
  }

  async getById(id) {
    const [group, ...rest] = String(id || '').split(':');
    const filename = rest.join(':');
    if (!filename) return null;
    const all = await this.listFiles();
    return all.find((f) => f.storageGroup === group && f.filename === filename) || null;
  }

  async delete(idOrFilename, storageGroup = '') {
    let filename = idOrFilename;
    let group = storageGroup;
    if (String(idOrFilename).includes(':') && !storageGroup) {
      const parts = String(idOrFilename).split(':');
      group = parts[0];
      filename = parts.slice(1).join(':');
    }

    const safeName = path.basename(String(filename || ''));
    if (!safeName || safeName !== filename) {
      throw new BadRequestError({ code: 'media_invalid_filename' });
    }

    let baseDir = LEGACY_UPLOADS_DIR;
    if (Object.keys(CATEGORY_EXT).includes(group)) {
      baseDir = path.join(MEDIA_ROOT, group);
    }

    const targetPath = path.join(baseDir, safeName);
    if (!targetPath.startsWith(PUBLIC_DIR)) {
      throw new ForbiddenError({ code: 'forbidden' });
    }
    await fs.unlink(targetPath);
  }
}

module.exports = {
  CATEGORY_EXT,
  detectCategoryByExt,
  isAllowedMimeForExt,
  CoreLocalAdapter
};
