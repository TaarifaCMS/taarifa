(() => {
  const t = (key, params) => (window.TaarifaI18n ? window.TaarifaI18n.t(key, params) : key);

  const form = document.getElementById('migrationForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const payload = Object.fromEntries(fd.entries());
    payload.port = Number(payload.port) || 3306;

    const resEl = document.getElementById('migrationResult');
    if (resEl) {
      resEl.textContent = t('admin.mig_running');
      resEl.className = 'status-msg';
    }

    try {
      const data = await window.TaarifaApi.post('/api/v1/migration/joomla', payload);
      if (resEl) {
        resEl.className = 'status-msg is-success';
        resEl.innerHTML = t('admin.mig_done_summary', {
          cats: Number(data.catCount) || 0,
          arts: Number(data.artCount) || 0,
          tags: Number(data.tagCount) || 0,
          maps: Number(data.tagMapCount) || 0
        });
      }
      if (window.TaarifaToast) window.TaarifaToast.success(t('admin.mig_done_toast'));
    } catch (err) {
      if (resEl) {
        resEl.className = 'status-msg is-error';
        resEl.textContent = err.message || t('admin.mig_err');
      }
      if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.mig_err'));
    }
  });
})();
