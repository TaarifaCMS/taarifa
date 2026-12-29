const sanitizeHtml = require('sanitize-html');
const db = require('../../core/database/pool');
const trRepo = require('../../core/i18n/translations.repository');
const contentRepo = require('./content.repository');
const { resolveAlias } = require('../../core/utils/slugify');
const { BadRequestError, NotFoundError } = require('../../core/server/AppError');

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

async function listInfoPages(lang = null) {
  if (!lang) {
    return contentRepo.findAllInfoPagesForAdmin();
  }
  const [advertisers, contacts] = await Promise.all([
    contentRepo.findByAlias('advertisers', lang),
    contentRepo.findByAlias('contacts', lang)
  ]);
  return [advertisers, contacts].filter(Boolean);
}

async function getArticleById(id, lang = null, options = {}) {
  const article = await contentRepo.findById(Number(id), lang, options);
  if (!article) throw new NotFoundError({ code: 'article_not_found' });
  return article;
}

async function createArticle(data, context = null) {
  const cleanData = sanitizeArticlePayload(data);
  const slug = resolveAlias(cleanData.slug || cleanData.alias, cleanData.title);
  const created = await contentRepo.create({ ...cleanData, slug, alias: slug, state: cleanData.state ?? 0 });
  if (created && created.id && context?.events) {
    context.events.emit('article.saved', { article: created, data: cleanData });
  }
  return created;
}

async function setArticleState(id, state, context = null) {
  const updated = await contentRepo.updateState(Number(id), Number(state));
  if (!updated) throw new NotFoundError({ code: 'article_not_found' });
  if (context?.events) {
    context.events.emit('article.state_changed', { id: Number(id), state: Number(state) });
  }
  return updated;
}

async function updateArticle(id, data, context = null) {
  const cleanData = sanitizeArticlePayload(data);
  const slug = resolveAlias(cleanData.slug || cleanData.alias, cleanData.title);
  const updated = await contentRepo.update(Number(id), { ...cleanData, slug, alias: slug });
  if (!updated) throw new NotFoundError({ code: 'article_not_found' });
  if (context?.events) {
    context.events.emit('article.saved', { article: updated, data: cleanData });
  }
  return updated;
}

async function deleteArticle(id, context = null) {
  const artId = Number(id);
  const ok = await contentRepo.remove(artId);
  if (!ok) throw new NotFoundError({ code: 'article_not_found' });
  if (context?.events) {
    context.events.emit('article.deleted', { id: artId });
  }
  return { deleted: true };
}

async function deleteArticleTranslation(id, lang) {
  const artId = Number(id);
  const article = await contentRepo.findById(artId);
  if (!article) throw new NotFoundError({ code: 'article_not_found' });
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
  sanitizeArticlePayload,
  deleteArticleTranslation,
  listArticles,
  listForAdmin,
  listInfoPages,
  getArticleById,
  createArticle,
  setArticleState,
  updateArticle,
  deleteArticle
};
