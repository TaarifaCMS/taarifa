const ThemesApiController = require('./themes.api.controller');
const express = require('express');
const { requireRole } = require('../auth/auth.middleware');
const themesService = require('./themes.service');
const { renderAdminPage } = require('./viewRenderer');
const { wrapController } = require('../server/asyncHandler');

const ctrl = wrapController({
  async themesPage(req, res) {
    const themes = await themesService.listThemes();
    const selectedTheme = req.query.theme || res.locals.activeTheme || 'default';
    const currentThemeObj = themes.find((t) => t.name === selectedTheme) || themes[0] || { name: 'default', files: [] };
    const selectedFile = req.query.file || 'assets/css/theme.css';

    let fileData = { theme: currentThemeObj.name, filePath: selectedFile, content: '' };
    try {
      fileData = await themesService.getThemeFile(currentThemeObj.name, selectedFile);
    } catch {}

    renderAdminPage(req, res, 'pages/themes/index', {
      activeTab: 'themes',
      themes,
      currentTheme: currentThemeObj,
      fileData,
      themeConfig: themesService.getThemeConfig(currentThemeObj.name)
    });
  }
});

const adminRouter = express.Router();
adminRouter.get('/themes', requireRole('admin'), ctrl.themesPage);

function registerApi(context) { context?.apiControllers?.register('themes.api.controller', ThemesApiController); }
module.exports = { adminRouter, registerApi };
