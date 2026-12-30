const express = require('express');
const TrashApiController = require('./trash.api.controller');
const { requireRole } = require('../../core/auth/auth.middleware');
const { renderModuleAdminPage } = require('../../core/theme-engine/adminModuleRenderer');

const adminRouter = express.Router();

adminRouter.get('/trash', requireRole('admin', 'moderator'), async (req, res, next) => {
  try {
    const ctx = req.app?.locals?.context;
    const selectedType = String(req.query?.type || '').trim();
    const providers = ctx?.trash ? ctx.trash.getProviders() : [];
    const items = ctx?.trash ? await ctx.trash.listAllTrashed({ type: selectedType }) : [];

    renderModuleAdminPage(req, res, 'trash', 'index', {
      activeTab: 'trash',
      providers,
      items,
      selectedType
    });
  } catch (err) {
    next(err);
  }
});

function init(app, context) {
  context.apiControllers.register('trash.api.controller', TrashApiController);
}

module.exports = {
  init,
  adminRouter
};
