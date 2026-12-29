const crypto = require('crypto');
const express = require('express');
const bannersService = require('./banners.service');
const BannersApiController = require('./banners.api.controller');
const { requireRole } = require('../../core/auth/auth.middleware');
const themesService = require('../../core/theme-engine/themes.service');
const { renderModuleAdminPage } = require('../../core/theme-engine/viewRenderer');
const { wrapController } = require('../../core/server/asyncHandler');

const webCtrl = wrapController({
  async bannersPage(req, res) {
    const banners = await bannersService.listBanners();
    const activeTheme = res.locals.siteConfig?.active_theme || 'default';
    const layoutSlots = themesService.getThemeLayoutSlots(activeTheme, res.locals.currentLang);

    renderModuleAdminPage(req, res, 'banners', 'index', {
      activeTab: 'banners',
      banners,
      layoutSlots
    });
  },

  async bannerClick(req, res) {
    const rawId = req.sessionID || `${req.ip}-${req.get('user-agent') || ''}`;
    const visitorHash = crypto.createHash('sha256').update(rawId).digest('hex').slice(0, 32);
    const targetUrl = await bannersService.resolveBannerClick(
      req.params.id,
      visitorHash,
      req.app?.locals?.context?.events
    );
    res.redirect(targetUrl || '/');
  }
});

const adminRouter = express.Router();
adminRouter.get('/banners', requireRole('admin'), webCtrl.bannersPage);

const publicRouter = express.Router();
publicRouter.get('/banner-click/:id', webCtrl.bannerClick);

function init(app, context) {
  context.apiControllers.register('banners.api.controller', BannersApiController);
  context.services.register('banners', {
    listActiveGrouped: bannersService.listActiveGrouped
  });
  context.registry.add('shellData', 'banners', async ({ res }) => {
    try {
      res.locals.banners = await bannersService.listActiveGrouped();
    } catch {
      res.locals.banners = { top: [], left: [], right: [], before_article: [], after_article: [], footer: [] };
    }
  });
}

module.exports = {
  init,
  adminRouter,
  publicRouter
};
