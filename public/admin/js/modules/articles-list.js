(() => {
  const t = (key, params = {}) => {
    let str = window.TaarifaI18n ? window.TaarifaI18n.t(key) : key;
    for (const [k, v] of Object.entries(params)) {
      str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
    return str;
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const searchInput = document.getElementById('articlesLiveSearchInput');
  const dropdownEl = document.getElementById('articlesSearchDropdown');
  const rubricFilter = document.getElementById('articlesRubricFilter');
  const statusFilter = document.getElementById('articlesStatusFilter');
  const featuredFilter = document.getElementById('articlesFeaturedFilter');
  const resetBtn = document.getElementById('articlesResetFiltersBtn');
  const headingEl = document.getElementById('articlesListHeading');
  const emptyRow = document.getElementById('articlesEmptyRow');
  const rows = Array.from(document.querySelectorAll('tr[data-article-row]'));

  const catalog = rows.map((tr) => ({
    tr,
    id: tr.dataset.id || '',
    title: tr.dataset.title || '',
    searchTitles: (tr.dataset.searchTitles || tr.dataset.title || '').toLowerCase(),
    rubric: tr.dataset.rubric || '',
    rubricLower: (tr.dataset.rubric || '').toLowerCase(),
    state: tr.dataset.state || '',
    featured: tr.dataset.featured === '1'
  }));

  const uniqueRubrics = [...new Set(catalog.map((c) => c.rubric).filter(Boolean))];

  function updateHeading(visibleCount) {
    if (!headingEl) return;
    const tpl = headingEl.dataset.tpl || '';
    if (tpl.includes('__COUNT__')) {
      headingEl.textContent = tpl.replace('__COUNT__', String(visibleCount));
    }
  }

  function applyFilters() {
    const q = String(searchInput?.value || '').trim().toLowerCase();
    const rub = String(rubricFilter?.value || '').trim();
    const st = String(statusFilter?.value || '').trim();
    const onlyFeatured = Boolean(featuredFilter?.checked);

    const hasActiveFilters = Boolean(q || rub || st || onlyFeatured);
    if (resetBtn) resetBtn.classList.toggle('ta-hidden', !hasActiveFilters);

    let visible = 0;
    for (const item of catalog) {
      const matchQuery = !q
        || item.id === q
        || item.searchTitles.includes(q)
        || item.rubricLower.includes(q);
      const matchRubric = !rub || item.rubric === rub;
      const matchStatus = st ? item.state === st : item.state !== '-2';
      const matchFeatured = !onlyFeatured || item.featured;

      const show = matchQuery && matchRubric && matchStatus && matchFeatured;
      item.tr.classList.toggle('ta-hidden', !show);
      if (show) visible += 1;
    }

    if (emptyRow) emptyRow.classList.toggle('ta-hidden', visible > 0);
    updateHeading(visible);
  }

  function renderDropdown(rawQuery) {
    if (!dropdownEl) return;
    const q = String(rawQuery || '').trim().toLowerCase();
    if (!q) {
      dropdownEl.classList.add('ta-hidden');
      dropdownEl.innerHTML = '';
      return;
    }

    const matchedRubrics = uniqueRubrics
      .filter((r) => r.toLowerCase().includes(q))
      .slice(0, 5);

    const matchedArticles = catalog
      .filter((a) => a.state !== '-2' && (a.id === q || a.searchTitles.includes(q) || a.rubricLower.includes(q)))
      .slice(0, 8);

    if (matchedRubrics.length === 0 && matchedArticles.length === 0) {
      dropdownEl.innerHTML = `<div class="ta-dropdown-empty">${escapeHtml(t('admin.articles_suggest_empty'))}</div>`;
      dropdownEl.classList.remove('ta-hidden');
      return;
    }

    let html = '';
    if (matchedRubrics.length > 0) {
      html += `<div class="ta-dropdown-group">${escapeHtml(t('admin.articles_suggest_rubrics'))}</div>`;
      for (const rub of matchedRubrics) {
        html += `<button type="button" class="ta-dropdown-item" data-pick-rubric="${escapeHtml(rub)}">
          <span class="ta-dropdown-tag">🗂️</span>
          <span>${escapeHtml(rub)}</span>
        </button>`;
      }
    }

    if (matchedArticles.length > 0) {
      html += `<div class="ta-dropdown-group">${escapeHtml(t('admin.articles_suggest_articles'))}</div>`;
      for (const art of matchedArticles) {
        html += `<div class="ta-dropdown-article-row">
          <button type="button" class="ta-dropdown-item" data-pick-article-title="${escapeHtml(art.title)}">
            <span class="ta-muted">#${escapeHtml(art.id)}</span>
            <span class="ta-dropdown-title">${escapeHtml(art.title)}</span>
            ${art.rubric ? `<span class="ta-badge ta-badge-neutral ta-badge-xs">${escapeHtml(art.rubric)}</span>` : ''}
          </button>
          <a href="/admin/articles/${encodeURIComponent(art.id)}/edit" class="ta-dropdown-edit" title="${escapeHtml(t('admin.btn_edit'))}">✎</a>
        </div>`;
      }
    }

    dropdownEl.innerHTML = html;
    dropdownEl.classList.remove('ta-hidden');
  }

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      applyFilters();
      renderDropdown(searchInput.value);
    });
    searchInput.addEventListener('focus', () => {
      if (searchInput.value.trim()) renderDropdown(searchInput.value);
    });
  }

  if (rubricFilter) rubricFilter.addEventListener('change', applyFilters);
  if (statusFilter) statusFilter.addEventListener('change', applyFilters);
  if (featuredFilter) featuredFilter.addEventListener('change', applyFilters);

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      if (rubricFilter) rubricFilter.value = '';
      if (statusFilter) statusFilter.value = '';
      if (featuredFilter) featuredFilter.checked = false;
      if (dropdownEl) dropdownEl.classList.add('ta-hidden');
      applyFilters();
    });
  }

  document.addEventListener('click', async (e) => {
    const pickRub = e.target.closest('[data-pick-rubric]');
    if (pickRub) {
      const rub = pickRub.dataset.pickRubric;
      if (rubricFilter) rubricFilter.value = rub;
      if (searchInput) searchInput.value = '';
      if (dropdownEl) dropdownEl.classList.add('ta-hidden');
      applyFilters();
      return;
    }

    const pickTitle = e.target.closest('[data-pick-article-title]');
    if (pickTitle) {
      if (searchInput) searchInput.value = pickTitle.dataset.pickArticleTitle;
      if (dropdownEl) dropdownEl.classList.add('ta-hidden');
      applyFilters();
      return;
    }

    if (dropdownEl && !e.target.closest('.ta-articles-search-wrap')) {
      dropdownEl.classList.add('ta-hidden');
    }

    const stateBtn = e.target.closest('[data-article-state]');
    if (stateBtn) {
      const id = stateBtn.dataset.articleState;
      const state = Number(stateBtn.dataset.nextState);
      stateBtn.disabled = true;
      try {
        await window.TaarifaApi.patch('/api/v1/articles/' + id + '/state', { state });
        window.location.reload();
      } catch (err) {
        stateBtn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.articles_err_state'));
      }
      return;
    }

    const delBtn = e.target.closest('[data-delete-article]');
    if (delBtn) {
      const id = delBtn.dataset.deleteArticle;
      const title = delBtn.dataset.articleTitle || `#${id}`;
      const isPermanent = delBtn.dataset.permanent === '1';
      const confirmKey = isPermanent ? 'admin.articles_confirm_delete_permanent' : 'admin.articles_confirm_trash';
      const ok = window.confirm(t(confirmKey, { title }));
      if (!ok) return;

      delBtn.disabled = true;
      try {
        const suffix = isPermanent ? '?permanent=1' : '';
        await window.TaarifaApi.delete('/api/v1/articles/' + id + suffix);
        if (window.TaarifaToast) {
          window.TaarifaToast.success(t(isPermanent ? 'admin.articles_deleted' : 'admin.articles_trashed'));
        }
        window.location.reload();
      } catch (err) {
        delBtn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.articles_err_delete'));
      }
    }
  });
})();
