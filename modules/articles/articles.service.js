const sanitizeHtml = require('sanitize-html');
const db = require('../../core/database/pool');
const trRepo = require('../../core/i18n/translations.repository');
const contentRepo = require('./content.repository');
const { resolveAlias } = require('../../core/utils/slugify');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../../core/server/AppError');

const ARTICLE_SANITIZE_OPTIONS = {
  allowedTags: sanitizeHtml.defaults.allowedTags.concat([
    'img', 'figure', 'figcaption', 'iframe', 'video', 'audio', 'source',
    'h1', 'h2', 'span', 'div', 'u', 's', 'del', 'ins', 'sub', 'sup', 'hr', 'br'
  ]),
  allowedAttributes: {
    ...sanitizeHtml.defaults.allowedAttributes,
    '*': ['id', 'class', 'style', 'data-*'],
    a: ['href', 'name', 'target', 'rel', 'title'],
    img: ['src', 'srcset', 'alt', 'title', 'width', 'height', 'loading'],
    iframe: ['src', 'width', 'height', 'frameborder', 'allow', 'allowfullscreen', 'title'],
    video: ['src', 'controls', 'width', 'height', 'poster', 'preload'],
    audio: ['src', 'controls', 'preload'],
    source: ['src', 'type']
  },
  allowedStyles: {
    '*': {
      color: [/.*/],
      'background-color': [/.*/],
      'text-align': [/^(left|right|center|justify)$/],
      'font-size': [/^\d+(px|em|rem|%)$/],
      width: [/^\d+(px|%)$/],
      'shape-outside': [/^url\(['"]?\/(?:images\/)?uploads\/[^)'"]+['"]?\)$/],
      'shape-image-threshold': [/^(0(\.\d+)?|1(\.0+)?)$/],
      'shape-margin': [/^\d+px$/]
    }
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesAppliedToAttributes: ['href', 'src'],
  allowProtocolRelative: false
};

function sanitizeArticlePayload(data = {}) {
  const next = { ...data };
  if (next.introtext !== undefined) {
    next.introtext = sanitizeHtml(String(next.introtext || ''), ARTICLE_SANITIZE_OPTIONS);
  }
  if (next.fulltext !== undefined) {
    next.fulltext = sanitizeHtml(String(next.fulltext || ''), ARTICLE_SANITIZE_OPTIONS);
  }
  return next;
}

async function listArticles(query) {
  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 15;
  const { items, total } = await contentRepo.findPaginated({
    catid: query.catid ? Number(query.catid) : null,
    q: query.q || '',
    lang: query.lang || 'en',
    page,
    limit
  });
  return { items, total, page, limit };
}

async function listForAdmin(limit = 100) {
  return contentRepo.findAllForAdmin(limit);
}

async function getArticleById(id, lang = null, options = {}) {
  const article = await contentRepo.findById(Number(id), lang, options);
  if (!article) throw new NotFoundError({ code: 'article_not_found' });
  if (!options.includeUnpublished && !isArticlePubliclyVisible(article)) {
    throw new NotFoundError({ code: 'article_not_found' });
  }
  return article;
}

function assertArticleWriteAccess(actor, existingArticle = null, nextState = null, premoderation = true) {
  if (!actor || actor.role !== 'author') return;
  if (existingArticle && Number(existingArticle.created_by) !== Number(actor.id)) {
    throw new ForbiddenError({ code: 'author_own_articles_only' });
  }
  if (premoderation && existingArticle && Number(existingArticle.state) === 1) {
    throw new ForbiddenError({ code: 'author_cannot_edit_published' });
  }
  if (premoderation && nextState !== null && Number(nextState) === 1) {
    throw new ForbiddenError({ code: 'author_cannot_publish' });
  }
}

async function createArticle(data, context = null, { actor = null, premoderation = true } = {}) {
  const cleanData = sanitizeArticlePayload(data);
  const initialState = cleanData.state ?? 0;
  assertArticleWriteAccess(actor, null, initialState, premoderation);
  const slug = resolveAlias(cleanData.slug || cleanData.alias, cleanData.title);
  const createdBy = actor && actor.id ? Number(actor.id) : (Number(cleanData.created_by) || 0);
  const created = await contentRepo.create({ ...cleanData, created_by: createdBy, slug, alias: slug, state: initialState });
  if (created && created.id && context?.events) {
    context.events.emit('article.saved', { article: created, data: cleanData });
  }
  return created;
}

async function setArticleState(id, state, context = null, { actor = null, premoderation = true } = {}) {
  const existing = await contentRepo.findById(Number(id));
  if (!existing) throw new NotFoundError({ code: 'article_not_found' });
  assertArticleWriteAccess(actor, existing, Number(state), premoderation);
  const updated = await contentRepo.updateState(Number(id), Number(state));
  if (!updated) throw new NotFoundError({ code: 'article_not_found' });
  if (context?.events) {
    context.events.emit('article.state_changed', { id: Number(id), state: Number(state) });
  }
  return updated;
}

async function updateArticle(id, data, context = null, { actor = null, premoderation = true } = {}) {
  const existing = await contentRepo.findById(Number(id));
  if (!existing) throw new NotFoundError({ code: 'article_not_found' });
  const cleanData = sanitizeArticlePayload(data);
  assertArticleWriteAccess(actor, existing, cleanData.state !== undefined ? Number(cleanData.state) : null, premoderation);
  const slug = resolveAlias(cleanData.slug || cleanData.alias, cleanData.title);
  const updated = await contentRepo.update(Number(id), { ...cleanData, slug, alias: slug });
  if (!updated) throw new NotFoundError({ code: 'article_not_found' });
  if (context?.events) {
    context.events.emit('article.saved', { article: updated, data: cleanData });
  }
  return updated;
}

function isArticlePubliclyVisible(article, now = new Date()) {
  if (!article || Number(article.state) !== 1) return false;
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  if (article.publish_up && new Date(article.publish_up).getTime() > nowMs) return false;
  if (article.publish_down && new Date(article.publish_down).getTime() <= nowMs) return false;
  return true;
}

async function deleteArticle(id, context = null, { permanent = false, actor = null } = {}) {
  const artId = Number(id);
  const existing = await contentRepo.findById(artId);
  if (!existing) throw new NotFoundError({ code: 'article_not_found' });
  assertArticleWriteAccess(actor, existing, null, true);

  if (!permanent && Number(existing.state) !== -2) {
    const trashed = await contentRepo.updateState(artId, -2);
    if (context?.events) {
      context.events.emit('article.state_changed', { id: artId, state: -2 });
    }
    return { trashed: true, deleted: false, article: trashed };
  }

  const ok = await contentRepo.remove(artId);
  if (!ok) throw new NotFoundError({ code: 'article_not_found' });
  if (context?.events) {
    context.events.emit('article.deleted', { id: artId });
  }
  return { deleted: true, trashed: false };
}

async function deleteArticleTranslation(id, lang, actor = null) {
  const artId = Number(id);
  const article = await contentRepo.findById(artId);
  if (!article) throw new NotFoundError({ code: 'article_not_found' });
  assertArticleWriteAccess(actor, article, null, true);
  const langObj = await trRepo.resolveLanguage(lang);
  if (Number(langObj.lang_id) === Number(article.original_language_id)) {
    throw new BadRequestError({ code: 'cannot_delete_original_translation' });
  }
  await db.query(
    `DELETE FROM ${db.t('article_translations')} WHERE article_id = $1 AND language_id = $2`,
    [artId, langObj.lang_id]
  );
  return { deleted: true };
}

module.exports = {
  assertArticleWriteAccess,
  sanitizeArticlePayload,
  isArticlePubliclyVisible,
  deleteArticleTranslation,
  listArticles,
  listForAdmin,
  getArticleById,
  createArticle,
  setArticleState,
  updateArticle,
  deleteArticle
};
