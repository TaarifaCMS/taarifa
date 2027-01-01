const ejs = require('ejs');
const articlesService = require('./articles.service');
const contentRepo = require('./content.repository');
const { buildLangPath } = require('../../core/i18n/urls');
const { formatNewspaperDate } = require('../../core/utils/dateFormatter');
const { renderModuleAdminPage, renderThemePage } = require('../../core/theme-engine/viewRenderer');
const { resolveThemeView } = require('../../core/theme-engine/themeResolver');
const { wrapController } = require('../../core/server/asyncHandler');

function mapArticlesDates(items, lang) {
  return items.map((art) => ({
    ...art,
    formattedDate: formatNewspaperDate(art.created, lang)
  }));
}

async function renderContentTags(html, req, res) {
  let result = String(html || '');
  const ctx = req.app?.locals?.context;
  if (!result || !ctx?.registry) return result;

  const tagHandlers = ctx.registry.getAll('contentTags');
  const lang = res.locals.currentLang || 'en';

  for (const [tagName, handler] of tagHandlers.entries()) {
    if (!handler || !handler.pattern || typeof handler.resolve !== 'function') continue;
    const matches = [...result.matchAll(handler.pattern)];
    if (matches.length === 0) continue;

    const seen = new Set();
    for (const m of matches) {
      const tagId = m[1];
      if (seen.has(tagId)) continue;
      seen.add(tagId);
      try {
        const resolved = await handler.resolve(tagId, { req, res, lang, context: ctx });
        if (tagName === 'poll' && resolved) {
          const tplPath = resolveThemeView(res.locals.activeTheme, 'partials/position-modules/poll-card.ejs');
          const rendered = await ejs.renderFile(tplPath, { ...res.locals, poll: resolved, standalone: false });
          result = result.replace(new RegExp(`\\[\\[poll:${tagId}\\]\\]`, 'gi'), rendered);
        } else if (typeof resolved === 'string') {
          result = result.replace(new RegExp(`\\[\\[${tagName}:${tagId}\\]\\]`, 'gi'), resolved);
        }
      } catch {
        result = result.replace(new RegExp(`\\[\\[${tagName}:${tagId}\\]\\]`, 'gi'), '');
      }
    }
  }

  return result;
}

async function renderArticleListPage(req, res, { queryFilters, heading, baseUrl, searchQuery, category = null, extraData = {} }) {
  const lang = res.locals.currentLang || 'en';
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = parseInt(res.locals.siteConfig?.items_per_page, 10) || 15;
  const { items, total } = queryFilters
    ? await contentRepo.findPaginated({ ...queryFilters, lang, page, limit })
    : { items: [], total: 0 };

  renderThemePage(req, res, 'list', {
    pageTitle: res.locals.buildPageTitle(heading),
    listHeading: heading,
    ...(searchQuery !== undefined ? { searchQuery } : {}),
    ...(category ? { category } : {}),
    articles: mapArticlesDates(items, lang),
    page,
    totalPages: Math.ceil(total / limit),
    baseUrl,
    ...extraData
  });
}

