(() => {
  const t = (key, params = {}) => {
    let str = window.TaarifaI18n ? window.TaarifaI18n.t(key) : key;
    for (const [k, v] of Object.entries(params)) {
      str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
    return str;
  };

  const panes = {
    catalog: document.getElementById('extPaneCatalog'),
    upload: document.getElementById('extPaneUpload'),
    installed: document.getElementById('extPaneInstalled')
  };

  document.querySelectorAll('[data-ext-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.extTab;
      document.querySelectorAll('[data-ext-tab]').forEach((b) => {
        b.classList.toggle('ta-btn-primary', b === btn);
        b.classList.toggle('ta-btn-secondary', b !== btn);
      });
      for (const [key, pane] of Object.entries(panes)) {
        if (pane) pane.classList.toggle('ta-hidden', key !== target);
      }
    });
  });

  const regForm = document.getElementById('extRegistryForm');
  if (regForm) {
    regForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const url = document.getElementById('extRegistryUrlInput')?.value.trim() || '';
      try {
        await window.TaarifaApi.put('/api/v1/extensions/registry', { registry_url: url });
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.saved'));
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.save_error'));
      }
    });
  }

  const zipForm = document.getElementById('extZipUploadForm');
  if (zipForm) {
    zipForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const file = document.getElementById('extZipFileInput')?.files?.[0];
      if (!file) return;
      const btn = document.getElementById('extZipSubmitBtn');
      if (btn) btn.disabled = true;

      try {
        const fd = new FormData();
        fd.append('package', file);
        fd.append('overwrite', document.getElementById('extZipOverwriteInput')?.checked ? '1' : '0');
        const res = await fetch('/api/v1/extensions/install-zip', {
          method: 'POST',
          body: fd,
          credentials: 'same-origin'
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || data.error || t('admin.save_error'));
        if (window.TaarifaToast) {
          window.TaarifaToast.success(t('admin.ext_installed_ok', { name: data.name, version: data.version }));
        }
        window.location.reload();
      } catch (err) {
        if (btn) btn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.save_error'));
      }
    });
  }

  document.addEventListener('click', async (e) => {
    const remoteBtn = e.target.closest('[data-ext-remote-install]');
    if (remoteBtn) {
      remoteBtn.disabled = true;
      try {
        const res = await window.TaarifaApi.post('/api/v1/extensions/install-remote', {
          downloadUrl: remoteBtn.dataset.url,
          overwrite: remoteBtn.dataset.overwrite === '1'
        });
        if (window.TaarifaToast) {
          window.TaarifaToast.success(t('admin.ext_installed_ok', { name: res.name, version: res.version }));
        }
        window.location.reload();
      } catch (err) {
        remoteBtn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.save_error'));
      }
      return;
    }

    const toggleBtn = e.target.closest('[data-ext-toggle-mod]');
    if (toggleBtn) {
      const name = toggleBtn.dataset.extToggleMod;
      const enabled = toggleBtn.dataset.nextEnabled === '1';
      toggleBtn.disabled = true;
      try {
        await window.TaarifaApi.patch(`/api/v1/extensions/modules/${encodeURIComponent(name)}/toggle`, { enabled });
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.ext_restart_notice'));
        window.location.reload();
      } catch (err) {
        toggleBtn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.save_error'));
      }
      return;
    }

    const uninstModBtn = e.target.closest('[data-ext-uninstall-mod]');
    if (uninstModBtn) {
      const name = uninstModBtn.dataset.extUninstallMod;
      if (!window.confirm(t('admin.ext_confirm_uninstall', { name }))) return;
      uninstModBtn.disabled = true;
      try {
        await window.TaarifaApi.del(`/api/v1/extensions/modules/${encodeURIComponent(name)}`);
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.ext_uninstalled_ok', { name }));
        window.location.reload();
      } catch (err) {
        uninstModBtn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.save_error'));
      }
      return;
    }

    const uninstThemeBtn = e.target.closest('[data-ext-uninstall-theme]');
    if (uninstThemeBtn) {
      const name = uninstThemeBtn.dataset.extUninstallTheme;
      if (!window.confirm(t('admin.ext_confirm_uninstall', { name }))) return;
      uninstThemeBtn.disabled = true;
      try {
        await window.TaarifaApi.del(`/api/v1/extensions/themes/${encodeURIComponent(name)}`);
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.ext_uninstalled_ok', { name }));
        window.location.reload();
      } catch (err) {
        uninstThemeBtn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.save_error'));
      }
    }
  });
})();
