const { wrapController } = require('../../core/server/asyncHandler');

const TrashApiController = wrapController({
  async listTrashedItems(req, res) {
    const ctx = req.app?.locals?.context;
    const items = ctx?.trash ? await ctx.trash.listAllTrashed({ type: req.query?.type }) : [];
    res.json({ items });
  },

  async restoreTrashedItem(req, res) {
    const ctx = req.app?.locals?.context;
    const result = await ctx.trash.restoreItem(req.params.type, req.params.id, ctx);
    res.json({ restored: true, result });
  },

  async purgeTrashedItem(req, res) {
    const ctx = req.app?.locals?.context;
    const result = await ctx.trash.purgeItem(req.params.type, req.params.id, ctx);
    res.json({ deleted: true, result });
  },

  async emptyTrash(req, res) {
    const ctx = req.app?.locals?.context;
    const result = await ctx.trash.emptyTrash(req.query?.type || '', ctx);
    res.json(result);
  }
});

module.exports = TrashApiController;
