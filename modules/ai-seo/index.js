const express = require('express');
const aiSeoService = require('./ai-seo.service');
const AiSeoApiController = require('./ai-seo.api.controller');
const aiSettingsService = require('../../core/ai/ai-settings.service');
const { requireRole } = require('../../core/auth/auth.middleware');
const { renderModuleAdminPage } = require('../../core/theme-engine/viewRenderer');
const { wrapController } = require('../../core/server/asyncHandler');

const webCtrl = wrapController({
  async aiSeoPage(req, res) {
    const aiSettings = await aiSettingsService.getAiSettings();
    renderModuleAdminPage(req, res, 'ai-seo', 'index', {
      activeTab: 'ai-seo',
      aiSettings
    });
  }
});

const adminRouter = express.Router();
adminRouter.get('/ai-seo', requireRole('admin', 'moderator'), webCtrl.aiSeoPage);

function init(app, context) {
  context.apiControllers.register('ai-seo.api.controller', AiSeoApiController);

  if (context.ai) {
    context.ai.registerHandler('seo_article', async ({ entityId, targetLangInput, jobId, userId }) => {
      return aiSeoService.generateArticleSeo(entityId, { lang: targetLangInput, asyncQueue: false, jobId, userId });
    });
    context.ai.registerHandler('seo_category', async ({ entityId, targetLangInput, jobId, userId }) => {
      return aiSeoService.generateCategorySeo(entityId, { lang: targetLangInput, asyncQueue: false, jobId, userId });
    });
    context.ai.registerHandler('seo_poll', async ({ entityId, targetLangInput, jobId, userId }) => {
      return aiSeoService.generatePollSeo(entityId, { lang: targetLangInput, asyncQueue: false, jobId, userId });
    });
  }
}

module.exports = {
  init,
  adminRouter
};
