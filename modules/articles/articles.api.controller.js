const articlesService = require('./articles.service');
const { wrapController } = require('../../core/server/asyncHandler');

const ArticlesApiController = wrapController({
  async listArticles(req, res) {
    res.json(await articlesService.listArticles(req.query));
  },

  async createArticle(req, res) {
    const created = await articlesService.createArticle(req.body, req.app?.locals?.context, req.session?.adminUser);
    res.status(201).json(created);
  },

  async getArticleById(req, res) {
    const isStaff = Boolean(req.session?.adminUser && ['admin', 'moderator', 'author'].includes(req.session.adminUser.role));
    res.json(await articlesService.getArticleById(req.params.id, null, { includeUnpublished: isStaff }));
  },

  async updateArticle(req, res) {
    res.json(await articlesService.updateArticle(req.params.id, req.body, req.app?.locals?.context, req.session?.adminUser));
  },

  async setArticleState(req, res) {
    res.json(await articlesService.setArticleState(req.params.id, req.body.state, req.app?.locals?.context, req.session?.adminUser));
  },

  async deleteArticle(req, res) {
    const permanent = req.query?.permanent === '1' || req.query?.permanent === 'true';
    res.json(await articlesService.deleteArticle(req.params.id, req.app?.locals?.context, { permanent, actor: req.session?.adminUser }));
  },

  async deleteArticleTranslation(req, res) {
    res.json(await articlesService.deleteArticleTranslation(req.params.id, req.params.lang, req.session?.adminUser));
  }
});

module.exports = ArticlesApiController;
