(() => {
  const t = (key, params) => (window.TaarifaI18n ? window.TaarifaI18n.t(key, params) : key);
  const cfgEl = document.getElementById('menusPageConfig');
  let selectedMenuType = 'mainmenu';
  let allCategories = [];
  if (cfgEl) {
    try {
      const cfg = JSON.parse(cfgEl.textContent || '{}');
      if (cfg.selectedMenuType) selectedMenuType = cfg.selectedMenuType;
      if (Array.isArray(cfg.categories)) allCategories = cfg.categories;
    } catch (_) {}
  }

  function setVal(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = val ?? '';
  }

  function getVal(id) {
    const el = document.getElementById(id);
    return el ? el.value : '';
  }

    const articleSearchInput = document.getElementById('miArticleSearchInput');
  const articleDropdownToggle = document.getElementById('miArticleDropdownToggle');
  const articleSuggestionsEl = document.getElementById('miArticleSuggestions');
  let preloadedArticles = [];
  const preloadedEl = document.getElementById('miPreloadedArticles');
  if (preloadedEl) {
    try { preloadedArticles = JSON.parse(preloadedEl.textContent || '[]'); } catch (_) {}
  }
  let articleSearchTimer = null;

  function setSelectedArticle(id, label = '') {
    setVal('miTargetArticle', id ? String(id) : '');
    if (articleSearchInput) {
      if (id && !label) {
        const found = preloadedArticles.find(a => Number(a.id) === Number(id));
        label = found ? `#${found.id} — ${found.title}` : `#${id}`;
      }
      articleSearchInput.value = id ? label : '';
    }
    if (articleSuggestionsEl) {
      articleSuggestionsEl.classList.add('ta-hidden');
      articleSuggestionsEl.innerHTML = '';
    }
  }

  function renderArticleSuggestions(items) {
    if (!articleSuggestionsEl) return;
    articleSuggestionsEl.innerHTML = '';
    if (!Array.isArray(items) || items.length === 0) {
      articleSuggestionsEl.classList.add('ta-hidden');
      return;
    }
    for (const art of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.style.cssText = 'display:block; width:100%; text-align:left; padding:8px 12px; border:none; border-bottom:1px solid #f1f5f9; background:#fff; cursor:pointer; font-size:13px; color:#0f172a;';
      btn.textContent = `#${art.id} — ${art.title}`;
      btn.addEventListener('mouseenter', () => { btn.style.background = '#f1f5f9'; });
      btn.addEventListener('mouseleave', () => { btn.style.background = '#fff'; });
      btn.addEventListener('click', () => {
        setSelectedArticle(art.id, `#${art.id} — ${art.title}`);
        const titleInput = document.getElementById('miTitle');
        if (titleInput && !titleInput.value.trim()) {
          titleInput.value = art.title || '';
        }
      });
      articleSuggestionsEl.appendChild(btn);
    }
    articleSuggestionsEl.classList.remove('ta-hidden');
  }

  function filterAndShowArticles(query) {
    const q = String(query || '').trim().toLowerCase();
    const localMatches = q
      ? preloadedArticles.filter(a => String(a.title || '').toLowerCase().includes(q) || String(a.id) === q)
      : preloadedArticles;
    renderArticleSuggestions(localMatches.slice(0, 30));

    clearTimeout(articleSearchTimer);
    if (q.length >= 2 && window.TaarifaApi) {
      articleSearchTimer = setTimeout(async () => {
        try {
          const lang = getVal('miLanguage') || 'ru';
          const res = await window.TaarifaApi.get(`/api/v1/articles?q=${encodeURIComponent(q)}&lang=${encodeURIComponent(lang)}&limit=20`);
          const remote = Array.isArray(res) ? res : (res.items || res.articles || []);
          const merged = [...localMatches];
          for (const r of remote) {
            if (!merged.some(m => Number(m.id) === Number(r.id))) merged.push(r);
          }
          renderArticleSuggestions(merged.slice(0, 30));
        } catch (_) {}
      }, 200);
    }
  }

  if (articleSearchInput) {
    articleSearchInput.addEventListener('focus', () => {
      filterAndShowArticles(articleSearchInput.value);
    });
    articleSearchInput.addEventListener('input', () => {
      setVal('miTargetArticle', '');
      filterAndShowArticles(articleSearchInput.value);
    });
  }

  if (articleDropdownToggle) {
    articleDropdownToggle.addEventListener('click', () => {
      if (articleSuggestionsEl && !articleSuggestionsEl.classList.contains('ta-hidden')) {
        articleSuggestionsEl.classList.add('ta-hidden');
      } else if (articleSearchInput) {
        articleSearchInput.focus();
        filterAndShowArticles('');
      }
    });
  }

  document.addEventListener('click', (ev) => {
    if (!ev.target.closest('#miArticleGroup') && articleSuggestionsEl) {
      articleSuggestionsEl.classList.add('ta-hidden');
    }
  });

  bindAutoTitle('miTargetInfo', false);


  function openImportCategoriesModal() {
    const publishedCats = allCategories.filter(c => Number(c.published) !== 0);
    if (publishedCats.length === 0) {
      if (window.TaarifaToast) window.TaarifaToast.error(t('admin.menus_err_empty_cats'));
      return;
    }
    const modeSel = document.getElementById('importCategoriesMode');
    const boxEl = document.getElementById('importCategoriesChecklistBox');
    const listEl = document.getElementById('importCategoriesChecklist');
    if (modeSel) modeSel.value = 'all';
    if (boxEl) { boxEl.classList.add('ta-hidden'); boxEl.style.display = 'none'; }
    if (listEl) {
      listEl.innerHTML = '';
      for (const cat of publishedCats) {
        const lbl = document.createElement('label');
        lbl.className = 'ta-checkbox-label';
        lbl.style.paddingLeft = ((Number(cat.depth) || 0) * 16) + 'px';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'import-cat-checkbox';
        cb.value = String(cat.id);
        cb.checked = true;
        const span = document.createElement('span');
        span.textContent = `${cat.icon ? cat.icon + ' ' : ''}${cat.title}`;
        lbl.append(cb, span);
        listEl.appendChild(lbl);
      }
    }
    window.TaarifaModal.open('importCategoriesModal');
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('#importCategoriesToMenuBtn')) {
      openImportCategoriesModal();
      return;
    }
    if (e.target.closest('#importCatsSelectAllBtn')) {
      document.querySelectorAll('.import-cat-checkbox').forEach(cb => { cb.checked = true; });
      return;
    }
    if (e.target.closest('#importCatsClearAllBtn')) {
      document.querySelectorAll('.import-cat-checkbox').forEach(cb => { cb.checked = false; });
      return;
    }
  });

  const importModeSel = document.getElementById('importCategoriesMode');
  if (importModeSel) {
    importModeSel.addEventListener('change', () => {
      const boxEl = document.getElementById('importCategoriesChecklistBox');
      if (!boxEl) return;
      const isSelected = importModeSel.value === 'selected';
      boxEl.classList.toggle('ta-hidden', !isSelected);
      boxEl.style.display = isSelected ? 'flex' : 'none';
    });
  }

  const importCatsForm = document.getElementById('importCategoriesForm');
  if (importCatsForm) {
    importCatsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const mode = getVal('importCategoriesMode') || 'all';
      const selectedIds = new Set(
        Array.from(document.querySelectorAll('.import-cat-checkbox:checked')).map(cb => Number(cb.value))
      );
      const catsToImport = allCategories.filter(cat => {
        if (Number(cat.published) === 0) return false;
        return mode === 'all' || selectedIds.has(Number(cat.id));
      });
      if (catsToImport.length === 0) {
        if (window.TaarifaToast) window.TaarifaToast.error(t('admin.menus_err_select_one_cat'));
        return;
      }
      const submitBtn = importCatsForm.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      try {
        const existingCatTargets = new Set(
          Array.from(document.querySelectorAll('tr[data-menu-item]'))
            .map(tr => { try { return JSON.parse(tr.dataset.menuItem || '{}'); } catch (_) { return {}; } })
            .filter(it => it.type === 'category' && Number(it.target_id) > 0)
            .map(it => Number(it.target_id))
        );
        const catIdToMenuId = new Map();
        for (const cat of catsToImport) {
          if (existingCatTargets.has(Number(cat.id))) continue;
          const parentMenuId = cat.parent_id && catIdToMenuId.has(cat.parent_id)
            ? catIdToMenuId.get(cat.parent_id)
            : 0;
          const created = await window.TaarifaApi.post('/api/v1/menus/items', {
            menutype: selectedMenuType,
            type: 'category',
            title: cat.title,
            alias: cat.slug || cat.alias,
            target_id: Number(cat.id),
            parent_id: parentMenuId,
            icon: cat.icon || '',
            ordering: Number(cat.ordering) || 0,
            published: 1
          });
          if (created && created.id) {
            catIdToMenuId.set(cat.id, created.id);
          }
        }
        window.location.reload();
      } catch (err) {
        if (submitBtn) submitBtn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.menus_err_import'));
      }
    });
  }


  window.TaarifaMenusHelpers = { setSelectedArticle, openImportCategoriesModal };
})();
