const aiTranslatorService = require('./ai-translator.service');
const { wrapController } = require('../../core/server/asyncHandler');

const db = require('../../core/database/pool');
const { ForbiddenError, NotFoundError } = require('../../core/server/AppError');

async function assertAuthorArticleAccess(req, res, articleId, { publishing = false } = {}) {
  const actor = req.session?.adminUser;
  if (!actor || actor.role !== 'author') return;
  const { rows } = await db.query(`SELECT id, created_by, state FROM ${db.t('articles')} WHERE id = $1`, [Number(articleId)]);
  const art = rows[0];
  if (!art) throw new NotFoundError({ code: 'article_not_found' });
  if (Number(art.created_by) !== Number(actor.id)) {
    throw new ForbiddenError({ code: 'author_own_articles_only' });
  }
  const premod = String(res.locals?.siteConfig?.author_premoderation_enabled ?? '1') !== '0';
  if (premod && publishing) {
    throw new ForbiddenError({ code: 'author_cannot_publish' });
  }
}

const AiTranslatorApiController = wrapController({
  async getAiTranslatorSettings(req, res) {
    res.json(await aiTranslatorService.getAiSettings());
  },

  async updateAiTranslatorSettings(req, res) {
    res.json(await aiTranslatorService.updateAiSettings(req.body));
  },

  async testAiTranslatorConnection(req, res) {
    res.json(await aiTranslatorService.testConnection(req.body));
  },

  async listAiProviderModels(req, res) {
    res.json(await aiTranslatorService.fetchAvailableModels(req.body));
  },

  async listAiTranslationJobs(req, res) {
    res.set('Cache-Control', 'no-store');
    const group = String(req.query.group || '').trim();
    let entityTypes = null;
    if (group === 'translator') {
      entityTypes = ['article', 'category', 'menu', 'poll'];
    } else if (group === 'seo') {
      entityTypes = ['seo_article', 'seo_category', 'seo_poll'];
    }
    const jobs = await aiTranslatorService.listQueueJobs({
      sinceId: req.query.since_id,
      limit: req.query.limit,
      entityTypes
    });
    res.json({ jobs });
  },

  async cancelAiTranslationJob(req, res) {
    const job = await aiTranslatorService.cancelJob(req.params.id);
    res.json({ ok: true, job });
  },

  async retryAiTranslationJob(req, res) {
    const job = await aiTranslatorService.retryJob(req.params.id);
    res.json({ ok: true, job });
  },

  async clearCompletedAiJobs(req, res) {
    res.json(await aiTranslatorService.clearFinishedJobs());
  },

  async listUntranslatedContent(req, res) {
    res.json(await aiTranslatorService.getUntranslatedGrouped());
  },

  async publishArticleTranslation(req, res) {
    await assertAuthorArticleAccess(req, res, req.params.id, { publishing: true });
    res.json(await aiTranslatorService.publishArticleTranslation(req.params.id, req.params.lang));
  },

  async translateArticleByAi(req, res) {
    await assertAuthorArticleAccess(req, res, req.params.id, { publishing: false });
    res.json(await aiTranslatorService.translateEntity('article', req.params.id, req.body.target_languages, {
      asyncQueue: req.body.async !== false,
      forceOverwrite: Boolean(req.body.force_overwrite),
      userId: req.session?.adminUser?.id || null
    }));
  },

  async translateCategoryByAi(req, res) {
    res.json(await aiTranslatorService.translateEntity('category', req.params.id, req.body.target_languages, {
      asyncQueue: req.body.async !== false,
      forceOverwrite: Boolean(req.body.force_overwrite),
      userId: req.session?.adminUser?.id || null
    }));
  },

  async translatePollByAi(req, res) {
    res.json(await aiTranslatorService.translateEntity('poll', req.params.id, req.body.target_languages, {
      asyncQueue: req.body.async !== false,
      forceOverwrite: Boolean(req.body.force_overwrite),
      userId: req.session?.adminUser?.id || null
    }));
  },

  async translateMenuItemByAi(req, res) {
    res.json(await aiTranslatorService.translateEntity('menu', req.params.id, req.body.target_languages, {
      asyncQueue: req.body.async !== false,
      forceOverwrite: Boolean(req.body.force_overwrite),
      userId: req.session?.adminUser?.id || null
    }));
  }
});

module.exports = AiTranslatorApiController;
