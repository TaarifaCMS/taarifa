const trRepo = require('../i18n/translations.repository');
const { wrapController } = require('../server/asyncHandler');

const CategoriesApiController = wrapController({
  async listCategories(req, res) {
    res.json(await req.app.locals.context.categories.listAll());
  },

  async createCategory(req, res) {
    const created = await req.app.locals.context.categories.create(req.body);
    res.status(201).json(created);
  },

  async updateCategory(req, res) {
    res.json(await req.app.locals.context.categories.update(req.params.id, req.body));
  },

  async deleteCategory(req, res) {
    await req.app.locals.context.categories.delete(req.params.id);
    res.json({ ok: true });
  },

  async publishCategoryTranslation(req, res) {
    const tr = await trRepo.publishTranslation('category', Number(req.params.id), req.params.lang);
    res.json(tr);
  },

  async deleteCategoryTranslation(req, res) {
    await trRepo.deleteTranslation('category', Number(req.params.id), req.params.lang);
    res.json({ ok: true });
  }
});

module.exports = CategoriesApiController;