module.exports = wrapController({
  async dashboardPage(req, res) {
    const articles = await articlesService.listForAdmin(100);
    renderModuleAdminPage(req, res, 'articles', 'dashboard', {
      activeTab: 'dashboard',
      articles
    });
  },

  async articleEditorPage(req, res) {
    const ctx = req.app?.locals?.context;
    const issuesSvc = ctx?.services?.get('issues');

    const [categories, issues, baseArticle] = await Promise.all([
      ctx?.categories ? ctx.categories.listAll('articles') : [],
      issuesSvc && typeof issuesSvc.listIssues === 'function' ? issuesSvc.listIssues() : [],
      req.params.id ? contentRepo.findById(Number(req.params.id)) : null
    ]);
    const translations = baseArticle
      ? await contentRepo.findTranslationsByArticleId(baseArticle.id)
      : [];

    const editLang = String(req.query.edit_lang || '').trim();
    const copySource = String(req.query.copy || '') === '1';
    const activeTr = editLang
      ? translations.find((tr) => String(tr.lang_sef || tr.language).toLowerCase() === editLang.toLowerCase())
      : null;

    let article = baseArticle;
    if (baseArticle && activeTr) {
      article = {
        ...baseArticle,
        lang_sef: activeTr.lang_sef,
        language: activeTr.language,
        title: activeTr.title,
        slug: activeTr.slug,
        alias: activeTr.slug,
        introtext: activeTr.introtext,
        fulltext: activeTr.fulltext,
        meta_title: activeTr.meta_title,
        meta_description: activeTr.meta_description,
        meta_keywords: activeTr.meta_keywords || '',
        metadesc: activeTr.meta_description,
        translation_status: activeTr.status
      };
    } else if (baseArticle && editLang) {
      article = {
        ...baseArticle,
        lang_sef: editLang,
        language: editLang,
        title: copySource ? baseArticle.title : '',
        slug: '',
        alias: '',
        introtext: copySource ? baseArticle.introtext : '',
        fulltext: copySource ? baseArticle.fulltext : '',
        meta_title: copySource ? (baseArticle.meta_title || '') : '',
        meta_description: copySource ? (baseArticle.meta_description || '') : '',
        meta_keywords: copySource ? (baseArticle.meta_keywords || '') : '',
        metadesc: copySource ? (baseArticle.meta_description || '') : '',
        translation_status: 'draft'
      };
    }

    renderModuleAdminPage(req, res, 'articles', 'editor', {
      activeTab: 'editor',
      categories,
      issues,
      article,
      translations
    });
  },

  async homePage(req, res) {
    const ctx = req.app?.locals?.context;
    const issuesSvc = ctx?.services?.get('issues');
    const cfg = res.locals.siteConfig || {};
    const lang = res.locals.currentLang || 'en';
    const defaultLang = res.locals.defaultLang || 'en';

    const isHomeFeedEnabled = String(cfg.home_feed_enabled ?? '1') !== '0';
    const defaultLayout = ['grid', 'list'].includes(cfg.home_feed_layout) ? cfg.home_feed_layout : 'grid';
    const rawCookieHeader = String(req.headers?.cookie || '');
    const cookieMatch = rawCookieHeader.match(/(?:^|;\s*)taarifa_home_layout=(grid|list)(?:;|$)/);
    const cookieLayout = (req.cookies && ['grid', 'list'].includes(req.cookies.taarifa_home_layout))
      ? req.cookies.taarifa_home_layout
      : (cookieMatch ? cookieMatch[1] : '');
    const queryLayout = ['grid', 'list'].includes(req.query.layout) ? req.query.layout : '';
    if (queryLayout && typeof res.cookie === 'function') {
      res.cookie('taarifa_home_layout', queryLayout, { maxAge: 30 * 24 * 60 * 60 * 1000, path: '/', sameSite: 'lax' });
    }
    const layout = queryLayout || cookieLayout || defaultLayout;
    const gridCols = [2, 3, 4].includes(Number(cfg.home_feed_grid_cols)) ? Number(cfg.home_feed_grid_cols) : 2;
    const limit = Math.max(1, parseInt(cfg.home_feed_limit, 10) || 10);
    const enabledFilters = String(cfg.home_feed_filters ?? 'category,author,date,issue,only_new')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const allowedSorts = ['date_desc', 'hits_desc', 'comments_desc', 'author_asc'];
    const defaultSort = allowedSorts.includes(cfg.home_feed_default_sort) ? cfg.home_feed_default_sort : 'date_desc';
    const sort = allowedSorts.includes(req.query.sort) ? req.query.sort : defaultSort;

    const filterValues = {
      catid: enabledFilters.includes('category') && req.query.catid ? Number(req.query.catid) : null,
      author: enabledFilters.includes('author') ? String(req.query.author || '').trim() : '',
      dateFrom: enabledFilters.includes('date') ? String(req.query.date_from || '').trim() : '',
      dateTo: enabledFilters.includes('date') ? String(req.query.date_to || '').trim() : '',
      issueId: enabledFilters.includes('issue') && req.query.issue_id ? Number(req.query.issue_id) : null,
      onlyNew: enabledFilters.includes('only_new') && req.query.only_new === '1'
    };

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    let homeFeed = null;

    if (isHomeFeedEnabled) {
      const [{ items, total }, allIssues, allAuthors] = await Promise.all([
        contentRepo.findHomeFeed({
          lang,
          catid: filterValues.catid,
          author: filterValues.author,
          dateFrom: filterValues.dateFrom,
          dateTo: filterValues.dateTo,
          issueId: filterValues.issueId,
          onlyNew: filterValues.onlyNew,
          sort,
          page,
          limit
        }),
        enabledFilters.includes('issue') && issuesSvc && typeof issuesSvc.listPublishedIssues === 'function'
          ? issuesSvc.listPublishedIssues(lang)
          : Promise.resolve([]),
        enabledFilters.includes('author') && typeof contentRepo.findDistinctAuthors === 'function'
          ? contentRepo.findDistinctAuthors()
          : Promise.resolve([])
      ]);

      const buildQuery = (extra = {}) => {
        const qp = new URLSearchParams();
        const merged = {
          sort: req.query.sort ? sort : '',
          layout: req.query.layout ? layout : '',
          catid: filterValues.catid || '',
          author: filterValues.author || '',
          date_from: filterValues.dateFrom || '',
          date_to: filterValues.dateTo || '',
          issue_id: filterValues.issueId || '',
          only_new: filterValues.onlyNew ? '1' : '',
          issue: req.query.issue || '',
          ...extra
        };
        for (const [k, v] of Object.entries(merged)) {
          if (v !== '' && v !== null && v !== undefined) qp.set(k, String(v));
        }
        const s = qp.toString();
        return s ? `?${s}` : '?';
      };

      const baseQueryRaw = buildQuery();
      const baseQueryForPage = baseQueryRaw === '?' ? '?' : `${baseQueryRaw}&`;

      homeFeed = {
        enabled: true,
        layout,
        gridCols,
        limit,
        sort,
        enabledFilters,
        filterValues,
        categoriesList: res.locals.categories || [],
        authorsList: allAuthors,
        issuesList: allIssues,
        articles: mapArticlesDates(items, lang),
        total,
        page,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        baseQuery: baseQueryForPage,
        gridSwitchUrl: buildQuery({ layout: 'grid', page: '' }),
        listSwitchUrl: buildQuery({ layout: 'list', page: '' })
      };
    }

    if (res.locals.issuesFeedData) {
      res.locals.issuesFeedData.articles = mapArticlesDates(res.locals.issuesFeedData.articles, lang);
      res.locals.issuesFeedData.unassignedArticles = mapArticlesDates(res.locals.issuesFeedData.unassignedArticles, lang);
    }

    const origin = (cfg.site_url || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
    const alternateLinks = (res.locals.availableLocales || []).map((loc) => {
      const p = buildLangPath(loc.code, defaultLang, '/');
      return { lang: loc.code, hreflang: loc.bcp47, path: p, href: `${origin}${p}` };
    });
    res.locals.alternateLinks = alternateLinks;

    const canonicalPath = buildLangPath(lang, defaultLang, '/');
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: cfg.sitename || 'Taarifa',
      url: `${origin}${canonicalPath}`,
      inLanguage: res.locals.htmlLang,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${origin}${buildLangPath(lang, defaultLang, '/search')}?q={search_term_string}`,
        'query-input': 'required name=search_term_string'
      }
    };

    renderThemePage(req, res, 'index', {
      pageTitle: res.locals.buildPageTitle(cfg.edition_label || cfg.sitename),
      canonicalUrl: `${origin}${canonicalPath}`,
      alternateLinks,
      jsonLd,
      homeFeed
    });
  },

  async categoryPage(req, res) {
    const lang = res.locals.currentLang || 'en';
    const ctx = req.app?.locals?.context;
    const category = ctx?.categories
      ? await ctx.categories.getBySlug('articles', req.params.alias, { lang })
      : null;

    if (!category) {
      return res.status(404).send(`<h1>404 — ${res.locals.t('public.not_found')}</h1>`);
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = parseInt(res.locals.siteConfig?.items_per_page, 10) || 15;
    const { items, total } = await contentRepo.findPaginated({ catid: category.id, lang, page, limit });

    renderThemePage(req, res, 'category', {
      pageTitle: res.locals.buildPageTitle(category.meta_title || category.title),
      metaDesc: category.meta_description || res.locals.siteConfig?.metadesc || '',
      category,
      articles: mapArticlesDates(items, lang),
      page,
      totalPages: Math.ceil(total / limit),
      baseUrl: `${res.locals.localeUrl(`/category/${category.slug || category.alias}`)}?`
    });
  },

  async articlePage(req, res) {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(404).send(`<h1>404 — ${res.locals.t('public.not_found')}</h1>`);
    }

    const lang = res.locals.currentLang || 'en';
    const defaultLang = res.locals.defaultLang || 'en';
    const isAdmin = Boolean(req.session && req.session.adminUser);
    const article = await contentRepo.findById(id, lang, { includeUnpublished: isAdmin });

    if (!article || (!articlesService.isArticlePubliclyVisible(article) && !isAdmin)) {
      return res.status(404).send(`<h1>404 — ${res.locals.t('public.not_found')}</h1>`);
    }

    const canonicalSubPath = article.slug ? `/article/${article.id}-${article.slug}` : `/article/${article.id}`;
    const incomingAlias = decodeURIComponent(String(req.params.alias || '')).trim();
    const targetUrl = buildLangPath(lang, defaultLang, canonicalSubPath);
    const currentPath = decodeURIComponent(req.originalUrl.split('?')[0]);
    if (article.slug && incomingAlias !== article.slug && currentPath !== targetUrl) {
      const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
      return res.redirect(301, `${targetUrl}${qs}`);
    }

    if (article.state === 1) {
      await contentRepo.incrementHits(id, lang);
      article.hits += 1;

      if (article.catid > 0 && req.session) {
        const prev = Array.isArray(req.session.recentlyRead) ? req.session.recentlyRead : [];
        const filtered = prev.filter((item) => item.id !== article.id);
        req.session.recentlyRead = [
          { id: article.id, title: article.title, slug: article.slug, alias: article.slug },
          ...filtered
        ].slice(0, 15);
      }
    }

    article.formattedDate = formatNewspaperDate(article.created, lang);
    const ctx = req.app?.locals?.context;
    const commentsSvc = ctx?.services?.get('comments');

    const [comments, allTranslations] = await Promise.all([
      article.catid > 0 && commentsSvc && typeof commentsSvc.listApprovedForArticle === 'function'
        ? commentsSvc.listApprovedForArticle(id)
        : Promise.resolve([]),
      contentRepo.findTranslationsByArticleId(id)
    ]);

    const cfg = res.locals.siteConfig || {};
    const origin = (cfg.site_url || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
    const publishedTrs = allTranslations.filter((tr) => tr.status === 'published');
    const alternateLinks = publishedTrs.map((tr) => {
      const p = buildLangPath(tr.lang_sef, defaultLang, `/article/${article.id}-${tr.slug}`);
      return { lang: tr.lang_sef, hreflang: tr.bcp47, path: p, href: `${origin}${p}` };
    });
    res.locals.alternateLinks = alternateLinks;

    const canonicalUrl = `${origin}${buildLangPath(lang, defaultLang, canonicalSubPath)}`;

    let rawImg = '';
    if (article.images) {
      try {
        const parsedImg = typeof article.images === 'string' ? JSON.parse(article.images) : article.images;
        rawImg = parsedImg.image_fulltext || parsedImg.image_intro || '';
      } catch {}
    }
    if (!rawImg) {
      const m = String(`${article.introtext || ''} ${article.fulltext || ''}`).match(/<img[^>]+src=["']([^"']+)["']/i);
      if (m) rawImg = m[1];
    }
    if (!rawImg && cfg.logo_image) rawImg = cfg.logo_image;
    const ogImage = rawImg ? (rawImg.startsWith('http') ? rawImg : `${origin}/${rawImg.replace(/^\/+/, '')}`) : '';

    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'NewsArticle',
      headline: article.meta_title || article.title,
      description: article.meta_description || cfg.metadesc || '',
      ...(ogImage ? { image: [ogImage] } : {}),
      ...(article.category_title ? { articleSection: article.category_title } : {}),
      ...(article.meta_keywords ? { keywords: article.meta_keywords } : {}),
      datePublished: new Date(article.created).toISOString(),
      dateModified: new Date(article.modified || article.created).toISOString(),
      inLanguage: res.locals.htmlLang,
      mainEntityOfPage: canonicalUrl,
      author: {
        '@type': 'Person',
        name: article.created_by_alias || cfg.sitename || 'Editorial'
      },
      publisher: {
        '@type': 'Organization',
        name: cfg.sitename || 'Taarifa'
      }
    };

    if (article && article.introtext) article.introtext = await renderContentTags(article.introtext, req, res);
    if (article && article.fulltext) article.fulltext = await renderContentTags(article.fulltext, req, res);

    renderThemePage(req, res, 'article', {
      pageTitle: res.locals.buildPageTitle(article.meta_title || article.title),
      metaDesc: article.meta_description || cfg.metadesc,
      metaKey: article.meta_keywords || cfg.metakey,
      ogImage,
      canonicalUrl,
      alternateLinks,
      jsonLd,
      article,
      comments
    });
  },

  async archivePage(req, res) {
    const year = parseInt(req.params.year, 10);
    if (Number.isNaN(year)) {
      return res.status(404).send(`<h1>404 — ${res.locals.t('public.not_found')}</h1>`);
    }
    return renderArticleListPage(req, res, {
      queryFilters: { year },
      heading: res.locals.t('public.archive_title', { year }),
      baseUrl: `${res.locals.localeUrl(`/archive/${year}`)}?`
    });
  },

  async searchPage(req, res) {
    const q = String(req.query.q || '').trim();
    return renderArticleListPage(req, res, {
      queryFilters: q ? { q } : null,
      heading: res.locals.t('public.search_results', { query: q }),
      searchQuery: q,
      baseUrl: `${res.locals.localeUrl('/search')}?q=${encodeURIComponent(q)}&`
    });
  },

  async infoPage(req, res) {
    const lang = res.locals.currentLang || 'en';
    const defaultLang = res.locals.defaultLang || 'en';
    const page = await contentRepo.findByAlias(req.params.alias, lang);
    if (!page || !articlesService.isArticlePubliclyVisible(page)) {
      return res.status(404).send(`<h1>404 — ${res.locals.t('public.not_found')}</h1>`);
    }

    const canonicalSubPath = `/info/${page.slug}`;
    const incomingInfoAlias = decodeURIComponent(String(req.params.alias || '')).trim();
    const targetInfoUrl = buildLangPath(lang, defaultLang, canonicalSubPath);
    const currentInfoPath = decodeURIComponent(req.originalUrl.split('?')[0]);
    if (page.slug && incomingInfoAlias !== page.slug && currentInfoPath !== targetInfoUrl) {
      return res.redirect(301, targetInfoUrl);
    }

    await contentRepo.incrementHits(page.id, lang);
    page.hits += 1;
    page.formattedDate = formatNewspaperDate(page.created, lang);

    const cfg = res.locals.siteConfig || {};
    const origin = (cfg.site_url || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
    const allTranslations = await contentRepo.findTranslationsByArticleId(page.id);
    const alternateLinks = allTranslations
      .filter((tr) => tr.status === 'published')
      .map((tr) => {
        const p = buildLangPath(tr.lang_sef, defaultLang, `/info/${tr.slug}`);
        return { lang: tr.lang_sef, hreflang: tr.bcp47, path: p, href: `${origin}${p}` };
      });
    res.locals.alternateLinks = alternateLinks;

    renderThemePage(req, res, 'article', {
      pageTitle: res.locals.buildPageTitle(page.meta_title || page.title),
      metaDesc: page.meta_description || cfg.metadesc,
      canonicalUrl: `${origin}${buildLangPath(lang, defaultLang, canonicalSubPath)}`,
      alternateLinks,
      article: page,
      comments: []
    });
  }
});
