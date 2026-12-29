const express = require('express');
const aiTranslatorService = require('./ai-translator.service');
const AiTranslatorApiController = require('./ai-translator.api.controller');
const { requireRole } = require('../../core/auth/auth.middleware');
const { renderModuleAdminPage } = require('../../core/theme-engine/viewRenderer');
const { wrapController } = require('../../core/server/asyncHandler');

const webCtrl = wrapController({
  async aiTranslatorPage(req, res) {
    const aiSettings = await aiTranslatorService.getAiSettings();
    renderModuleAdminPage(req, res, 'ai-translator', 'translator/index', {
      activeTab: 'ai-translator',
      aiSettings,
      providers: aiTranslatorService.getProvidersMap(true)
    });
  },

  async aiSettingsPage(req, res) {
    const aiSettings = await aiTranslatorService.getAiSettings();
    renderModuleAdminPage(req, res, 'ai-translator', 'settings/index', {
      activeTab: 'ai-settings',
      aiSettings,
      providers: aiTranslatorService.getProvidersMap(true)
    });
  }
});

const adminRouter = express.Router();
adminRouter.get('/ai-translator', requireRole('admin', 'moderator'), webCtrl.aiTranslatorPage);
adminRouter.get('/ai-settings', requireRole('admin'), webCtrl.aiSettingsPage);

function init(app, context) {
  context.apiControllers.register('ai-translator.api.controller', AiTranslatorApiController);
  aiTranslatorService.registerBuiltInCategoryTranslationHandlers(context);
}

module.exports = {
  init,
  adminRouter
};
