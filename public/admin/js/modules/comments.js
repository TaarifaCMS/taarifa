(() => {
  const t = (key) => (window.TaarifaI18n ? window.TaarifaI18n.t(key) : key);

  document.addEventListener('click', async (e) => {
    const stateBtn = e.target.closest('[data-comment-state]');
    if (stateBtn) {
      const id = stateBtn.dataset.commentState;
      const state = Number(stateBtn.dataset.nextState);
      try {
        await window.TaarifaApi.patch('/api/v1/comments/' + id, { state });
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.comments_err_moderate'));
      }
      return;
    }

    const delBtn = e.target.closest('[data-delete-comment]');
    if (delBtn) {
      const id = delBtn.dataset.deleteComment;
      const ok = await window.TaarifaModal.confirm(
        t('admin.comments_confirm_delete'),
        t('admin.comments_delete_title')
      );
      if (!ok) return;
      try {
        await window.TaarifaApi.del('/api/v1/comments/' + id);
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.comments_err_delete'));
      }
    }
  });
})();
