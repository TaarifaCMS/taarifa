const express = require('express');
const { requireRole } = require('../auth/auth.middleware');
const settingsService = require('./index');
const { renderAdminPage } = require('../theme-engine/viewRenderer');
const { wrapController } = require('../server/asyncHandler');

const ctrl = wrapController({
  async settingsPage(req, res) {
    const settings = settingsService.maskSecretSettings(await settingsService.getSettings());
    renderAdminPage(req, res, 'pages/settings/index', {
      activeTab: 'settings',
      settings
    });
  }
});

const adminRouter = express.Router();
adminRouter.get('/settings', requireRole('admin'), ctrl.settingsPage);

module.exports = { adminRouter };
