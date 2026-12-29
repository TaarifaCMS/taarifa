const { registerMenuAiHandlers } = require('./menus.ai');
const express = require('express');
const menusService = require('./menus.service');
const MenusApiController = require('./menus.api.controller');
const trRepo = require('../../core/i18n/translations.repository');
const { requireRole } = require('../../core/auth/auth.middleware');
const themesService = require('../../core/theme-engine/themes.service');
const { renderModuleAdminPage } = require('../../core/theme-engine/viewRenderer');
const { wrapController } = require('../../core/server/asyncHandler');

const webCtrl = wrapController({
  async menusPage(req, res) {
    const ctx = req.app?.locals?.context;
    const articlesSvc = ctx?.services?.get('articles');

    const [menuTypes, categories, articles, infoPages] = await Promise.all([
      menusService.listMenuTypes(),
      ctx?.categories ? ctx.categories.listAll('articles') : [],
      articlesSvc && typeof articlesSvc.listForAdmin === 'function' ? articlesSvc.listForAdmin(100) : [],
      articlesSvc && typeof articlesSvc.listInfoPages === 'function' ? articlesSvc.listInfoPages() : []
    ]);

    const selectedMenuType = req.query.menutype || (menuTypes[0] ? menuTypes[0].menutype : 'mainmenu');
    const lang = res.locals.currentLang || 'en';
    const menuItems = await menusService.listMenuItemsFlat(selectedMenuType, lang);
    const activeTheme = res.locals.siteConfig?.active_theme || 'default';
    const layoutSlots = themesService.getThemeLayoutSlots(activeTheme, lang);

    renderModuleAdminPage(req, res, 'menus', 'index', {
      activeTab: 'menus',
      menuTypes,
      selectedMenuType,
      menuItems,
      categories,
      articles,
      infoPages,
      layoutSlots
    });
  }
});

const adminRouter = express.Router();
adminRouter.get('/menus', requireRole('admin'), webCtrl.menusPage);

function init(app, context) {
  registerMenuAiHandlers(context);
  context.apiControllers.register('menus.api.controller', MenusApiController);

  trRepo.registerTranslatableEntity('menu', {
    table: 'menu_translations',
    fk: 'menu_id',
    hasSlug: false,
    hasSeo: false,
    fields: ['title', 'slug', 'link']
  });

  context.services.register('menus', {
    listPositionedMenus: menusService.listPositionedMenus,
    listPublishedMenuTree: menusService.listPublishedMenuTree
  });

  context.registry.add('shellData', 'menus', async ({ res, lang, categories, modulesByPos }) => {
    try {
      const positioned = await menusService.listPositionedMenus(categories, lang);
      res.locals.positionedMenus = positioned;
      const mainMenuObj = positioned.find((m) => m.menutype === 'mainmenu');
      res.locals.mainMenu = mainMenuObj ? mainMenuObj.items : [];

      const byPos = {};
      for (const m of positioned) {
        if (!m.position || m.position === 'none') continue;
        if (!Array.isArray(byPos[m.position])) byPos[m.position] = [];
        byPos[m.position].push(m);

        if (modulesByPos) {
          if (!Array.isArray(modulesByPos[m.position])) modulesByPos[m.position] = [];
          modulesByPos[m.position].push({
            code: 'custom_menu',
            title: m.title,
            menutype: m.menutype,
            show_home: m.show_home,
            items: m.items || [],
            position: m.position,
            ordering: Number(m.ordering) || 0
          });
        }
      }
      res.locals.menusByPosition = byPos;
    } catch (err) {
      console.error('[menus shellData]', err);
      res.locals.positionedMenus = [];
      res.locals.mainMenu = [];
      res.locals.menusByPosition = {};
    }
  });
}

module.exports = {
  init,
  adminRouter
};
