const express = require('express');
const { requireRole } = require('../../core/auth/auth.middleware');
const { renderModuleAdminPage } = require('../../core/theme-engine/viewRenderer');
const { wrapController } = require('../../core/server/asyncHandler');
const SystemLogsApiController = require('./system-logs.api.controller');

const webCtrl = wrapController({
  async logsPage(req, res) {
    const logger = (req.app?.locals?.context?.logger || require('../../core/logger').logger);
    const { items, files } = await logger.queryLogs({ limit: 150 });
    const fileTr = logger.transports.get('file');
    renderModuleAdminPage(req, res, 'system-logs', 'index', {
      activeTab: 'system-logs',
      items,
      logFiles: files,
      logConfig: {
        level: logger.level,
        retentionDays: logger.retentionDays,
        fileEnabled: fileTr ? fileTr.enabled !== false : false,
        httpLoggingEnabled: logger.httpLoggingEnabled,
        transports: [...logger.transports.keys()]
      }
    });
  }
});

const adminRouter = express.Router();
adminRouter.get('/system-logs', requireRole('admin'), webCtrl.logsPage);

function init(app, context) {
  context.apiControllers.register('system-logs.api.controller', SystemLogsApiController);
}

module.exports = {
  init,
  adminRouter
};
