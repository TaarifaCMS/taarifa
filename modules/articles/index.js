const { registerArticleAiHandlers } = require('./articles.ai');
const express = require('express');
const articlesService = require('./articles.service');
const contentRepo = require('./content.repository');
const ArticlesApiController = require('./articles.api.controller');
const webCtrl = require('./articles.web.controller');
const trRepo = require('../../core/i18n/translations.repository');
const { requireRole } = require('../../core/auth/auth.middleware');

const adminRouter = express.Router();
adminRouter.get('/', webCtrl.dashboardPage);
adminRouter.get('/articles/new', webCtrl.articleEditorPage);
adminRouter.get('/articles/:id/edit', webCtrl.articleEditorPage);
adminRouter.get('/info-pages', requireRole('admin', 'moderator'), webCtrl.infoPagesAdmin);

const publicRouter = express.Router();
publicRouter.get('/', webCtrl.homePage);
publicRouter.get('/category/:alias', webCtrl.categoryPage);
publicRouter.get('/article/:id-:alias', webCtrl.articlePage);
publicRouter.get('/article/:id', webCtrl.articlePage);
publicRouter.get('/archive/:year', webCtrl.archivePage);
publicRouter.get('/search', webCtrl.searchPage);
publicRouter.get('/info/:alias', webCtrl.infoPage);

function init(app, context) {
  registerArticleAiHandlers(context);
  context.apiControllers.register('articles.api.controller', ArticlesApiController);

  trRepo.registerTranslatableEntity('article', {
    table: 'article_translations',
    fk: 'article_id',
    hasSlug: true,
    hasSeo: true,
    fields: ['title', 'slug', 'introtext', 'fulltext', 'meta_title', 'meta_description', 'meta_keywords', 'og_image', 'noindex']
  });

  context.services.register('articles', {
    listForAdmin: articlesService.listForAdmin,
    listInfoPages: articlesService.listInfoPages,
    findById: contentRepo.findById,
    findByIssue: contentRepo.findByIssue,
    findUnassignedInPeriod: contentRepo.findUnassignedInPeriod,
    getTitlesByIds: async (ids) => {
      const clean = Array.isArray(ids) ? ids.map(Number).filter(Boolean) : [];
      if (!clean.length) return {};
      const { rows } = await context.db.query(
        `SELECT DISTINCT ON (article_id) article_id, title FROM ${context.db.t('article_translations')} WHERE article_id = ANY($1::int[]) ORDER BY article_id, id ASC`,
        [clean]
      );
      return Object.fromEntries(rows.map((r) => [r.article_id, r.title]));
    }
  });

  if (context.registry) {
    context.registry.add('shellData', 'articles', async ({ res, lang, cfg }) => {
      try {
        const [mostRead, years] = await Promise.all([
          contentRepo.findMostRead(Number(cfg.widget_most_read_limit) || 5, lang),
          contentRepo.findArchiveYears()
        ]);
        res.locals.mostRead = mostRead;
        res.locals.years = years;
      } catch {}
    });

    const resolveArticleLink = async ({ data, targetId, prefix, langObj }) => {
      const art = await contentRepo.findById(targetId, langObj?.sef || null, { includeUnpublished: true });
      if (!art) return '#';
      const slug = art.slug || art.alias;
      return data.type === 'info_page' ? `${prefix}/info/${slug}` : `${prefix}/article/${art.id}-${slug}`;
    };

    context.registry.add('menuLinkTypes', 'article', resolveArticleLink);
    context.registry.add('menuLinkTypes', 'info_page', resolveArticleLink);
  }
}

module.exports = {
  init,
  adminRouter,
  publicRouter
};
