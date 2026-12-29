const commentsService = require('./comments.service');
const { wrapController } = require('../../core/server/asyncHandler');

const CommentsApiController = wrapController({
  async listComments(req, res) {
    res.json(await commentsService.listCommentsForAdmin(150, req.app?.locals?.context));
  },

  async createComment(req, res) {
    const sessionUser = req.session?.user || req.session?.adminUser;
    const created = await commentsService.createComment(
      {
        sessionUser,
        articleId: req.body.article_id,
        body: req.body.body,
        ipAddress: req.ip || ''
      },
      req.app?.locals?.context
    );
    res.status(201).json(created);
  },

  async setCommentState(req, res) {
    res.json(await commentsService.setCommentState(req.params.id, req.body.state));
  },

  async deleteComment(req, res) {
    await commentsService.deleteComment(req.params.id);
    res.json({ ok: true });
  }
});

module.exports = CommentsApiController;
