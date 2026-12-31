(() => {
  const t = (key) => (window.TaarifaI18n ? window.TaarifaI18n.t(key) : key);
  const editorForm = document.getElementById('articleEditorForm') || document.getElementById('editorForm') || document.querySelector('main form') || document.getElementById('articleEditorArea')?.closest('form');
  const getConfig = () => window.TaarifaArticleEditor?.getConfig() || { articleId: '', articleState: 0, lang: 'ru' };
  const saveArticleRecord = (overrideState) => window.TaarifaArticleEditor.saveArticleRecord(overrideState);

  const editorAiBtn = document.getElementById('editorAiTranslateBtn');
  if (editorAiBtn) {
    editorAiBtn.addEventListener('click', () => {
      window.TaarifaAiTranslate.openFor('article');
    });
  }

  if (editorForm) {
    editorForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const statusEl = document.getElementById('editorStatus');
      if (statusEl) {
        statusEl.textContent = '';
        statusEl.className = 'status-msg';
      }

      try {
        const saved = await saveArticleRecord();
        window.location.href = '/admin';
      } catch (err) {
        if (statusEl) {
          statusEl.textContent = err.message || t('editor.err_save_article');
          statusEl.className = 'status-msg is-error';
        }
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('editor.err_save_article'));
      }
    });
  }

  document.addEventListener('click', async (e) => {
    const pubBtn = e.target.closest('[data-publish-translation]');
    if (!pubBtn) return;
    const lang = pubBtn.dataset.publishTranslation;
    const artId = pubBtn.dataset.articleId;
    pubBtn.disabled = true;
    try {
      await window.TaarifaApi.patch(`/api/v1/ai-translator/articles/${artId}/translations/${encodeURIComponent(lang)}/publish`, {});
      if (window.TaarifaToast) window.TaarifaToast.success(t('admin.editor_toast_tr_published'));
      window.location.reload();
    } catch (err) {
      pubBtn.disabled = false;
      if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.editor_err_tr_publish'));
    }
  });

  document.getElementById('openArticleCreatePollBtn')?.addEventListener('click', () => {
    if (window.TaarifaModal) window.TaarifaModal.close('insertPollModal');
    const langEl = document.getElementById('articleLangSelect');
    const langVal = langEl ? langEl.value : 'ru';
    if (window.TaarifaPollEditor) {
      window.TaarifaPollEditor.openForArticle(getConfig().articleId || null, langVal);
    }
  });

  const editorAiSeoBtn = document.getElementById('editorAiSeoBtn');
  if (editorAiSeoBtn) {
    editorAiSeoBtn.addEventListener('click', async () => {
      editorAiSeoBtn.disabled = true;
      try {
        const saved = await saveArticleRecord();
        const artId = saved && saved.id ? saved.id : getConfig().articleId;
        const langEl = document.getElementById('articleLangSelect');
        const lang = langEl ? langEl.value : 'ru';
        const res = await window.TaarifaApi.post(`/api/v1/ai/seo/article/${artId}`, { lang, async: false });
        if (res && res.seo) {
          const mtInput = document.getElementById('articleMetaTitleInput');
          const mdInput = document.getElementById('articleMetaDescInput');
          if (mtInput) mtInput.value = res.seo.meta_title || '';
          if (mdInput) mdInput.value = res.seo.meta_description || '';
          const mkInput = document.getElementById('articleMetaKeywordsInput');
          if (mkInput) mkInput.value = res.seo.metakey || '';
        }
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.ai_seo_generated_toast'));
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.ai_seo_err'));
      } finally {
        editorAiSeoBtn.disabled = false;
      }
    });
  }

  async function handleSaveStay() {
    const statusEl = document.getElementById('editorStatus');
    if (statusEl) {
      statusEl.textContent = t('admin.saving');
      statusEl.className = 'status-msg';
    }
    try {
      const wasNew = !getConfig().articleId;
      const saved = await saveArticleRecord();
      const langVal = document.getElementById('articleLangSelect')?.value || 'ru';
      if (window.TaarifaToast) window.TaarifaToast.success(t('admin.saved'));
      if (statusEl) {
        statusEl.textContent = t('admin.saved');
        statusEl.className = 'status-msg is-success';
      }
      if (wasNew && saved && saved.id) {
        window.location.href = `/admin/articles/${saved.id}/edit?edit_lang=${encodeURIComponent(langVal)}`;
      }
    } catch (err) {
      if (statusEl) {
        statusEl.textContent = err.message || t('editor.err_save_article');
        statusEl.className = 'status-msg is-error';
      }
      if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('editor.err_save_article'));
    }
  }

  async function handlePublishNow() {
    try {
      const config = getConfig();
      const saved = await saveArticleRecord(1);
      config.articleState = 1;
      const artId = (saved && saved.id) ? saved.id : getConfig().articleId;
      const langVal = document.getElementById('articleLangSelect')?.value || 'ru';
      if (artId) {
        await window.TaarifaApi.patch(`/api/v1/ai-translator/articles/${artId}/translations/${encodeURIComponent(langVal)}/publish`, {}).catch(() => {});
      }
      if (window.TaarifaToast) window.TaarifaToast.success(t('admin.editor_toast_published'));
      window.location.href = `/admin/articles/${artId}/edit?edit_lang=${encodeURIComponent(langVal)}`;
    } catch (err) {
      if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('editor.err_save_article'));
    }
  }

  document.getElementById('editorSaveStayBtn')?.addEventListener('click', handleSaveStay);
  document.getElementById('editorTopSaveStayBtn')?.addEventListener('click', handleSaveStay);
  document.getElementById('editorTopSaveCloseBtn')?.addEventListener('click', () => {
    if (editorForm) editorForm.requestSubmit();
  });
  document.getElementById('editorPublishBtn')?.addEventListener('click', handlePublishNow);
  document.getElementById('editorTopPublishBtn')?.addEventListener('click', handlePublishNow);

  const modeSelect = document.getElementById('createTrModeSelect');
  const copyRow = document.getElementById('manualTrCopySourceRow');
  function openManualTranslateModal(preselectedLang = '') {
    const sel = document.getElementById('manualTrTargetLang');
    if (!sel || sel.options.length === 0) return;
    if (preselectedLang) {
      for (let i = 0; i < sel.options.length; i++) {
        if (sel.options[i].value.toLowerCase() === String(preselectedLang).toLowerCase()) {
          sel.selectedIndex = i;
          break;
        }
      }
    }
    function syncCreateTrModeUI() {
      const isAi = modeSelect && modeSelect.value === 'ai';
      if (copyRow) copyRow.style.display = isAi ? 'none' : '';
      const copyCheck = document.getElementById('manualTrCopySourceCheck');
      if (copyCheck) copyCheck.checked = !isAi;
      const submitBtn = document.getElementById('confirmManualTranslateBtn');
      if (submitBtn) {
        submitBtn.textContent = isAi
          ? `✨ ${t('admin.editor_tr_mode_ai')}`
          : `➕ ${t('admin.editor_manual_tr_open_btn')}`;
      }
    }

    if (modeSelect) {
      modeSelect.value = 'manual';
      if (!modeSelect.dataset.boundSync) {
        modeSelect.addEventListener('change', syncCreateTrModeUI);
        modeSelect.dataset.boundSync = '1';
      }
    }
    syncCreateTrModeUI();
    if (window.TaarifaModal) window.TaarifaModal.open('manualTranslateModal');
  }

  document.getElementById('editorManualTranslateBtn')?.addEventListener('click', () => openManualTranslateModal());
  document.getElementById('editorTopManualTrBtn')?.addEventListener('click', () => openManualTranslateModal());
  document.getElementById('openAddTranslationTabBtn')?.addEventListener('click', () => openManualTranslateModal());

  document.addEventListener('click', (e) => {
    const createBtn = e.target.closest('[data-open-create-tr-lang]');
    if (!createBtn) return;
    openManualTranslateModal(createBtn.dataset.openCreateTrLang || '');
  });

  document.getElementById('confirmManualTranslateBtn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const targetLang = document.getElementById('manualTrTargetLang')?.value || '';
    const mode = document.getElementById('createTrModeSelect')?.value || 'manual';
    const copyFlag = document.getElementById('manualTrCopySourceCheck')?.checked ? '1' : '0';
    if (!targetLang) return;
    btn.disabled = true;
    try {
      const saved = await saveArticleRecord();
      const artId = (saved && saved.id) ? saved.id : getConfig().articleId;
      if (mode === 'ai') {
        await window.TaarifaApi.post(`/api/v1/ai-translator/articles/${artId}`, {
          source_language: document.getElementById('articleLangSelect')?.value || '',
          target_languages: [targetLang],
          force_overwrite: false,
          async: true
        });
        if (window.TaarifaModal) window.TaarifaModal.close('manualTranslateModal');
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.ai_queued_toast') || t('admin.ai_done_toast'));
        window.location.reload();
        return;
      }
      window.location.href = `/admin/articles/${artId}/edit?edit_lang=${encodeURIComponent(targetLang)}&copy=${copyFlag}`;
    } catch (err) {
      btn.disabled = false;
      if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('editor.err_save_article'));
    }
  });

  document.addEventListener('click', async (e) => {
    const delBtn = e.target.closest('[data-delete-translation]');
    if (!delBtn) return;
    const lang = delBtn.dataset.deleteTranslation;
    const artId = delBtn.dataset.articleId;
    const ok = await window.TaarifaModal.confirm(
      t('admin.editor_confirm_delete_tr'),
      t('admin.editor_delete_tr_title')
    );
    if (!ok) return;
    delBtn.disabled = true;
    try {
      await window.TaarifaApi.del(`/api/v1/articles/${artId}/translations/${encodeURIComponent(lang)}`);
      if (window.TaarifaToast) window.TaarifaToast.success(t('admin.editor_toast_tr_deleted'));
      window.location.href = `/admin/articles/${artId}/edit`;
    } catch (err) {
      delBtn.disabled = false;
      if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.save_error'));
    }
  });

  document.addEventListener('click', async (e) => {
    const seoBtn = e.target.closest('[data-generate-tr-seo]');
    if (!seoBtn) return;
    const lang = seoBtn.dataset.generateTrSeo;
    const artId = seoBtn.dataset.articleId;
    seoBtn.disabled = true;
    try {
      await window.TaarifaApi.post(`/api/v1/ai/seo/article/${artId}`, { lang, async: false });
      if (window.TaarifaToast) window.TaarifaToast.success(t('admin.ai_seo_generated_toast'));
      window.location.reload();
    } catch (err) {
      seoBtn.disabled = false;
      if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.ai_seo_err'));
    }
  });
})();
