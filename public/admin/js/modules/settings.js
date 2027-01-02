(() => {
  const t = (key) => (window.TaarifaI18n ? window.TaarifaI18n.t(key) : key);

  document.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-settings-tab]');
    if (!tab) return;

    const target = tab.dataset.settingsTab;
    document.querySelectorAll('[data-settings-tab]').forEach(btn => btn.classList.remove('active'));
    tab.classList.add('active');

    document.querySelectorAll('[data-settings-pane]').forEach(pane => {
      pane.style.display = pane.dataset.settingsPane === target ? 'block' : 'none';
    });
  });

  const form = document.getElementById('settingsForm');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const payload = Object.fromEntries(fd.entries());
      payload.items_per_page = Number(payload.items_per_page) || 15;
      payload.widget_most_read_limit = Number(payload.widget_most_read_limit) || 5;
      payload.widget_recently_read_limit = Number(payload.widget_recently_read_limit) || 4;
      payload.widget_most_discussed_limit = Number(payload.widget_most_discussed_limit) || 3;

      const statusEl = document.getElementById('settingsStatus');
      if (statusEl) {
        statusEl.textContent = t('admin.saving');
        statusEl.className = 'status-msg';
      }

      try {
        await window.TaarifaApi.put('/api/v1/settings', payload);
        if (statusEl) {
          statusEl.textContent = t('admin.saved');
          statusEl.className = 'status-msg is-success';
        }
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.saved'));
      } catch (err) {
        if (statusEl) {
          statusEl.textContent = err.message || t('admin.save_error');
          statusEl.className = 'status-msg is-error';
        }
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.save_error'));
      }
    });
  }
})();

document.getElementById('smtpSendTestBtn')?.addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  const to = document.getElementById('smtpTestRecipient')?.value || '';
  const t = (key) => (window.TaarifaI18n ? window.TaarifaI18n.t(key) : key);
  btn.disabled = true;
  try {
    const sf = document.getElementById('settingsForm'); if (sf) { const fd = new FormData(sf); const payload = {}; for (const [k, v] of fd.entries()) payload[k] = v; await window.TaarifaApi.put('/api/v1/settings', payload); } await window.TaarifaApi.post('/api/v1/settings/test-email', { to });
    if (window.TaarifaToast) window.TaarifaToast.success(t('admin.settings_smtp_test_ok'));
  } catch (err) {
    if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.save_error'));
  } finally {
    btn.disabled = false;
  }
});
