const express = require('express');
const commentsService = require('./comments.service');
const commentRepo = require('./comment.repository');
const CommentsApiController = require('./comments.api.controller');
const { requireRole } = require('../../core/auth/auth.middleware');
const { renderModuleAdminPage } = require('../../core/theme-engine/viewRenderer');
const { wrapController } = require('../../core/server/asyncHandler');

const webCtrl = wrapController({
  async commentsPage(req, res) {
    const comments = await commentsService.listCommentsForAdmin(150, req.app?.locals?.context);
    renderModuleAdminPage(req, res, 'comments', 'index', {
      activeTab: 'comments',
      comments
    });
  }
});

const adminRouter = express.Router();
adminRouter.get('/comments', requireRole('admin', 'moderator'), webCtrl.commentsPage);

function init(app, context) {
  context.apiControllers.register('comments.api.controller', CommentsApiController);

  context.services.register('comments', {
    listApprovedForArticle: commentsService.listApprovedForArticle,
    listMostDiscussed: commentsService.listMostDiscussed
  });

  if (context.events) {
    context.events.on('article.deleted', async ({ id }) => {
      try {
        await commentRepo.removeByArticleId(id);
      } catch {}
    });
  }

  if (context.registry) {
    context.registry.add('shellData', 'comments', async ({ res, lang, cfg }) => {
      try {
        res.locals.mostDiscussed = await commentsService.listMostDiscussed(
          Number(cfg.widget_most_discussed_limit) || 3,
          lang
        );
      } catch {
        res.locals.mostDiscussed = [];
      }
    });
  }
}

module.exports = {
  init,
  adminRouter
};
