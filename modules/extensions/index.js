const express = require('express');
const multer = require('multer');
const ExtensionsApiController = require('./extensions.api.controller');
const extService = require('./extensions.service');
const settingsService = require('../../core/settings');
const { requireRole, requireAdminApi } = require('../../core/auth/auth.middleware');
const { renderModuleAdminPage } = require('../../core/theme-engine/viewRenderer');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }
});

const adminRouter = express.Router();

adminRouter.get('/extensions', requireRole('admin'), async (req, res, next) => {
  try {
    const cfg = await settingsService.getSettings().catch(() => ({}));
    const [catalog, modules, themes] = await Promise.all([
      extService.fetchCatalog(),
      Promise.resolve(extService.listInstalledModules()),
      Promise.resolve(extService.listInstalledThemes(undefined, cfg.active_theme || 'default'))
    ]);

    renderModuleAdminPage(req, res, 'extensions', 'index', {
      activeTab: 'extensions',
      catalog,
      modules,
      themes
    });
  } catch (err) {
    next(err);
  }
});

function init(app, context) {
  context.apiControllers.register('extensions.api.controller', ExtensionsApiController);
  app.post('/api/v1/extensions/install-zip', requireAdminApi, requireRole('admin'), upload.single('package'));
}

module.exports = {
  init,
  adminRouter
};
