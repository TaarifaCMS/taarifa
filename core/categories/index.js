const CategoriesApiController = require('./categories.api.controller');
const repo = require('./category.repository');
const trRepo = require('../i18n/translations.repository');
const { resolveAlias } = require('../utils/slugify');
const { NotFoundError, BadRequestError } = require('../server/AppError');

const REQUIRED_PROVIDER_METHODS = [
  'getTree',
  'getById',
  'getBySlug',
  'getByIds',
  'getBreadcrumb',
  'getTranslations'
];

class CoreCategoryProvider {
  async getTree(extension = 'articles', { lang = 'en' } = {}) {
    return repo.findPublished(extension, lang);
  }

  async getById(id, { lang = null } = {}) {
    return repo.findById(Number(id), lang);
  }

  async getBySlug(extension = 'articles', slug, { lang = 'en' } = {}) {
    return repo.findBySlug(extension, slug, lang);
  }

  async getByIds(ids, { lang = 'en' } = {}) {
    return repo.findByIds(ids, lang);
  }

  async getBreadcrumb(id, { lang = 'en' } = {}) {
    return repo.getBreadcrumb(Number(id), lang);
  }

  async getTranslations(id) {
    return trRepo.getTranslations('category', Number(id));
  }
}

class CategoryManager {
  constructor(events) {
    this.events = events;
    this.coreProvider = new CoreCategoryProvider();
    this.providers = new Map();
  }

  registerProvider(extension, provider) {
    const ext = String(extension || '').trim().toLowerCase();
    if (!ext || !provider || typeof provider !== 'object') {
      throw new Error(`Invalid CategoryProvider registration for extension "${extension}"`);
    }
    const missing = REQUIRED_PROVIDER_METHODS.filter((m) => typeof provider[m] !== 'function');
    if (missing.length > 0) {
      throw new Error(`CategoryProvider for "${ext}" is missing methods: ${missing.join(', ')}`);
    }
    this.providers.set(ext, provider);
  }

  unregisterProvider(extension) {
    this.providers.delete(String(extension || '').trim().toLowerCase());
  }

  async _safeCall(extension, method, ...args) {
    const custom = this.providers.get(String(extension || 'articles').trim().toLowerCase());
    if (custom) {
      try {
        return await custom[method](...args);
      } catch (err) {
        console.warn(`[Categories] Custom provider for "${extension}" failed in ${method}, falling back to CoreCategoryProvider:`, err.message);
      }
    }
    return this.coreProvider[method](...args);
  }

  async getTree(extension = 'articles', options = {}) {
    return this._safeCall(extension, 'getTree', extension, options);
  }

  async getById(id, options = {}) {
    const base = await this.coreProvider.getById(id, options);
    if (!base) return null;
    if (this.providers.has(base.extension)) {
      return this._safeCall(base.extension, 'getById', id, options);
    }
    return base;
  }

  async getBySlug(extension = 'articles', slug, options = {}) {
    return this._safeCall(extension, 'getBySlug', extension, slug, options);
  }

  async getByIds(ids, options = {}) {
    return this.coreProvider.getByIds(ids, options);
  }

  async getBreadcrumb(id, options = {}) {
    const base = await this.coreProvider.getById(id, options);
    if (!base) return [];
    return this._safeCall(base.extension, 'getBreadcrumb', id, options);
  }

  async getTranslations(id) {
    return this.coreProvider.getTranslations(id);
  }

  async listAll(extension = 'articles') {
    return repo.findAll(extension);
  }

  async create(data) {
    if (!String(data.title || '').trim()) {
      throw new BadRequestError({ code: 'validation_error' });
    }
    const alias = resolveAlias(data.alias || data.slug, data.title);
    const created = await repo.create({ ...data, alias });
    if (this.events) this.events.emit('category.saved', created);
    return created;
  }

  async update(id, data) {
    if (data.title !== undefined && !String(data.title || '').trim()) {
      throw new BadRequestError({ code: 'validation_error' });
    }
    const updated = await repo.update(Number(id), data);
    if (!updated) throw new NotFoundError({ code: 'category_not_found' });
    if (this.events) this.events.emit('category.saved', updated);
    return updated;
  }

  async delete(id) {
    const catId = Number(id);
    const existing = await repo.findById(catId);
    if (!existing) throw new NotFoundError({ code: 'category_not_found' });

    if (this.events) {
      const listeners = this.events.listeners('category.before_delete');
      for (const listener of listeners) {
        await listener({ id: catId, extension: existing.extension });
      }
    }

    await repo.remove(catId);
    if (this.events) this.events.emit('category.deleted', { id: catId, extension: existing.extension });
  }
}

function initCategories(context) {
  trRepo.registerTranslatableEntity('category', {
    table: 'category_translations',
    fk: 'category_id',
    hasSlug: true,
    hasSeo: true,
    uniqueScopeColumns: ['extension'],
    fields: ['extension', 'title', 'slug', 'path', 'intro_text', 'description', 'meta_title', 'meta_description', 'meta_keywords', 'og_image', 'noindex']
  });

  const manager = new CategoryManager(context.events);
  context.categories = manager;
  if (context.apiControllers) context.apiControllers.register('categories.api.controller', CategoriesApiController);
  return manager;
}

module.exports = {
  CoreCategoryProvider,
  CategoryManager,
  initCategories
};
