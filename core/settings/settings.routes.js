const express = require('express');
const { requireRole } = require('../auth/auth.middleware');
const settingsService = require('./index');
const { renderAdminPage } = require('../theme-engine/viewRenderer');
const { wrapController } = require('../server/asyncHandler');

const adminRouter = express.Router();

adminRouter.get('/settings', requireRole('admin'), wrapController(async (req, res) => {
  const settings = await settingsService.getSettings();
  renderAdminPage(req, res, 'pages/settings/index', {
    activeTab: 'settings',
    settings
  });
}));

module.exports = { adminRouter };
