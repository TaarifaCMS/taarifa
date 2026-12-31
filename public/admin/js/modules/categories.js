(() => {
  const t = (key) => (window.TaarifaI18n ? window.TaarifaI18n.t(key) : key);

  document.querySelectorAll('.cat-tree-cell[data-indent]').forEach(el => {
    const px = Number(el.dataset.indent) || 0;
    if (px > 0) el.style.paddingLeft = px + 'px';
  });

  let activeAiMode = 'create'; // 'create' | 'edit' | 'row'
  let activeRowCat = null;
  let editingCatObj = null;

  const createForm = document.getElementById('createCategoryForm');

  const syncCreateCategoryButtons = () => window.TaarifaCategoryTranslations?.syncCreateCategoryButtons();
  const openCategoryEditModal = (cat, preferredLang) => window.TaarifaCategoryTranslations?.openCategoryEditModal(cat, preferredLang);

  window.TaarifaCategories = {
    getEditingCategory: () => editingCatObj,
    setEditingCategory: (cat) => { editingCatObj = cat; },
    setAiMode: (mode, rowCat = null) => {
      activeAiMode = mode;
      activeRowCat = rowCat;
    },
    submitEditCategory
  };

  async function submitCreateCategory() {
    const fd = new FormData(createForm);
    const payload = {
      title: String(fd.get('title') || '').trim(),
      alias: String(fd.get('alias') || '').trim(),
      parent_id: Number(fd.get('parent_id')) || 0,
      language: String(fd.get('language') || 'ru').trim() || 'ru',
      icon: String(fd.get('icon') || '').trim(),
      ordering: Number(fd.get('ordering')) || 0,
      published: Number(fd.get('published')),
      intro_text: fd.get('intro_text') || '',
      description: fd.get('description') || '',
      meta_title: fd.get('meta_title') || '',
      metadesc: fd.get('metadesc') || '',
      metakey: fd.get('metakey') || ''
    };
    return window.TaarifaApi.post('/api/v1/categories', payload);
  }

  async function submitEditCategory(extra = {}) {
    const id = document.getElementById('ecId').value;
    const payload = {
      title: document.getElementById('ecTitle').value,
      alias: document.getElementById('ecAlias').value,
      parent_id: Number(document.getElementById('ecParentId').value) || 0,
      language: document.getElementById('ecLanguage').value || 'ru',
      icon: document.getElementById('ecIcon').value,
      ordering: Number(document.getElementById('ecOrdering').value) || 0,
      published: Number(document.getElementById('ecPublished').value),
      intro_text: document.getElementById('ecIntro').value,
      description: document.getElementById('ecDesc').value,
      meta_title: document.getElementById('ecMetaTitle').value,
      metadesc: document.getElementById('ecMetaDesc').value,
      metakey: document.getElementById('ecMetaKey').value,
      ...extra
    };
    return window.TaarifaApi.put('/api/v1/categories/' + id, payload);
  }

  if (window.TaarifaAiTranslate) {
    window.TaarifaAiTranslate.register({
      entityType: 'category',
      getSourceLang() {
        if (activeAiMode === 'row' && activeRowCat) return activeRowCat.lang_sef || activeRowCat.language || '';
        if (activeAiMode === 'edit') return document.getElementById('ecLanguage')?.value || '';
        return document.getElementById('createCatLang')?.value || '';
      },
      async resolveEntityId() {
        if (activeAiMode === 'row' && activeRowCat) return Number(activeRowCat.id);
        if (activeAiMode === 'edit') {
          const updated = await submitEditCategory();
          return updated.id;
        }
        const created = await submitCreateCategory();
        return created.id;
      }
    });
  }

  if (createForm) {
    createForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const statusEl = document.getElementById('catCreateStatus');
      if (statusEl) {
        statusEl.textContent = '';
        statusEl.className = 'status-msg';
      }

      try {
        await submitCreateCategory();
        window.location.reload();
      } catch (err) {
        if (statusEl) {
          statusEl.textContent = err.message || t('admin.cat_err_create');
          statusEl.className = 'status-msg is-error';
        }
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.cat_err_create'));
      }
    });
  }

  const editForm = document.getElementById('editCategoryForm');
  if (editForm) {
    editForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await submitEditCategory();
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.cat_err_save'));
      }
    });
  }

  document.addEventListener('click', async (e) => {

    if (e.target.closest('#createCatResetBtn')) {
      if (createForm) createForm.reset();
      syncCreateCategoryButtons();
      return;
    }

    if (e.target.closest('#createCatSaveStayBtn')) {
      try {
        const created = await submitCreateCategory();
        window.location.href = `/admin/categories?edit=${created.id}`;
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.cat_err_create'));
      }
      return;
    }

    if (e.target.closest('#createAndManualTranslateCatBtn')) {
      try {
        const created = await submitCreateCategory();
        window.location.href = `/admin/categories?edit=${created.id}&open_tr=1`;
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.cat_err_create'));
      }
      return;
    }

    if (e.target.closest('#editModalSaveStayCatBtn')) {
      const btn = e.target.closest('#editModalSaveStayCatBtn');
      btn.disabled = true;
      try {
        const updated = await submitEditCategory();
        const savedLang = String(document.getElementById('ecLanguage')?.value || 'ru');
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.saved'));
        window.location.href = `/admin/categories?edit=${updated.id}&edit_lang=${encodeURIComponent(savedLang)}`;
      } catch (err) {
        btn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.cat_err_save'));
      }
      return;
    }

    if (e.target.closest('#createAndAiTranslateCatBtn')) {
      activeAiMode = 'create';
      activeRowCat = null;
      window.TaarifaAiTranslate.openFor('category');
      return;
    }


    if (e.target.closest('#editModalPublishCatBtn')) {
      const pubSel = document.getElementById('ecPublished');
      if (pubSel) pubSel.value = '1';
      try {
        const updated = await submitEditCategory({ translation_status: 'published' });
        const savedLang = String(document.getElementById('ecLanguage')?.value || '');
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.editor_toast_tr_published'));
        window.location.href = `/admin/categories?edit=${updated.id}&edit_lang=${encodeURIComponent(savedLang)}`;
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.cat_err_save'));
      }
      return;
    }

    const rowAiBtn = e.target.closest('[data-ai-translate-category]');
    if (rowAiBtn) {
      const row = rowAiBtn.closest('tr[data-category]');
      activeRowCat = JSON.parse(row.dataset.category || '{}');
      activeAiMode = 'row';
      window.TaarifaAiTranslate.openFor('category', activeRowCat.lang_sef || activeRowCat.language || '');
      return;
    }

    const langBadgeBtn = e.target.closest('[data-edit-category-lang]');
    if (langBadgeBtn) {
      const row = langBadgeBtn.closest('tr[data-category]');
      const cat = JSON.parse(row.dataset.category || '{}');
      openCategoryEditModal(cat, langBadgeBtn.dataset.editCategoryLang);
      return;
    }

    const editBtn = e.target.closest('[data-edit-category]');
    if (editBtn) {
      const row = editBtn.closest('tr[data-category]');
      const cat = JSON.parse(row.dataset.category || '{}');
      openCategoryEditModal(cat);
      return;
    }


    const delBtn = e.target.closest('[data-delete-category]');
    if (delBtn) {
      const id = delBtn.dataset.deleteCategory;
      const ok = await window.TaarifaModal.confirm(t('admin.cat_confirm_delete'), t('admin.cat_delete_title'));
      if (!ok) return;

      try {
        await window.TaarifaApi.del('/api/v1/categories/' + id);
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.cat_err_delete'));
      }
    }
  });

  const urlParams = new URLSearchParams(window.location.search);
  const autoEditId = urlParams.get('edit');
  if (autoEditId) {
    const runAutoOpen = () => {
      const targetRow = document.querySelector(`tr[data-node-id="${CSS.escape(autoEditId)}"]`);
      if (targetRow) {
        const cat = JSON.parse(targetRow.dataset.category || '{}');
        const editLang = urlParams.get('edit_lang') || '';
        openCategoryEditModal(cat, editLang || undefined);
        if (urlParams.get('open_tr') === '1') {
          document.getElementById('editModalManualTrCatBtn')?.click();
        }
        if (window.history && window.history.replaceState) {
          window.history.replaceState(null, '', '/admin/categories');
        }
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', runAutoOpen, { once: true });
    } else {
      queueMicrotask(runAutoOpen);
    }
  }

})();
