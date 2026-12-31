const trRepo = require('../i18n/translations.repository');
const { wrapController } = require('../server/asyncHandler');
const { BadRequestError, NotFoundError } = require('../server/AppError');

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
    if (!tr) throw new NotFoundError({ code: 'not_found' });
    res.json(tr);
  },

  async deleteCategoryTranslation(req, res) {
    const id = Number(req.params.id);
    const cat = await req.app.locals.context.categories.getById(id);
    if (!cat) throw new NotFoundError({ code: 'not_found' });

    const langObj = await trRepo.resolveLanguage(req.params.lang);
    if (langObj && Number(langObj.lang_id) === Number(cat.original_language_id)) {
      throw new BadRequestError({ code: 'forbidden' });
    }

    const deleted = await trRepo.deleteTranslation('category', id, req.params.lang);
    if (!deleted) throw new NotFoundError({ code: 'not_found' });
    res.json({ ok: true });
  }
});

module.exports = CategoriesApiController;
