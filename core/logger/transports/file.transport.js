const fs = require('fs');
const path = require('path');

class FileTransport {
  constructor({ logsDir = path.resolve(process.cwd(), 'logs'), prefix = 'taarifa' } = {}) {
    this.name = 'file';
    this.logsDir = logsDir;
    this.prefix = prefix;
    this.enabled = true;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
  }

  _ensureDir() {
    if (!fs.existsSync(this.logsDir)) {
      fs.mkdirSync(this.logsDir, { recursive: true });
    }
  }

  _getFilePathForDate(dateObj = new Date()) {
    const day = dateObj.toISOString().slice(0, 10);
    return path.join(this.logsDir, `${this.prefix}-${day}.log`);
  }

  write(entry) {
    if (!this.enabled) return;
    this._ensureDir();
    const filePath = this._getFilePathForDate(new Date(entry.timestamp || Date.now()));
    fs.appendFileSync(filePath, JSON.stringify(entry) + '\n', 'utf8');
  }

  cleanup(retentionDays = 14) {
    const days = Math.max(1, Number(retentionDays) || 14);
    if (!fs.existsSync(this.logsDir)) return { deletedFiles: 0 };

    const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;
    let deletedFiles = 0;

    for (const file of fs.readdirSync(this.logsDir)) {
      if (!file.startsWith(`${this.prefix}-`) || !file.endsWith('.log')) continue;
      const fullPath = path.join(this.logsDir, file);
      try {
        const stat = fs.statSync(fullPath);
        if (stat.mtimeMs < cutoffMs) {
          fs.unlinkSync(fullPath);
          deletedFiles += 1;
        }
      } catch {}
    }

    return { deletedFiles };
  }

  query({ level = '', scope = '', search = '', date = '', limit = 200 } = {}) {
    if (!fs.existsSync(this.logsDir)) return { items: [], files: [] };

    const files = fs.readdirSync(this.logsDir)
      .filter((f) => f.startsWith(`${this.prefix}-`) && f.endsWith('.log'))
      .sort()
      .reverse();

    const targetFiles = date
      ? files.filter((f) => f === `${this.prefix}-${date}.log`)
      : files.slice(0, 3);

    const maxItems = Math.min(1000, Math.max(10, Number(limit) || 200));
    const normLevel = String(level || '').trim().toLowerCase();
    const normScope = String(scope || '').trim().toLowerCase();
    const normSearch = String(search || '').trim().toLowerCase();

    const collected = [];
    for (const f of targetFiles) {
      const fullPath = path.join(this.logsDir, f);
      let lines = [];
      try {
        lines = fs.readFileSync(fullPath, 'utf8').split('\n').filter(Boolean).reverse();
      } catch {
        continue;
      }

      for (const line of lines) {
        if (collected.length >= maxItems) break;
        try {
          const parsed = JSON.parse(line);
          if (normLevel && String(parsed.level || '').toLowerCase() !== normLevel) continue;
          if (normScope && !String(parsed.scope || '').toLowerCase().includes(normScope)) continue;
          if (normSearch) {
            const hay = `${parsed.message || ''} ${parsed.scope || ''} ${JSON.stringify(parsed.meta || {})}`.toLowerCase();
            if (!hay.includes(normSearch)) continue;
          }
          collected.push(parsed);
        } catch {}
      }
      if (collected.length >= maxItems) break;
    }

    return {
      items: collected,
      files: files.map((f) => f.replace(`${this.prefix}-`, '').replace('.log', ''))
    };
  }
}

module.exports = FileTransport;
