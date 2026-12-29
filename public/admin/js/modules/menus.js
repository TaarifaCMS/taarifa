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

  document.querySelectorAll('.menu-tree-cell[data-indent]').forEach(el => {
    const px = Number(el.dataset.indent) || 0;
    if (px > 0) el.style.paddingLeft = px + 'px';
  });

  function setVal(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = val;
  }

  function getVal(id) {
    const el = document.getElementById(id);
    return el ? el.value : '';
  }

  function syncMenuItemTypeFields() {
    const type = getVal('miType');
    const groups = {
      miCatGroup: type === 'category',
      miArticleGroup: type === 'article',
      miInfoGroup: type === 'info_page',
      miArchiveGroup: type === 'archive',
      miUrlGroup: type === 'url'
    };
    for (const [id, visible] of Object.entries(groups)) {
      const el = document.getElementById(id);
      if (el) el.style.display = visible ? 'flex' : 'none';
    }
  }

  let editingMenuItemObj = null;

  function fillMenuItemModalForLang(item, langCode) {
    if (!item) return;
    const trList = Array.isArray(item.translations) ? item.translations : [];
    const norm = String(langCode || '').toLowerCase();
    const tr = trList.find(
      x => String(x.lang_sef || '').toLowerCase() === norm || String(x.language || '').toLowerCase() === norm
    );

    if (tr) {
      setVal('miTitle', tr.title || '');
      setVal('miAlias', tr.slug || '');
      if (item.type === 'url') setVal('miLink', tr.link || '');
    } else if (norm === String(item.lang_sef || '').toLowerCase() || norm === String(item.language || '').toLowerCase()) {
      setVal('miTitle', item.title || '');
      setVal('miAlias', item.slug || item.alias || '');
      if (item.type === 'url') setVal('miLink', item.link || '');
    } else {
      setVal('miTitle', '');
      setVal('miAlias', '');
      if (item.type === 'url') setVal('miLink', '');
    }
  }

  const miLanguageSelect = document.getElementById('miLanguage');
  if (miLanguageSelect) {
    miLanguageSelect.addEventListener('change', () => {
      if (editingMenuItemObj) {
        fillMenuItemModalForLang(editingMenuItemObj, miLanguageSelect.value);
      }
    });
  }

  const typeSelector = document.getElementById('menuTypeSelector');
  if (typeSelector) {
    typeSelector.addEventListener('change', () => {
      window.location.href = '/admin/menus?menutype=' + encodeURIComponent(typeSelector.value);
    });
  }

  const miTypeSelect = document.getElementById('miType');
  if (miTypeSelect) {
    miTypeSelect.addEventListener('change', syncMenuItemTypeFields);
  }

  function bindAutoTitle(selectId, stripPrefix = false) {
    const sel = document.getElementById(selectId);
    const titleInput = document.getElementById('miTitle');
    if (!sel || !titleInput) return;
    sel.addEventListener('change', () => {
      if (titleInput.value.trim() || !sel.value) return;
      let text = sel.options[sel.selectedIndex].textContent.trim();
      text = text.replace(/^[—\s]+/, '').replace(/\s*\(\/.*\)$/, '');
      if (stripPrefix) text = text.replace(/^#\d+\s*—\s*/, '');
      titleInput.value = text;
    });
  }
  bindAutoTitle('miTargetCategory', false);
  const setSelectedArticle = (id, label = '') => window.TaarifaMenusHelpers?.setSelectedArticle(id, label);
  const menuTypeForm = document.getElementById('menuTypeForm');
  if (menuTypeForm) {
    menuTypeForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = getVal('mtId');
      const showHomeEl = document.getElementById('mtShowHome');
      const showArticlesEl = document.getElementById('mtShowArticles');
      const showSubcatsEl = document.getElementById('mtShowSubcategories');
      const payload = {
        title: getVal('mtTitle').trim(),
        menutype: getVal('mtCode').trim(),
        position: getVal('mtPosition') || 'none',
        ordering: Number(getVal('mtOrdering')) || 0,
        show_home: showHomeEl && showHomeEl.checked ? 1 : 0,
        show_articles: showArticlesEl && showArticlesEl.checked ? 1 : 0,
        show_subcategories: showSubcatsEl && showSubcatsEl.checked ? 1 : 0,
        description: getVal('mtDesc').trim()
      };

      try {
        if (id) {
          await window.TaarifaApi.put('/api/v1/menus/types/' + id, payload);
        } else {
          await window.TaarifaApi.post('/api/v1/menus/types', payload);
        }
        window.location.href = '/admin/menus?menutype=' + encodeURIComponent(payload.menutype);
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.menus_err_save_menu'));
      }
    });
  }

  async function saveMenuItemFromModal() {
    const id = getVal('miId');
    const type = getVal('miType');

    let targetId = null;
    if (type === 'category') targetId = Number(getVal('miTargetCategory')) || null;
    else if (type === 'article') targetId = Number(getVal('miTargetArticle')) || null;
    else if (type === 'info_page') targetId = Number(getVal('miTargetInfo')) || null;
    else if (type === 'archive') targetId = Number(getVal('miTargetYear')) || null;

    const payload = {
      menutype: getVal('miMenuType'),
      type,
      title: getVal('miTitle').trim(),
      alias: getVal('miAlias').trim(),
      target_id: targetId,
      link: type === 'url' ? getVal('miLink').trim() : '',
      parent_id: Number(getVal('miParentId')) || 0,
      icon: getVal('miIcon').trim(),
      ordering: Number(getVal('miOrdering')) || 0,
      browser_nav: Number(getVal('miBrowserNav')) || 0,
      published: Number(getVal('miPublished')),
      language: getVal('miLanguage') || 'ru'
    };

    const saved = id
      ? await window.TaarifaApi.put('/api/v1/menus/items/' + id, payload)
      : await window.TaarifaApi.post('/api/v1/menus/items', payload);

    return { saved, menutype: payload.menutype };
  }

  let activeAiMenuMode = 'modal'; // 'modal' | 'row'
  let activeAiRowItem = null;

  if (window.TaarifaAiTranslate) {
    window.TaarifaAiTranslate.register({
      entityType: 'menu_item',
      getSourceLang() {
        if (activeAiMenuMode === 'row' && activeAiRowItem) return activeAiRowItem.lang_sef || activeAiRowItem.language || '';
        return getVal('miLanguage') || '';
      },
      async resolveEntityId() {
        if (activeAiMenuMode === 'row' && activeAiRowItem) return Number(activeAiRowItem.id);
        const { saved } = await saveMenuItemFromModal();
        return saved && saved.id ? saved.id : null;
      }
    });
  }

  const menuItemForm = document.getElementById('menuItemForm');
  if (menuItemForm) {
    menuItemForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const { menutype } = await saveMenuItemFromModal();
        window.location.href = '/admin/menus?menutype=' + encodeURIComponent(menutype);
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.menus_err_save_item'));
      }
    });
  }

  document.addEventListener('click', async (e) => {
    if (e.target.closest('#modalAiTranslateMenuItemBtn')) {
      activeAiMenuMode = 'modal';
      activeAiRowItem = null;
      window.TaarifaModal.close('menuItemModal');
      window.TaarifaAiTranslate.openFor('menu_item');
      return;
    }

    const rowAiBtn = e.target.closest('[data-ai-translate-menu-item]');
    if (rowAiBtn) {
      const row = rowAiBtn.closest('tr[data-menu-item]');
      activeAiRowItem = JSON.parse(row.dataset.menuItem || '{}');
      activeAiMenuMode = 'row';
      window.TaarifaAiTranslate.openFor('menu_item', activeAiRowItem.lang_sef || activeAiRowItem.language || '');
      return;
    }

    if (e.target.closest('#openNewMenuTypeModalBtn')) {
      setVal('mtId', '');
      setVal('mtTitle', '');
      setVal('mtCode', '');
      const codeEl = document.getElementById('mtCode');
      if (codeEl) codeEl.disabled = false;
      setVal('mtPosition', 'left');
      setVal('mtOrdering', '0');
      const showHomeEl = document.getElementById('mtShowHome');
      if (showHomeEl) showHomeEl.checked = false;
      const showArticlesEl = document.getElementById('mtShowArticles');
      if (showArticlesEl) showArticlesEl.checked = true;
      const showSubcatsEl = document.getElementById('mtShowSubcategories');
      if (showSubcatsEl) showSubcatsEl.checked = true;
      setVal('mtDesc', '');
      window.TaarifaModal.open('menuTypeModal');
      return;
    }

    if (e.target.closest('#openNewItemModalBtn')) {
      editingMenuItemObj = null;
      setVal('miId', '');
      setVal('miMenuType', selectedMenuType);
      setVal('miType', 'category');
      setVal('miTitle', '');
      setVal('miAlias', '');
      setVal('miTargetCategory', '');
      setVal('miTargetArticle', '');
      setVal('miTargetInfo', '');
      setVal('miTargetYear', String(new Date().getFullYear()));
      setVal('miLink', '');
      setVal('miParentId', '0');
      setVal('miIcon', '');
      setVal('miOrdering', '0');
      setVal('miBrowserNav', '0');
      setVal('miPublished', '1');
      const langSel = document.getElementById('miLanguage');
      if (langSel && langSel.options.length > 0) langSel.selectedIndex = 0;
      syncMenuItemTypeFields();
      window.TaarifaModal.open('menuItemModal');
      return;
    }


    const editTypeBtn = e.target.closest('[data-edit-menu-type]');
    if (editTypeBtn) {
      const mt = JSON.parse(editTypeBtn.dataset.editMenuType || '{}');
      setVal('mtId', mt.id || '');
      setVal('mtTitle', mt.title || '');
      setVal('mtCode', mt.menutype || '');
      const codeEl = document.getElementById('mtCode');
      if (codeEl) codeEl.disabled = mt.menutype === 'mainmenu';
      setVal('mtPosition', mt.position || 'none');
      setVal('mtOrdering', mt.ordering || 0);
      const showHomeEl = document.getElementById('mtShowHome');
      if (showHomeEl) showHomeEl.checked = Number(mt.show_home) === 1;
      const showArticlesEl = document.getElementById('mtShowArticles');
      if (showArticlesEl) showArticlesEl.checked = mt.show_articles === undefined ? true : Number(mt.show_articles) === 1;
      const showSubcatsEl = document.getElementById('mtShowSubcategories');
      if (showSubcatsEl) showSubcatsEl.checked = mt.show_subcategories === undefined ? true : Number(mt.show_subcategories) === 1;
      setVal('mtDesc', mt.description || '');
      window.TaarifaModal.open('menuTypeModal');
      return;
    }

    const delTypeBtn = e.target.closest('[data-delete-menu-type]');
    if (delTypeBtn) {
      const id = delTypeBtn.dataset.deleteMenuType;
      const title = delTypeBtn.dataset.menuTitle || '';
      const ok = await window.TaarifaModal.confirm(
        t('admin.menus_confirm_delete_menu', { title }),
        t('admin.menus_delete_menu_title')
      );
      if (!ok) return;
      try {
        await window.TaarifaApi.del('/api/v1/menus/types/' + id);
        window.location.href = '/admin/menus';
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.menus_err_delete_menu'));
      }
      return;
    }

    const editItemBtn = e.target.closest('[data-edit-menu-item]');
    if (editItemBtn) {
      const row = editItemBtn.closest('tr[data-menu-item]');
      const item = JSON.parse(row.dataset.menuItem || '{}');
      editingMenuItemObj = item;

      setVal('miId', item.id);
      setVal('miMenuType', item.menutype || selectedMenuType);
      setVal('miType', item.type || 'url');
      setVal('miTargetCategory', item.type === 'category' ? String(item.target_id || '') : '');
      setSelectedArticle(item.type === 'article' ? item.target_id : '', (item.type === 'article' && item.target_id) ? `#${item.target_id} — ${item.target_title || item.title || ''}` : '');
      setVal('miTargetInfo', item.type === 'info_page' ? String(item.target_id || '') : '');
      setVal('miTargetYear', item.type === 'archive' ? String(item.target_id || new Date().getFullYear()) : String(new Date().getFullYear()));
      setVal('miParentId', String(item.parent_id || 0));
      setVal('miIcon', item.icon || '');
      setVal('miOrdering', item.ordering || 0);
      setVal('miBrowserNav', String(item.browser_nav || 0));
      setVal('miPublished', String(item.published ?? 1));

      const langSel = document.getElementById('miLanguage');
      const initialLang = item.lang_sef || item.language || 'ru';
      if (langSel) {
        const opt = Array.from(langSel.options).find(
          o => o.value.toLowerCase() === String(initialLang).toLowerCase()
        );
        if (opt) langSel.value = opt.value;
      }

      fillMenuItemModalForLang(item, langSel ? langSel.value : initialLang);
      syncMenuItemTypeFields();
      window.TaarifaModal.open('menuItemModal');
      return;
    }

    const toggleItemBtn = e.target.closest('[data-toggle-menu-item]');
    if (toggleItemBtn) {
      const id = toggleItemBtn.dataset.toggleMenuItem;
      const published = Number(toggleItemBtn.dataset.nextPub);
      try {
        await window.TaarifaApi.patch('/api/v1/menus/items/' + id, { published });
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.menus_err_status'));
      }
      return;
    }

    const delItemBtn = e.target.closest('[data-delete-menu-item]');
    if (delItemBtn) {
      const id = delItemBtn.dataset.deleteMenuItem;
      const ok = await window.TaarifaModal.confirm(
        t('admin.menus_confirm_delete_item'),
        t('admin.menus_delete_item_title')
      );
      if (!ok) return;
      try {
        await window.TaarifaApi.del('/api/v1/menus/items/' + id);
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.menus_err_delete_item'));
      }
    }
  });

})();