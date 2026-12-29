const crypto = require('crypto');
const { sanitizeMeta } = require('./sanitize');
const ConsoleTransport = require('./transports/console.transport');
const FileTransport = require('./transports/file.transport');

const LEVEL_WEIGHTS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40
};

class ScopedLogger {
  constructor(manager, scope, baseMeta = {}) {
    this.manager = manager;
    this.scope = scope;
    this.baseMeta = baseMeta;
  }

  child(subScope, extraMeta = {}) {
    const nextScope = this.scope ? `${this.scope}:${subScope}` : subScope;
    return new ScopedLogger(this.manager, nextScope, { ...this.baseMeta, ...extraMeta });
  }

  debug(message, meta = {}) {
    this.manager.log('debug', this.scope, message, { ...this.baseMeta, ...meta });
  }

  info(message, meta = {}) {
    this.manager.log('info', this.scope, message, { ...this.baseMeta, ...meta });
  }

  warn(message, meta = {}) {
    this.manager.log('warn', this.scope, message, { ...this.baseMeta, ...meta });
  }

  error(message, meta = {}) {
    this.manager.log('error', this.scope, message, { ...this.baseMeta, ...meta });
  }
}

class LoggerManager {
  constructor(options = {}) {
    this.level = String(options.level || process.env.LOG_LEVEL || 'info').toLowerCase();
    this.retentionDays = Math.max(1, Number(options.retentionDays || process.env.LOG_RETENTION_DAYS || 14));
    this.httpLoggingEnabled = options.httpLoggingEnabled !== false;
    this.transports = new Map();
    this.primaryQueryTransport = 'file';
    this._internalErrorGuard = false;

    const consoleTransport = new ConsoleTransport();
    const fileTransport = new FileTransport({ logsDir: options.logsDir });

    this.registerTransport('console', consoleTransport);
    this.registerTransport('file', fileTransport, { isQuerySource: true });
  }

  configure(cfg = {}) {
    if (cfg.log_level && LEVEL_WEIGHTS[String(cfg.log_level).toLowerCase()]) {
      this.level = String(cfg.log_level).toLowerCase();
    }
    if (cfg.log_retention_days !== undefined) {
      this.retentionDays = Math.max(1, Number(cfg.log_retention_days) || 14);
    }
    if (cfg.log_file_enabled !== undefined) {
      const fileTr = this.transports.get('file');
      if (fileTr && typeof fileTr.setEnabled === 'function') {
        fileTr.setEnabled(String(cfg.log_file_enabled) !== '0' && cfg.log_file_enabled !== false);
      }
    }
    if (cfg.log_http_requests !== undefined) {
      this.httpLoggingEnabled = String(cfg.log_http_requests) !== '0' && cfg.log_http_requests !== false;
    }
  }

  registerTransport(name, adapter, { isQuerySource = false } = {}) {
    const key = String(name || '').trim().toLowerCase();
    if (!key || !adapter || typeof adapter.write !== 'function') {
      throw new Error(`Invalid LogTransportAdapter "${name}": must implement write(entry)`);
    }
    this.transports.set(key, adapter);
    if (isQuerySource && typeof adapter.query === 'function') {
      this.primaryQueryTransport = key;
    }
  }

  unregisterTransport(name) {
    const key = String(name || '').trim().toLowerCase();
    if (key === 'console') return;
    this.transports.delete(key);
    if (this.primaryQueryTransport === key) {
      this.primaryQueryTransport = 'file';
    }
  }

  child(scope, baseMeta = {}) {
    return new ScopedLogger(this, scope, baseMeta);
  }

  log(level, scope, message, meta = {}) {
    const normLevel = String(level || 'info').toLowerCase();
    const weight = LEVEL_WEIGHTS[normLevel] || LEVEL_WEIGHTS.info;
    const minWeight = LEVEL_WEIGHTS[this.level] || LEVEL_WEIGHTS.info;
    if (weight < minWeight) return;

    const { requestId, ...restMeta } = meta || {};
    const entry = {
      timestamp: new Date().toISOString(),
      level: normLevel,
      scope: scope || 'core',
      message: String(message || ''),
      ...(requestId ? { requestId } : {}),
      meta: sanitizeMeta(restMeta)
    };

    for (const [name, transport] of this.transports.entries()) {
      try {
        const res = transport.write(entry);
        if (res && typeof res.catch === 'function') {
          res.catch((err) => this._handleTransportFailure(name, err));
        }
      } catch (err) {
        this._handleTransportFailure(name, err);
      }
    }
  }

  _handleTransportFailure(transportName, err) {
    if (this._internalErrorGuard) return;
    this._internalErrorGuard = true;
    try {
      const consoleTr = this.transports.get('console');
      if (consoleTr) {
        consoleTr.write({
          timestamp: new Date().toISOString(),
          level: 'error',
          scope: 'logger',
          message: `Log transport "${transportName}" failed: ${err.message}`,
          meta: {}
        });
      }
    } finally {
      this._internalErrorGuard = false;
    }
  }

  debug(message, meta) { this.log('debug', 'core', message, meta); }
  info(message, meta) { this.log('info', 'core', message, meta); }
  warn(message, meta) { this.log('warn', 'core', message, meta); }
  error(message, meta) { this.log('error', 'core', message, meta); }

  async queryLogs(filters = {}) {
    const preferred = this.transports.get(this.primaryQueryTransport);
    if (preferred && typeof preferred.query === 'function') {
      return preferred.query(filters);
    }
    const fileTr = this.transports.get('file');
    if (fileTr && typeof fileTr.query === 'function') {
      return fileTr.query(filters);
    }
    return { items: [], files: [] };
  }

  async cleanupLogs(overrideDays = null) {
    const days = overrideDays !== null ? Math.max(1, Number(overrideDays) || this.retentionDays) : this.retentionDays;
    const summary = {};
    for (const [name, transport] of this.transports.entries()) {
      if (typeof transport.cleanup === 'function') {
        try {
          summary[name] = await transport.cleanup(days);
        } catch (err) {
          this._handleTransportFailure(name, err);
        }
      }
    }
    return { retentionDays: days, summary };
  }
}

function createHttpLoggerMiddleware(loggerManager) {
  return function httpLoggerMiddleware(req, res, next) {
    const reqId = String(req.headers['x-request-id'] || crypto.randomBytes(6).toString('hex'));
    req.requestId = reqId;
    res.setHeader('X-Request-Id', reqId);
    req.log = loggerManager.child('http', { requestId: reqId });

    const start = process.hrtime.bigint();
    res.on('finish', () => {
      if (!loggerManager.httpLoggingEnabled) return;
      const url = req.originalUrl || req.url || '';
      if (/^\/(admin\/css|admin\/js|css\/|js\/|images\/|vendor\/|favicon\.ico)/i.test(url)) return;

      const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
      const status = res.statusCode;
      const level = status >= 500 ? 'error' : (status >= 400 ? 'warn' : 'info');

      loggerManager.log(level, 'http', `${req.method} ${url} -> ${status}`, {
        requestId: reqId,
        method: req.method,
        url,
        status,
        durationMs: Math.round(durationMs * 10) / 10,
        ip: req.ip
      });
    });

    next();
  };
}

const defaultLogger = new LoggerManager();

module.exports = {
  LoggerManager,
  ScopedLogger,
  ConsoleTransport,
  FileTransport,
  createHttpLoggerMiddleware,
  logger: defaultLogger
};
