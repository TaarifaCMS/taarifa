const express = require('express');
const { requireRole } = require('../auth/auth.middleware');
const themesService = require('./themes.service');
const { renderAdminPage } = require('./viewRenderer');
const { wrapController } = require('../server/asyncHandler');

const adminRouter = express.Router();

adminRouter.get('/themes', requireRole('admin'), wrapController(async (req, res) => {
  const themes = await themesService.listThemes();
  renderAdminPage(req, res, 'pages/themes/index', {
    activeTab: 'themes',
    themes
  });
}));

module.exports = { adminRouter };
