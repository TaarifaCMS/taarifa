const menusService = require('./menus.service');
const { wrapController } = require('../../core/server/asyncHandler');

const MenusApiController = wrapController({
  async listMenuTypes(req, res) {
    res.json(await menusService.listMenuTypes());
  },

  async createMenuType(req, res) {
    const created = await menusService.createMenuType(req.body, req.app?.locals?.context);
    res.status(201).json(created);
  },

  async updateMenuType(req, res) {
    const updated = await menusService.updateMenuType(Number(req.params.id), req.body, req.app?.locals?.context);
    res.json(updated);
  },

  async deleteMenuType(req, res) {
    await menusService.deleteMenuType(Number(req.params.id), req.app?.locals?.context);
    res.json({ ok: true });
  },

  async listMenuItems(req, res) {
    const menutype = req.query.menutype || null;
    res.json(await menusService.listMenuItemsFlat(menutype, res.locals.currentLang || 'en'));
  },

  async createMenuItem(req, res) {
    const created = await menusService.createMenuItem(req.body, req.app?.locals?.context);
    res.status(201).json(created);
  },

  async updateMenuItem(req, res) {
    const updated = await menusService.updateMenuItem(Number(req.params.id), req.body, req.app?.locals?.context);
    res.json(updated);
  },

  async patchMenuItem(req, res) {
    const updated = await menusService.updateMenuItem(Number(req.params.id), req.body, req.app?.locals?.context);
    res.json(updated);
  },

  async deleteMenuItem(req, res) {
    await menusService.deleteMenuItem(Number(req.params.id), req.app?.locals?.context);
    res.json({ ok: true });
  }
});

module.exports = MenusApiController;
