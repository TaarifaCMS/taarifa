(() => {
  const t = (key, params) => (window.TaarifaI18n ? window.TaarifaI18n.t(key, params) : key);
  const cfgEl = document.getElementById('themeEditorConfig');
  let themeName = 'default';
  let filePath = 'css/theme.css';
  if (cfgEl) {
    try {
      const cfg = JSON.parse(cfgEl.textContent || '{}');
      if (cfg.themeName) themeName = cfg.themeName;
      if (cfg.filePath) filePath = cfg.filePath;
    } catch (_) {}
  }
  const codeArea = document.getElementById('codeEditorArea');

  function switchMode(mode) {
    const isGrid = mode === 'grid';
    const gridPanel = document.getElementById('gridBuilderPanel');
    const codePanel = document.getElementById('codeEditorPanel');
    const tabGrid = document.getElementById('tabGridBtn');
    const tabCode = document.getElementById('tabCodeBtn');
    if (gridPanel) gridPanel.classList.toggle('ta-hidden', !isGrid);
    if (codePanel) codePanel.classList.toggle('ta-hidden', isGrid);
    if (tabGrid) tabGrid.classList.toggle('active', isGrid);
    if (tabCode) tabCode.classList.toggle('active', !isGrid);
  }

  document.addEventListener('click', async (e) => {
    const modeBtn = e.target.closest('[data-theme-mode]');
    if (modeBtn) {
      switchMode(modeBtn.dataset.themeMode);
      return;
    }

    const activateBtn = e.target.closest('#activateThemeBtn');
    if (activateBtn) {
      activateBtn.disabled = true;
      try {
        await window.TaarifaApi.post('/api/v1/themes/' + encodeURIComponent(themeName) + '/activate');
        window.location.reload();
      } catch (err) {
        activateBtn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.themes_err_activate'));
      }
      return;
    }

    const saveFileBtn = e.target.closest('#saveThemeFileBtn');
    if (saveFileBtn && codeArea) {
      const statusEl = document.getElementById('codeSaveStatus');
      if (statusEl) {
        statusEl.textContent = t('admin.saving');
        statusEl.className = 'status-msg';
      }

      try {
        await window.TaarifaApi.put('/api/v1/themes/' + encodeURIComponent(themeName) + '/file', {
          filePath,
          content: codeArea.value
        });
        if (statusEl) {
          statusEl.textContent = t('common.saved');
          statusEl.className = 'status-msg is-success';
        }
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.themes_file_saved'));
      } catch (err) {
        if (statusEl) {
          statusEl.textContent = err.message || t('common.save_error');
          statusEl.className = 'status-msg is-error';
        }
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('common.save_error'));
      }
    }
  });


  if (codeArea) {
    codeArea.addEventListener('keydown', function (e) {
      if (e.key === 'Tab') {
        e.preventDefault();
        const start = this.selectionStart;
        const end = this.selectionEnd;
        this.value = this.value.substring(0, start) + '  ' + this.value.substring(end);
        this.selectionStart = this.selectionEnd = start + 2;
      }
    });
  }

  const cloneForm = document.getElementById('cloneThemeForm');
  if (cloneForm) {
    cloneForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const target = document.getElementById('cloneTargetTheme').value.trim();
      if (!target) return;

      try {
        await window.TaarifaApi.post('/api/v1/themes/clone', {
          sourceTheme: themeName,
          targetTheme: target
        });
        window.location.href = '/admin/themes?theme=' + encodeURIComponent(target);
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.themes_err_clone'));
      }
    });
  }

  const zipForm = document.getElementById('zipImportForm');
  if (zipForm) {
    zipForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const progressEl = document.getElementById('zipUploadProgress');
      const submitBtn = document.getElementById('zipSubmitBtn');

      if (progressEl) {
        progressEl.style.display = 'block';
        progressEl.className = 'ta-badge ta-badge-info';
        progressEl.textContent = '⏳ ' + t('admin.themes_zip_progress');
      }
      if (submitBtn) submitBtn.disabled = true;

      try {
        const fd = new FormData(e.target);
        const data = await window.TaarifaApi.uploadFormData('/api/v1/themes/import', fd);
        if (progressEl) {
          progressEl.className = 'ta-badge ta-badge-success';
          progressEl.textContent = t('admin.themes_zip_done');
        }
        window.location.href = '/admin/themes?theme=' + encodeURIComponent(data.theme);
      } catch (err) {
        if (progressEl) {
          progressEl.className = 'ta-badge ta-badge-danger';
          progressEl.textContent = t('admin.themes_zip_err', { message: err.message || '' });
        }
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }
})();

