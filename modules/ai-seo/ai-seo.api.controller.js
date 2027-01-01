const aiSeoService = require('./ai-seo.service');
const { wrapController } = require('../../core/server/asyncHandler');

const db = require('../../core/database/pool');
const { ForbiddenError, NotFoundError } = require('../../core/server/AppError');

async function assertAuthorSeoAccess(req, res, articleId) {
  const actor = req.session?.adminUser;
  if (!actor || actor.role !== 'author') return;
  const { rows } = await db.query(`SELECT id, created_by, state FROM ${db.t('articles')} WHERE id = $1`, [Number(articleId)]);
  const art = rows[0];
  if (!art) throw new NotFoundError({ code: 'article_not_found' });
  if (Number(art.created_by) !== Number(actor.id)) {
    throw new ForbiddenError({ code: 'author_own_articles_only' });
  }
  const premod = String(res.locals?.siteConfig?.author_premoderation_enabled ?? '1') !== '0';
  if (premod && Number(art.state) === 1) {
    throw new ForbiddenError({ code: 'author_cannot_edit_published' });
  }
}

const AiSeoApiController = wrapController({
  async getAiSeoAudit(req, res) {
    res.set('Cache-Control', 'no-store');
    res.json(await aiSeoService.getSeoAudit());
  },

  async generateArticleSeoByAi(req, res) {
    await assertAuthorSeoAccess(req, res, req.params.id);
    const body = req.body || {};
    res.json(await aiSeoService.generateArticleSeo(req.params.id, {
      lang: body.lang || '',
      asyncQueue: Boolean(body.async),
      userId: req.session?.adminUser?.id || null
    }));
  },

  async generateCategorySeoByAi(req, res) {
    const body = req.body || {};
    const previewData = body.preview ? {
      title: body.title || '',
      intro_text: body.intro_text || '',
      description: body.description || ''
    } : null;
    res.json(await aiSeoService.generateCategorySeo(req.params.id, {
      lang: body.lang || '',
      asyncQueue: Boolean(body.async),
      previewData,
      userId: req.session?.adminUser?.id || null
    }));
  },

  async generatePollSeoByAi(req, res) {
    const body = req.body || {};
    res.json(await aiSeoService.generatePollSeo(req.params.id, {
      lang: body.lang || '',
      asyncQueue: Boolean(body.async),
      userId: req.session?.adminUser?.id || null
    }));
  },

  async generateHomepageSeoByAi(req, res) {
    res.json(await aiSeoService.generateHomepageSeo({
      userId: req.session?.adminUser?.id || null
    }));
  },

  async batchGenerateSeoByAi(req, res) {
    const body = req.body || {};
    const actor = req.session?.adminUser;
    if (actor && actor.role === 'author') {
      for (const item of (body.items || [])) {
        if (!item.entity_type || item.entity_type === 'article') {
          await assertAuthorSeoAccess(req, res, item.entity_id);
        } else {
          throw new ForbiddenError({ code: 'forbidden' });
        }
      }
    }
    res.json(await aiSeoService.batchEnqueueSeo(body.items || [], {
      userId: req.session?.adminUser?.id || null
    }));
  }
});

module.exports = AiSeoApiController;
