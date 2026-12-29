const aiSeoService = require('./ai-seo.service');
const { wrapController } = require('../../core/server/asyncHandler');

const AiSeoApiController = wrapController({
  async getAiSeoAudit(req, res) {
    res.set('Cache-Control', 'no-store');
    res.json(await aiSeoService.getSeoAudit());
  },

  async generateArticleSeoByAi(req, res) {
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
    res.json(await aiSeoService.batchEnqueueSeo(body.items || [], {
      userId: req.session?.adminUser?.id || null
    }));
  }
});

module.exports = AiSeoApiController;
