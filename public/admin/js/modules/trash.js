(() => {
  const t = (key, params = {}) => {
    let str = window.TaarifaI18n ? window.TaarifaI18n.t(key) : key;
    for (const [k, v] of Object.entries(params)) {
      str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
    return str;
  };

  const typeFilter = document.getElementById('trashTypeFilter');
  if (typeFilter) {
    typeFilter.addEventListener('change', () => {
      const val = typeFilter.value;
      window.location.href = val ? `/admin/trash?type=${encodeURIComponent(val)}` : '/admin/trash';
    });
  }

  document.addEventListener('click', async (e) => {
    const restoreBtn = e.target.closest('[data-trash-restore]');
    if (restoreBtn) {
      const { type, id } = restoreBtn.dataset;
      restoreBtn.disabled = true;
      try {
        await window.TaarifaApi.post(`/api/v1/trash/${encodeURIComponent(type)}/${encodeURIComponent(id)}/restore`, {});
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.trash_restored_ok'));
        window.location.reload();
      } catch (err) {
        restoreBtn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.save_error'));
      }
      return;
    }

    const purgeBtn = e.target.closest('[data-trash-purge]');
    if (purgeBtn) {
      const { type, id, title } = purgeBtn.dataset;
      if (!window.confirm(t('admin.trash_confirm_purge', { title: title || `#${id}` }))) return;
      purgeBtn.disabled = true;
      try {
        await window.TaarifaApi.del(`/api/v1/trash/${encodeURIComponent(type)}/${encodeURIComponent(id)}`);
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.trash_purged_ok'));
        window.location.reload();
      } catch (err) {
        purgeBtn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.save_error'));
      }
      return;
    }

    const emptyBtn = e.target.closest('#emptyTrashBtn');
    if (emptyBtn) {
      if (!window.confirm(t('admin.trash_confirm_empty'))) return;
      emptyBtn.disabled = true;
      try {
        const type = emptyBtn.dataset.trashType || '';
        const query = type ? `?type=${encodeURIComponent(type)}` : '';
        await window.TaarifaApi.del(`/api/v1/trash${query}`);
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.trash_emptied_ok'));
        window.location.reload();
      } catch (err) {
        emptyBtn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.save_error'));
      }
    }
  });
})();
