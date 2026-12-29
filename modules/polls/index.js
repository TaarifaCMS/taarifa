const path = require('path');
const ejs = require('ejs');
const { registerPollAiHandlers } = require('./polls.ai');
const express = require('express');
const pollsService = require('./polls.service');
const PollsApiController = require('./polls.api.controller');
const { requireRole } = require('../../core/auth/auth.middleware');
const themesService = require('../../core/theme-engine/themes.service');
const trRepo = require('../../core/i18n/translations.repository');
const { getSiteOrigin } = require('../../core/theme-engine/siteUrl');
const { buildAlternateLinks } = require('../../core/theme-engine/alternates');
const { renderModuleAdminPage, renderThemePage } = require('../../core/theme-engine/viewRenderer');
const { wrapController } = require('../../core/server/asyncHandler');

const webCtrl = wrapController({
  async pollsAdminPage(req, res) {
    const lang = res.locals.currentLang || 'en';
    const polls = await pollsService.listPollsAdmin(lang);
    const articlesSvc = req.app?.locals?.context?.services?.get('articles');
    if (articlesSvc && typeof articlesSvc.getTitlesByIds === 'function') {
      const ids = polls.map((p) => p.article_id).filter(Boolean);
      const titlesMap = await articlesSvc.getTitlesByIds(ids, lang);
      for (const p of polls) {
        if (p.article_id && titlesMap[p.article_id]) {
          p.article_title = titlesMap[p.article_id];
        }
      }
    }

    const activeTheme = res.locals.siteConfig?.active_theme || 'default';
    const layoutSlots = themesService.getThemeLayoutSlots(activeTheme, lang);

    renderModuleAdminPage(req, res, 'polls', 'index', {
      activeTab: 'polls',
      polls,
      layoutSlots
    });
  },

  async pollPublicPage(req, res) {
    const lang = res.locals.currentLang || 'en';
    const defaultLang = res.locals.defaultLang || 'en';
    const voterHash = pollsService.buildVoterHash(req);
    const user = req.session?.user || null;

    const poll = await pollsService.getPollForPublic(req.params.id, lang, { user, voterHash });

    const cfg = res.locals.siteConfig || {};
    const origin = getSiteOrigin(req, res);
    const subPath = poll.slug ? `/poll/${poll.id}-${poll.slug}` : `/poll/${poll.id}`;
    const canonicalUrl = `${origin}${subPath}`;

    const alternateLinks = buildAlternateLinks({
      translations: poll.translations,
      defaultLang,
      origin,
      buildSubPath: (tr) => (tr.slug ? `/poll/${poll.id}-${tr.slug}` : `/poll/${poll.id}`)
    });

    res.locals.alternateLinks = alternateLinks;
    res.locals.canonicalPath = subPath;

    renderThemePage(req, res, 'poll', {
      pageTitle: res.locals.buildPageTitle ? res.locals.buildPageTitle(poll.meta_title || poll.title) : (poll.meta_title || poll.title),
      metaDesc: poll.meta_description || poll.description || cfg.metadesc || '',
      metaKey: poll.meta_keywords || cfg.metakey || '',
      canonicalUrl,
      alternateLinks,
      poll
    });
  }
});

const adminRouter = express.Router();
adminRouter.get('/polls', requireRole('admin', 'moderator', 'author'), webCtrl.pollsAdminPage);

const publicRouter = express.Router();
publicRouter.get('/poll/:id-:alias', webCtrl.pollPublicPage);
publicRouter.get('/poll/:id', webCtrl.pollPublicPage);

function init(app, context) {
  app.use('/admin', async (req, res, next) => {
    try {
      const url = String(req.originalUrl || req.path || '');
      if (url.startsWith('/admin/articles')) {
        const modalTpl = path.join(__dirname, 'views/admin/_poll-editor-modal.ejs');
        const html = await ejs.renderFile(modalTpl, {
          siteConfig: {},
          availableLocales: [],
          ...res.locals,
          layoutSlots: []
        });
        if (!Array.isArray(res.locals.adminFooterHtml)) res.locals.adminFooterHtml = [];
        res.locals.adminFooterHtml.push(html);
      }
    } catch (e) {
      console.warn('[polls] modal render failed:', e.message);
    }
    next();
  });
  if (context.registry) {
    context.registry.add('shellData', 'polls-admin-modal', async ({ req, res }) => {
      const url = String(req.originalUrl || req.path || '');
      if (!url.startsWith('/admin') || url.startsWith('/admin/polls')) return;
      const modalTpl = path.join(__dirname, 'views/admin/_poll-editor-modal.ejs');
      const html = await ejs.renderFile(modalTpl, {
        siteConfig: {},
        availableLocales: [],
        ...res.locals,
        layoutSlots: []
      });
      if (!Array.isArray(res.locals.adminFooterHtml)) res.locals.adminFooterHtml = [];
      res.locals.adminFooterHtml.push(html);
    });
  }

  registerPollAiHandlers(context);
  context.apiControllers.register('polls.api.controller', PollsApiController);

  trRepo.registerTranslatableEntity('poll', {
    table: 'poll_translations',
    fk: 'poll_id',
    hasSlug: true,
    hasSeo: true,
    fields: ['title', 'slug', 'description', 'meta_title', 'meta_description', 'meta_keywords']
  });

  context.services.register('polls', {
    getPollForPublic: pollsService.getPollForPublic,
    getPollsForPosition: pollsService.getPollsForPosition,
    bindPollToArticle: async (pollId, articleId) => {
      if (!pollId) return;
      await pollsService.updatePoll(pollId, { scope: 'article', article_id: articleId, position: 'none' }, { role: 'admin' });
    }
  });

  context.registry.add('shellData', 'polls', async ({ req, res, lang }) => {
    const voterHash = pollsService.buildVoterHash(req);
    const user = req.session?.user || null;
    const positions = ['left', 'right', 'center_top', 'center_bottom', 'bottom'];
    const map = {};
    for (const pos of positions) {
      map[pos] = await pollsService.getPollsForPosition(pos, lang, { user, voterHash });
    }
    res.locals.pollsByPosition = map;
  });

  context.registry.add('contentTags', 'poll', {
    pattern: /\[\[poll:(\d+)\]\]/g,
    async resolve(pollId, { req, lang }) {
      const voterHash = pollsService.buildVoterHash(req);
      const user = req.session?.user || null;
      return pollsService.getPollForPublic(Number(pollId), lang, { user, voterHash });
    }
  });
}

module.exports = {
  init,
  adminRouter,
  publicRouter
};
