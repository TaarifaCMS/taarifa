const settingsService = require('../../core/settings');
const { wrapController } = require('../../core/server/asyncHandler');

const SystemLogsApiController = wrapController({
  async getSystemLogs(req, res) {
    const logger = (req.app?.locals?.context?.logger || require('../../core/logger').logger);
    const { level = '', scope = '', search = '', date = '', limit = 200 } = req.query || {};
    const data = await logger.queryLogs({ level, scope, search, date, limit });
    res.json({
      ...data,
      config: {
        level: logger.level,
        retentionDays: logger.retentionDays,
        httpLoggingEnabled: logger.httpLoggingEnabled,
        transports: [...logger.transports.keys()]
      }
    });
  },

  async updateSystemLogSettings(req, res) {
    const { log_level, log_retention_days, log_file_enabled, log_http_requests } = req.body || {};
    const patch = {};
    if (log_level !== undefined) patch.log_level = String(log_level);
    if (log_retention_days !== undefined) patch.log_retention_days = String(Math.max(1, Number(log_retention_days) || 14));
    if (log_file_enabled !== undefined) patch.log_file_enabled = log_file_enabled ? '1' : '0';
    if (log_http_requests !== undefined) patch.log_http_requests = log_http_requests ? '1' : '0';

    const updated = await settingsService.updateSettings(patch);
    req.app.locals.context.logger.configure(updated);
    res.json({ ok: true, settings: patch });
  },

  async cleanupSystemLogs(req, res) {
    const days = req.body?.retentionDays !== undefined ? Number(req.body.retentionDays) : null;
    const result = await req.app.locals.context.logger.cleanupLogs(days);
    res.json({ ok: true, ...result });
  }
});

module.exports = SystemLogsApiController;
