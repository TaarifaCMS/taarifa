(() => {
  const t = (key, params) => (window.TaarifaI18n ? window.TaarifaI18n.t(key, params) : key);

  const dataEl = document.getElementById('pollsInitialData');
  let pollsCache = [];
  if (dataEl) {
    try { pollsCache = JSON.parse(dataEl.textContent || '[]'); } catch (_) {}
  }

  const getOptionsListEl = () => document.getElementById('pollOptionsList');

  function renderOptionRow(value = '', optId = '') {
    if (!getOptionsListEl()) return;
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.gap = '8px';
    row.style.alignItems = 'center';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'poll-option-input';
    input.placeholder = t('admin.polls_option_ph');
    input.value = value;
    input.dataset.optId = optId ? String(optId) : '';
    input.style.flex = '1';
    input.required = true;

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'ta-btn ta-btn-danger ta-btn-sm';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => {
      if (getOptionsListEl().children.length > 2) {
        row.remove();
      } else if (window.TaarifaToast) {
        window.TaarifaToast.error(t('admin.polls_err_min_options'));
      }
    });

    row.append(input, delBtn);
    getOptionsListEl().appendChild(row);
  }

  function toDatetimeLocal(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function selectMatchingLang(selectEl, targetCode) {
    if (!selectEl || selectEl.options.length === 0) return;
    const wanted = String(targetCode || '').toLowerCase();
    for (let i = 0; i < selectEl.options.length; i++) {
      if (selectEl.options[i].value.toLowerCase() === wanted) {
        selectEl.selectedIndex = i;
        return;
      }
    }
    selectEl.selectedIndex = 0;
  }

  function openPollModal(poll = null, opts = {}) {
    const scope = opts.scope || (poll ? (poll.scope || 'general') : 'general');
    const articleId = opts.articleId !== undefined ? opts.articleId : (poll ? poll.article_id : '');
    const targetLang = opts.targetLang || null;

    document.getElementById('pollModalTitle').textContent = poll
      ? t('admin.polls_modal_edit', { id: poll.id })
      : (scope === 'article' ? t('admin.polls_modal_new_article') : t('admin.polls_modal_new_general'));

    document.getElementById('pollIdInput').value = poll ? poll.id : '';
    document.getElementById('pollScopeInput').value = scope;
    document.getElementById('pollArticleIdInput').value = articleId ? String(articleId) : '';

    const langSelect = document.getElementById('pollLangSelect');
    const activeLang = targetLang || (poll ? (poll.lang_sef || 'ru') : (document.documentElement.lang || 'ru'));
    selectMatchingLang(langSelect, activeLang);

    const posSelect = document.getElementById('pollPositionSelect');
    if (scope === 'article') {
      posSelect.value = 'none';
      posSelect.disabled = true;
    } else {
      posSelect.disabled = false;
      posSelect.value = poll ? (poll.position || 'none') : 'none';
    }

    const tr = poll && Array.isArray(poll.translations)
      ? poll.translations.find(x => String(x.lang_sef).toLowerCase() === String(langSelect.value).toLowerCase())
      : null;

    document.getElementById('pollTitleInput').value = tr ? tr.title : (poll ? poll.title : '');
    document.getElementById('pollDescInput').value = tr ? tr.description : (poll ? poll.description : '');
    document.getElementById('pollAccessSelect').value = poll ? (poll.access_mode || 'all') : 'all';
    document.getElementById('pollResultsSelect').value = poll ? (poll.results_visibility || 'after_vote') : 'after_vote';
    document.getElementById('pollMultipleSelect').value = poll ? String(Number(poll.allow_multiple) === 1 ? 1 : 0) : '0';
    document.getElementById('pollRevoteSelect').value = poll ? String(Number(poll.allow_revote) === 1 ? 1 : 0) : '0';
    document.getElementById('pollClosesAtInput').value = poll ? toDatetimeLocal(poll.closes_at) : '';
    document.getElementById('pollStateSelect').value = poll ? String(Number(poll.state) === 1 ? 1 : 0) : '1';
    document.getElementById('pollMetaTitleInput').value = tr ? (tr.meta_title || '') : (poll ? (poll.meta_title || '') : '');
    document.getElementById('pollMetaDescInput').value = tr ? (tr.meta_description || '') : (poll ? (poll.meta_description || '') : '');
    const mkEl = document.getElementById('pollMetaKeywordsInput'); if (mkEl) mkEl.value = tr ? (tr.meta_keywords || '') : (poll ? (poll.meta_keywords || '') : '');

    getOptionsListEl().innerHTML = '';
    if (poll && Array.isArray(poll.options) && poll.options.length > 0) {
      poll.options.forEach(o => renderOptionRow(o.label, o.id));
    } else {
      renderOptionRow('');
      renderOptionRow('');
    }

    if (window.TaarifaModal) window.TaarifaModal.open('pollEditorModal');
  }

  window.TaarifaPollEditor = {
    openForArticle(articleId, lang) {
      openPollModal(null, { scope: 'article', articleId: articleId || null, targetLang: lang || null });
    }
  };

  document.addEventListener('click', (e) => { if (e.target.closest('#openCreatePollBtn')) openPollModal(null, { scope: 'general' }); });
  document.addEventListener('click', (e) => { if (e.target.closest('#addPollOptionBtn')) renderOptionRow(''); });

  document.getElementById('pollLangSelect')?.addEventListener('change', async (e) => {
    const pollId = document.getElementById('pollIdInput').value;
    const titleInput = document.getElementById('pollTitleInput');
    const titleVal = titleInput ? titleInput.value.trim() : '';
    if (!titleVal) {
      if (titleInput) { titleInput.scrollIntoView({ block: 'center' }); titleInput.focus(); }
      if (window.TaarifaToast) window.TaarifaToast.error(t('admin.polls_field_title'));
      return;
    }

    if (!pollId) return;
    const lang = e.target.value;
    try {
      const fresh = await window.TaarifaApi.get(`/api/v1/polls/${pollId}?content_lang=${encodeURIComponent(lang)}`);
      openPollModal(fresh, { targetLang: lang });
    } catch (err) {
      if (window.TaarifaToast) window.TaarifaToast.error(err.message);
    }
  });

  document.addEventListener('click', async (e) => {
    const editBtn = e.target.closest('[data-edit-poll]');
    if (editBtn) {
      const id = Number(editBtn.dataset.editPoll);
      const poll = pollsCache.find(p => Number(p.id) === id);
      openPollModal(poll || null);
      return;
    }

    const closeBtn = e.target.closest('[data-toggle-close-poll]');
    if (closeBtn) {
      const id = Number(closeBtn.dataset.toggleClosePoll);
      const currentlyClosed = Number(closeBtn.dataset.closed) === 1;
      await window.TaarifaApi.patch(`/api/v1/polls/${id}/close`, { is_closed: currentlyClosed ? 0 : 1 });
      window.location.reload();
      return;
    }

    const delBtn = e.target.closest('[data-delete-poll]');
    if (delBtn) {
      if (!confirm(t('admin.polls_confirm_delete'))) return;
      const id = Number(delBtn.dataset.deletePoll);
      await window.TaarifaApi.del(`/api/v1/polls/${id}`);
      window.location.reload();
    }
  });

  document.addEventListener('click', async (e) => {
    if (!e.target.closest('#savePollBtn')) return;
    e.preventDefault();
    const pollId = document.getElementById('pollIdInput').value;
    const scope = document.getElementById('pollScopeInput').value || 'general';
    const artIdRaw = document.getElementById('pollArticleIdInput').value;
    const closesRaw = document.getElementById('pollClosesAtInput').value;

    const options = Array.from(getOptionsListEl().querySelectorAll('.poll-option-input'))
      .map(inp => {
        const label = inp.value.trim();
        if (!label) return null;
        return inp.dataset.optId ? { id: Number(inp.dataset.optId), label } : { label };
      })
      .filter(Boolean);

    const payload = {
      scope,
      article_id: artIdRaw ? Number(artIdRaw) : null,
      language: document.getElementById('pollLangSelect').value,
      position: scope === 'article' ? 'none' : document.getElementById('pollPositionSelect').value,
      title: document.getElementById('pollTitleInput').value.trim(),
      description: document.getElementById('pollDescInput').value.trim(),
      access_mode: document.getElementById('pollAccessSelect').value,
      results_visibility: document.getElementById('pollResultsSelect').value,
      allow_multiple: Number(document.getElementById('pollMultipleSelect').value),
      allow_revote: Number(document.getElementById('pollRevoteSelect').value),
      closes_at: closesRaw ? new Date(closesRaw).toISOString() : null,
      state: Number(document.getElementById('pollStateSelect').value),
      meta_title: document.getElementById('pollMetaTitleInput').value.trim(),
      meta_description: document.getElementById('pollMetaDescInput').value.trim(),
      meta_keywords: document.getElementById('pollMetaKeywordsInput')?.value.trim() || '',
      options
    };

    try {
      const saved = pollId
        ? await window.TaarifaApi.put(`/api/v1/polls/${pollId}`, payload)
        : await window.TaarifaApi.post('/api/v1/polls', payload);

      const articlePollSelect = document.getElementById('articlePollSelect');
      if (articlePollSelect && saved && saved.id) {
        if (window.TaarifaModal) window.TaarifaModal.close('pollEditorModal');
        const opt = document.createElement('option');
        opt.value = String(saved.id);
        opt.textContent = `#${saved.id} — ${saved.title}`;
        articlePollSelect.appendChild(opt);
        articlePollSelect.value = String(saved.id);
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.polls_toast_created_for_article', { id: saved.id }));
        if (window.TaarifaModal) window.TaarifaModal.open('insertPollModal');
        return;
      }

      window.location.reload();
    } catch (err) {
      if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.polls_err_save'));
    }
  });

  if (window.TaarifaAiTranslate) {
    window.TaarifaAiTranslate.register({
      entityType: 'poll',
      onTranslated() {
        window.location.reload();
      }
    });
  }

  


  document.addEventListener('click', async (e) => {
    const seoBtn = e.target.closest('#pollGenerateSeoBtn');
    if (!seoBtn) return;
    const pollId = Number(document.getElementById('pollIdInput')?.value || 0);
    if (!pollId) {
      if (window.TaarifaToast) window.TaarifaToast.error(t('admin.ai_seo_select_items'));
      return;
    }
    seoBtn.disabled = true;
    try {
      const lang = document.getElementById('pollLangSelect')?.value || 'ru';
      const res = await window.TaarifaApi.post(`/api/v1/ai-seo/polls/${pollId}`, { lang, async: false });
      if (res && res.seo) {
        const mt = document.getElementById('pollMetaTitleInput');
        const md = document.getElementById('pollMetaDescInput');
        const mk = document.getElementById('pollMetaKeywordsInput');
        if (mt) mt.value = res.seo.meta_title || '';
        if (md) md.value = res.seo.meta_description || '';
        if (mk) mk.value = res.seo.metakey || '';
      }
      if (window.TaarifaToast) window.TaarifaToast.success(t('admin.ai_seo_generated_toast'));
    } catch (err) {
      if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.ai_seo_err'));
    } finally {
      seoBtn.disabled = false;
    }
  });

})();
