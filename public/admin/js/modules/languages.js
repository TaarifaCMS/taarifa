(() => {
  const t = (key) => (window.TaarifaI18n ? window.TaarifaI18n.t(key) : key);

  const cfgEl = document.getElementById('languagesPageConfig');
  let baseSettings = {};
  if (cfgEl) {
    try {
      baseSettings = JSON.parse(cfgEl.textContent || '{}');
    } catch (_) {}
  }

  function syncDefaultLanguageCheckboxes() {
    const selectedDefault = document.querySelector('.lang-default-radio:checked')?.value || 'ru';
    document.querySelectorAll('.lang-enabled-cb').forEach(cb => {
      if (cb.value === selectedDefault) {
        cb.checked = true;
        cb.disabled = true;
      } else {
        cb.disabled = false;
      }
    });
  }

  document.addEventListener('change', (e) => {
    if (e.target.matches('.lang-default-radio')) {
      syncDefaultLanguageCheckboxes();
    }
  });

  const form = document.getElementById('languagesForm');
  const statusEl = document.getElementById('languagesStatus');

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (statusEl) {
        statusEl.textContent = t('admin.saving');
        statusEl.className = 'status-msg';
      }

      const defaultLang = document.querySelector('.lang-default-radio:checked')?.value || baseSettings.default_language || 'ru';
      const enabledCodes = Array.from(document.querySelectorAll('.lang-enabled-cb:checked')).map(cb => cb.value);
      if (!enabledCodes.includes(defaultLang)) {
        enabledCodes.unshift(defaultLang);
      }

      const { system, ...writableSettings } = baseSettings;
      const payload = {
        ...writableSettings,
        default_language: defaultLang,
        enabled_languages: enabledCodes.join(','),
        language_switcher_enabled: document.getElementById('langSwitcherEnabled').value,
        language_switcher_position: document.getElementById('langSwitcherPosition').value
      };

      try {
        await window.TaarifaApi.put('/api/v1/settings', payload);
        if (statusEl) {
          statusEl.textContent = t('admin.saved');
          statusEl.className = 'status-msg is-success';
        }
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.saved'));
        setTimeout(() => window.location.reload(), 400);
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
