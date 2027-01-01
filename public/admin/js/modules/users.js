(() => {
  const t = (key) => (window.TaarifaI18n ? window.TaarifaI18n.t(key) : key);

  document.addEventListener('click', async (e) => {
    const saveBtn = e.target.closest('[data-save-user]');
    if (saveBtn) {
      const id = saveBtn.dataset.saveUser;
      const row = document.getElementById('user-row-' + id);
      const roleEl = row.querySelector('.u-role');
      const banVal = row.querySelector('.u-ban-hours').value;

      const payload = {
        ban_reason: row.querySelector('.u-ban-reason').value.trim()
      };
      if (roleEl) payload.role = roleEl.value;
      if (banVal !== '') payload.ban_hours = Number(banVal);

      try {
        await window.TaarifaApi.patch('/api/v1/users/' + id, payload);
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.users_err_save'));
      }
      return;
    }

    const delBtn = e.target.closest('[data-delete-user]');
    if (delBtn) {
      const id = delBtn.dataset.deleteUser;
      const ok = await window.TaarifaModal.confirm(
        t('admin.users_confirm_delete'),
        t('admin.users_delete_title')
      );
      if (!ok) return;

      try {
        await window.TaarifaApi.del('/api/v1/users/' + id);
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.users_err_delete'));
      }
    }
  });
})();

document.addEventListener('click', async (e) => {
  const actBtn = e.target.closest('[data-activate-user]');
  if (!actBtn) return;
  const id = actBtn.dataset.activateUser;
  actBtn.disabled = true;
  try {
    await window.TaarifaApi.patch('/api/v1/users/' + id, { is_activated: true });
    window.location.reload();
  } catch (err) {
    actBtn.disabled = false;
    alert(err.message || 'Error');
  }
});
