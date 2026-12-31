(() => {
  const t = (key) => (window.TaarifaI18n ? window.TaarifaI18n.t(key) : key);
  const createForm = document.getElementById('createCategoryForm');
  const getEditingCat = () => window.TaarifaCategories?.getEditingCategory() || null;
  const setEditingCat = (cat) => window.TaarifaCategories?.setEditingCategory(cat);
  const setAiMode = (mode, rowCat = null) => window.TaarifaCategories?.setAiMode(mode, rowCat);
  const submitEditCategory = () => window.TaarifaCategories?.submitEditCategory();

  function syncCreateCategoryButtons() {
    const titleInput = document.getElementById('createCatTitleInput');
    const hasTitle = Boolean(String(titleInput?.value || '').trim());
    const btnManual = document.getElementById('createAndManualTranslateCatBtn');
    const btnSeo = document.getElementById('createAndAiSeoCatBtn');
    const btnAi = document.getElementById('createAndAiTranslateCatBtn');
    if (btnManual) btnManual.disabled = !hasTitle;
    if (btnSeo) btnSeo.disabled = !hasTitle;
    if (btnAi) btnAi.disabled = !hasTitle;
  }

  const createTitleInputEl = document.getElementById('createCatTitleInput');
  if (createTitleInputEl) {
    createTitleInputEl.addEventListener('input', syncCreateCategoryButtons);
    syncCreateCategoryButtons();
  }

  const editTitleInputEl = document.getElementById('ecTitle');
  if (editTitleInputEl) {
    editTitleInputEl.addEventListener('input', () => {
      const editingCatObj = getEditingCat();
      if (editingCatObj) syncCategoryModalButtons(editingCatObj);
    });
  }


  function fillCategoryModalForLang(cat, langCode) {
    if (!cat) return;
    const trList = Array.isArray(cat.translations) ? cat.translations : [];
    const norm = String(langCode || '').toLowerCase();
    const tr = trList.find(
      x => String(x.lang_sef || '').toLowerCase() === norm || String(x.language || '').toLowerCase() === norm
    );

    if (tr) {
      document.getElementById('ecTitle').value = tr.title || '';
      document.getElementById('ecAlias').value = tr.slug || '';
      document.getElementById('ecIntro').value = tr.intro_text || '';
      document.getElementById('ecDesc').value = tr.description || '';
      document.getElementById('ecMetaTitle').value = tr.meta_title || '';
      document.getElementById('ecMetaDesc').value = tr.meta_description || '';
      document.getElementById('ecMetaKey').value = tr.meta_keywords || '';
    } else if (norm === String(cat.lang_sef || '').toLowerCase() || norm === String(cat.language || '').toLowerCase()) {
      document.getElementById('ecTitle').value = cat.title || '';
      document.getElementById('ecAlias').value = cat.slug || cat.alias || '';
      document.getElementById('ecIntro').value = cat.intro_text || '';
      document.getElementById('ecDesc').value = cat.description || '';
      document.getElementById('ecMetaTitle').value = cat.meta_title || '';
      document.getElementById('ecMetaDesc').value = cat.meta_description || cat.metadesc || '';
      document.getElementById('ecMetaKey').value = cat.meta_keywords || cat.metakey || '';
    } else {
      document.getElementById('ecTitle').value = '';
      document.getElementById('ecAlias').value = '';
      document.getElementById('ecIntro').value = '';
      document.getElementById('ecDesc').value = '';
      document.getElementById('ecMetaTitle').value = '';
      document.getElementById('ecMetaDesc').value = '';
      document.getElementById('ecMetaKey').value = '';
    }
  }



  const escHtml = (str) => (window.TaarifaUI ? window.TaarifaUI.escapeHtml(str) : String(str ?? ''));

  function renderCategoryLinkedTranslations(cat, activeLang) {
    const wrap = document.getElementById('ecLinkedTranslationsWrap');
    const tbody = document.getElementById('ecLinkedTranslationsBody');
    if (!wrap || !tbody) return;

    const trList = Array.isArray(cat?.translations) ? cat.translations : [];
    if (trList.length === 0) {
      wrap.classList.add('ta-hidden');
      tbody.innerHTML = '';
      return;
    }

    wrap.classList.remove('ta-hidden');
    const activeLow = String(activeLang || '').toLowerCase();

    tbody.innerHTML = trList.map((tr) => {
      const code = tr.lang_sef || tr.language || '';
      const isCur = code.toLowerCase() === activeLow;
      const isPub = tr.status === 'published';
      const isOrig = Number(tr.language_id) === Number(cat.original_language_id);
      const badgeCls = isPub ? 'ta-badge-success' : (tr.status === 'machine' ? 'ta-badge-warning' : 'ta-badge-neutral');
      const statusLabel = isPub
        ? t('admin.status_published')
        : (tr.status === 'machine' ? t('admin.status_ai_draft') : t('admin.status_pending'));
      const hasSeo = Boolean(
        String(tr.meta_title || '').trim() &&
        String(tr.meta_description || '').trim() &&
        String(tr.meta_keywords || '').trim()
      );

      return `<tr>
        <td><code>${escHtml(code)}</code></td>
        <td><strong>${escHtml(tr.title)}</strong></td>
        <td><span class="ta-badge ${badgeCls}">${escHtml(statusLabel)}</span></td>
        <td>
          <div class="table-actions">
            <button type="button" class="ta-btn ta-btn-sm ${isCur ? 'ta-btn-primary' : 'ta-btn-secondary'}"
                    data-ec-switch-lang="${escHtml(code)}">${escHtml(t('admin.btn_edit'))}</button>
            ${!hasSeo ? `<button type="button" class="ta-btn ta-btn-secondary ta-btn-sm" data-ec-tr-seo="${escHtml(code)}">✨ SEO</button>` : ''}
            ${!isPub ? `<button type="button" class="ta-btn ta-btn-accent ta-btn-sm" data-ec-tr-publish="${escHtml(code)}">${escHtml(t('admin.btn_publish'))}</button>` : ''}
            ${!isOrig ? `<button type="button" class="ta-btn ta-btn-danger ta-btn-sm" data-ec-tr-delete="${escHtml(code)}">${escHtml(t('admin.ban_delete'))}</button>` : ''}
          </div>
        </td>
      </tr>`;
    }).join('');
  }

  function syncCategoryModalButtons(cat) {
    const langSel = document.getElementById('ecLanguage');
    const pubSel = document.getElementById('ecPublished');
    const pubBtn = document.getElementById('editModalPublishCatBtn');
    const manualTrBtn = document.getElementById('editModalManualTrCatBtn');
    const aiTrBtn = document.getElementById('editModalAiTranslateCatBtn');

    if (pubBtn && pubSel) {
      let trPublished = true;
      if (cat && langSel) {
        const curLow = String(langSel.value || '').toLowerCase();
        const trList = Array.isArray(cat.translations) ? cat.translations : [];
        const curTr = trList.find(
          tr => String(tr.lang_sef || '').toLowerCase() === curLow || String(tr.language || '').toLowerCase() === curLow
        );
        trPublished = Boolean(curTr && curTr.status === 'published');
      }
      pubBtn.classList.toggle('ta-hidden', String(pubSel.value) === '1' && trPublished);
    }

    const hasEditTitle = Boolean(String(document.getElementById('ecTitle')?.value || '').trim());
    const editSeoBtnEl = document.getElementById('editModalAiSeoCatBtn');
    if (editSeoBtnEl) editSeoBtnEl.disabled = !hasEditTitle;
    if (!hasEditTitle) {
      if (manualTrBtn) manualTrBtn.disabled = true;
      if (aiTrBtn) aiTrBtn.disabled = true;
      return;
    }
    if (cat && langSel) {
      const trList = Array.isArray(cat.translations) ? cat.translations : [];
      const created = new Set(trList.map(tr => String(tr.lang_sef || tr.language || '').toLowerCase()).filter(Boolean));
      const allOpts = Array.from(langSel.options).map(o => o.value.toLowerCase()).filter(Boolean);
      const hasMissing = allOpts.some(code => !created.has(code));
      if (manualTrBtn) manualTrBtn.disabled = !hasMissing;
      if (aiTrBtn) aiTrBtn.disabled = !hasMissing;
    }
  }

  function openCategoryEditModal(cat, preferredLang) {
    setEditingCat(cat);
    document.getElementById('ecId').value = cat.id;
    document.getElementById('ecParentId').value = String(cat.parent_id || 0);
    document.getElementById('ecIcon').value = cat.icon || '';
    document.getElementById('ecOrdering').value = cat.ordering || 0;
    document.getElementById('ecPublished').value = String(cat.published ?? 1);
    document.getElementById('ecMetaKey').value = cat.metakey || '';

    const langSel = document.getElementById('ecLanguage');
    const initialLang = preferredLang || cat.lang_sef || cat.language || 'ru';
    if (langSel) {
      const opt = Array.from(langSel.options).find(
        o => o.value.toLowerCase() === String(initialLang).toLowerCase()
      );
      if (opt) langSel.value = opt.value;
    }

    const chosenLang = langSel ? langSel.value : initialLang;
    fillCategoryModalForLang(cat, chosenLang);
    renderCategoryLinkedTranslations(cat, chosenLang);
    syncCategoryModalButtons(cat);
    window.TaarifaModal.open('editCategoryModal');
  }

  const ecLanguageSelect = document.getElementById('ecLanguage');
  if (ecLanguageSelect) {
    ecLanguageSelect.addEventListener('change', () => {
      const editingCatObj = getEditingCat();
      if (editingCatObj) {
        fillCategoryModalForLang(editingCatObj, ecLanguageSelect.value);
        renderCategoryLinkedTranslations(editingCatObj, ecLanguageSelect.value);
        syncCategoryModalButtons(editingCatObj);
      }
    });
  }


  document.addEventListener('click', async (e) => {
    const editingCatObj = window.TaarifaCategories?.getEditingCategory() || null;

    const createSeoBtn = e.target.closest('#createAndAiSeoCatBtn');
    if (createSeoBtn) {
      const titleVal = String(document.getElementById('createCatTitleInput')?.value || '').trim();
      if (!titleVal) return;
      createSeoBtn.disabled = true;
      try {
        const lang = document.getElementById('createCatLang')?.value || 'ru';
        const introVal = createForm?.querySelector('[name="intro_text"]')?.value || '';
        const descVal = createForm?.querySelector('[name="description"]')?.value || '';
        const res = await window.TaarifaApi.post(`/api/v1/ai/seo/category/0`, {
          lang,
          async: false,
          preview: true,
          title: titleVal,
          intro_text: introVal,
          description: descVal
        });
        if (res && res.seo && createForm) {
          const mt = createForm.querySelector('[name="meta_title"]');
          const md = createForm.querySelector('[name="metadesc"]');
          const mk = createForm.querySelector('[name="metakey"]');
          if (mt) mt.value = res.seo.meta_title || '';
          if (md) md.value = res.seo.meta_description || '';
          if (mk) mk.value = res.seo.metakey || '';
        }
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.ai_seo_generated_toast'));
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.ai_seo_err'));
      } finally {
        syncCreateCategoryButtons();
      }
      return;
    }

    const editSeoBtn = e.target.closest('#editModalAiSeoCatBtn');
    if (editSeoBtn) {
      const catId = Number(document.getElementById('ecId')?.value || 0);
      const titleVal = String(document.getElementById('ecTitle')?.value || '').trim();
      if (!titleVal) return;
      editSeoBtn.disabled = true;
      try {
        const lang = document.getElementById('ecLanguage')?.value || 'ru';
        const res = await window.TaarifaApi.post(`/api/v1/ai/seo/category/${catId}`, {
          lang,
          async: false,
          preview: true,
          title: titleVal,
          intro_text: document.getElementById('ecIntro')?.value || '',
          description: document.getElementById('ecDesc')?.value || ''
        });
        if (res && res.seo) {
          document.getElementById('ecMetaTitle').value = res.seo.meta_title || '';
          document.getElementById('ecMetaDesc').value = res.seo.meta_description || '';
          document.getElementById('ecMetaKey').value = res.seo.metakey || '';
        }
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.ai_seo_generated_toast'));
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.ai_seo_err'));
      } finally {
        if (editingCatObj) syncCategoryModalButtons(editingCatObj);
        else editSeoBtn.disabled = false;
      }
      return;
    }



    if (e.target.closest('#editModalManualTrCatBtn')) {
      const langSel = document.getElementById('ecLanguage');
      const targetSel = document.getElementById('manualCatTrTargetLang');
      if (langSel && targetSel && editingCatObj) {
        const trList = Array.isArray(editingCatObj.translations) ? editingCatObj.translations : [];
        const created = new Set(trList.map(tr => String(tr.lang_sef || tr.language || '').toLowerCase()).filter(Boolean));
        const curLow = String(langSel.value || '').toLowerCase();
        targetSel.innerHTML = Array.from(langSel.options)
          .filter(o => o.value.toLowerCase() !== curLow)
          .map(o => {
            const hasTr = created.has(o.value.toLowerCase());
            const suffix = hasTr ? t('admin.editor_manual_tr_exists') : t('admin.editor_manual_tr_new');
            return `<option value="${escHtml(o.value)}" ${!hasTr ? 'selected' : ''}>${escHtml(o.textContent)} — ${escHtml(suffix)}</option>`;
          })
          .join('');
        window.TaarifaModal.open('manualCategoryTranslateModal');
      }
      return;
    }

    if (e.target.closest('#confirmManualCatTranslateBtn')) {
      const targetLang = document.getElementById('manualCatTrTargetLang')?.value || '';
      const copySource = Boolean(document.getElementById('manualCatTrCopySourceCheck')?.checked);
      const langSel = document.getElementById('ecLanguage');
      if (!targetLang || !langSel || !editingCatObj) return;

      const srcSnapshot = {
        title: document.getElementById('ecTitle')?.value || '',
        intro: document.getElementById('ecIntro')?.value || '',
        desc: document.getElementById('ecDesc')?.value || '',
        metaTitle: document.getElementById('ecMetaTitle')?.value || '',
        metaDesc: document.getElementById('ecMetaDesc')?.value || '',
        metaKey: document.getElementById('ecMetaKey')?.value || ''
      };

      try {
        await submitEditCategory();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.cat_err_save'));
        return;
      }
      langSel.value = targetLang;
      fillCategoryModalForLang(editingCatObj, targetLang);

      if (copySource && !document.getElementById('ecTitle').value) {
        document.getElementById('ecTitle').value = srcSnapshot.title;
        document.getElementById('ecIntro').value = srcSnapshot.intro;
        document.getElementById('ecDesc').value = srcSnapshot.desc;
        document.getElementById('ecMetaTitle').value = srcSnapshot.metaTitle;
        document.getElementById('ecMetaDesc').value = srcSnapshot.metaDesc;
        document.getElementById('ecMetaKey').value = srcSnapshot.metaKey;
      }

      renderCategoryLinkedTranslations(editingCatObj, targetLang);
      syncCategoryModalButtons(editingCatObj);
      window.TaarifaModal.close('manualCategoryTranslateModal');
      document.getElementById('ecTitle')?.focus();
      return;
    }

    const switchLangBtn = e.target.closest('[data-ec-switch-lang]');
    if (switchLangBtn && editingCatObj) {
      const langSel = document.getElementById('ecLanguage');
      const code = switchLangBtn.dataset.ecSwitchLang;
      if (langSel && code) {
        const opt = Array.from(langSel.options).find(
          o => o.value.toLowerCase() === String(code).toLowerCase()
        );
        if (opt) langSel.value = opt.value;
        fillCategoryModalForLang(editingCatObj, opt ? opt.value : code);
        renderCategoryLinkedTranslations(editingCatObj, opt ? opt.value : code);
        syncCategoryModalButtons(editingCatObj);
      }
      return;
    }

    const trSeoBtn = e.target.closest('[data-ec-tr-seo]');
    if (trSeoBtn && editingCatObj) {
      const lang = trSeoBtn.dataset.ecTrSeo;
      trSeoBtn.disabled = true;
      try {
        await window.TaarifaApi.post(`/api/v1/ai/seo/category/${editingCatObj.id}`, {
          lang,
          async: false
        });
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.ai_seo_generated_toast'));
        window.location.href = `/admin/categories?edit=${editingCatObj.id}&edit_lang=${encodeURIComponent(lang)}`;
      } catch (err) {
        trSeoBtn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.ai_seo_err'));
      }
      return;
    }

    const trPubBtn = e.target.closest('[data-ec-tr-publish]');
    if (trPubBtn && editingCatObj) {
      const lang = trPubBtn.dataset.ecTrPublish;
      trPubBtn.disabled = true;
      try {
        await window.TaarifaApi.patch(`/api/v1/categories/${editingCatObj.id}/translations/${encodeURIComponent(lang)}/publish`, {});
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.editor_toast_tr_published'));
        window.location.href = `/admin/categories?edit=${editingCatObj.id}&edit_lang=${encodeURIComponent(lang)}`;
      } catch (err) {
        trPubBtn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.editor_err_tr_publish'));
      }
      return;
    }

    const trDelBtn = e.target.closest('[data-ec-tr-delete]');
    if (trDelBtn && editingCatObj) {
      const lang = trDelBtn.dataset.ecTrDelete;
      const ok = await window.TaarifaModal.confirm(
        t('admin.editor_confirm_delete_tr'),
        t('admin.editor_delete_tr_title')
      );
      if (!ok) return;
      trDelBtn.disabled = true;
      try {
        await window.TaarifaApi.del(`/api/v1/categories/${editingCatObj.id}/translations/${encodeURIComponent(lang)}`);
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.editor_toast_tr_deleted'));
        window.location.href = `/admin/categories?edit=${editingCatObj.id}`;
      } catch (err) {
        trDelBtn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.save_error'));
      }
      return;
    }

    if (e.target.closest('#editModalAiTranslateCatBtn')) {
      setAiMode('edit', null);
      window.TaarifaModal.close('editCategoryModal');
      window.TaarifaAiTranslate.openFor('category');
      return;
    }

  });

  window.TaarifaCategoryTranslations = {
    syncCreateCategoryButtons,
    fillCategoryModalForLang,
    renderCategoryLinkedTranslations,
    syncCategoryModalButtons,
    openCategoryEditModal
  };
})();
