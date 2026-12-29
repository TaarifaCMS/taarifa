const commentRepo = require('./comment.repository');
const settingsService = require('../../core/settings');
const userRepo = require('../../core/auth/user.repository');
const {
  BadRequestError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError
} = require('../../core/server/AppError');

async function listCommentsForAdmin(limit = 150, context = null) {
  const rows = await commentRepo.findAllForAdmin(limit);
  const articlesSvc = context?.services?.get('articles');
  if (articlesSvc && typeof articlesSvc.getTitlesByIds === 'function' && rows.length > 0) {
    const ids = [...new Set(rows.map((r) => r.article_id).filter(Boolean))];
    const titles = await articlesSvc.getTitlesByIds(ids);
    for (const r of rows) {
      if (titles[r.article_id]) r.article_title = titles[r.article_id];
    }
  }
  return rows;
}

async function listApprovedForArticle(articleId) {
  return commentRepo.findApprovedByArticle(articleId);
}

async function listMostDiscussed(limit = 3, lang = 'en') {
  return commentRepo.findMostDiscussed(limit, lang);
}

function validateCommentPayload({ sessionUser, freshUser, cfg, article, body }) {
  if (!sessionUser) {
    throw new UnauthorizedError({ code: 'comment_auth_required' });
  }
  if (!freshUser || Number(freshUser.block) === 1) {
    throw new ForbiddenError({ code: 'user_blocked' });
  }
  if (freshUser.banned_until && new Date(freshUser.banned_until) > new Date()) {
    throw new ForbiddenError({
      code: 'comment_user_banned',
      params: { until: new Date(freshUser.banned_until).toISOString() }
    });
  }
  if (cfg.comments_enabled === '0') {
    throw new ForbiddenError({ code: 'comments_disabled' });
  }
  if (!article || article.state !== 1 || Number(article.allow_comments) === 0) {
    throw new ForbiddenError({ code: 'article_comments_forbidden' });
  }
  const commentBody = String(body || '').trim();
  if (!commentBody) {
    throw new BadRequestError({ code: 'comment_empty' });
  }
  return {
    commentBody,
    state: cfg.comments_moderation === '0' ? 1 : 0
  };
}

async function createComment({ sessionUser, articleId, body, ipAddress = '' }, context = null) {
  if (!sessionUser) {
    throw new UnauthorizedError({ code: 'comment_auth_required' });
  }

  const freshUser = await userRepo.findById(sessionUser.id);
  const cfg = await settingsService.getSettings();
  const articlesSvc = context?.services?.get('articles');
  const article = articlesSvc && typeof articlesSvc.findById === 'function'
    ? await articlesSvc.findById(Number(articleId))
    : null;

  const { commentBody, state } = validateCommentPayload({
    sessionUser,
    freshUser,
    cfg,
    article,
    body
  });

  return commentRepo.create({
    article_id: article.id,
    user_id: freshUser.id,
    author_name: String(freshUser.name || freshUser.username || 'User').trim(),
    author_email: String(freshUser.email || '').trim(),
    body: commentBody,
    state,
    ip_address: ipAddress
  });
}

async function setCommentState(id, state) {
  const updated = await commentRepo.updateState(Number(id), Number(state));
  if (!updated) throw new NotFoundError({ code: 'comment_not_found' });
  return updated;
}

async function deleteComment(id) {
  await commentRepo.remove(Number(id));
}

module.exports = {
  validateCommentPayload,
  listCommentsForAdmin,
  listApprovedForArticle,
  listMostDiscussed,
  createComment,
  setCommentState,
  deleteComment
};
