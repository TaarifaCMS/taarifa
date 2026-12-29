(() => {
  const t = (key) => (window.TaarifaI18n ? window.TaarifaI18n.t(key) : key);

  const cfgEl = document.getElementById('wmSiteConfigData');
  let currentSiteConfig = {};
  if (cfgEl) {
    try {
      currentSiteConfig = JSON.parse(cfgEl.textContent || '{}');
    } catch (_) {
      currentSiteConfig = {};
    }
  }

  function buildBaseSettingsPayload(overrides = {}) {
    return {
      ...currentSiteConfig,
      items_per_page: parseInt(currentSiteConfig.items_per_page, 10) || 10,
      widget_most_read_limit: parseInt(currentSiteConfig.widget_most_read_limit, 10) || 5,
      widget_recently_read_limit: parseInt(currentSiteConfig.widget_recently_read_limit, 10) || 4,
      widget_most_discussed_limit: parseInt(currentSiteConfig.widget_most_discussed_limit, 10) || 3,
      ...overrides
    };
  }

  function updateRowLed(row, isEnabled) {
    const cell = row.querySelector('td:first-child');
    if (!cell || cell.querySelector('.led-err')) return;
    cell.innerHTML = isEnabled
      ? '<span class="status-led led-ok" title="' + t('admin.wm_led_ok') + '">✓</span>'
      : '<span class="status-led led-stop" title="' + t('admin.wm_legend_stop') + '">STOP</span>';
  }

  async function runSave(row, btn, asyncSaveFn, isEnabled) {
    const origText = btn.textContent;
    btn.textContent = '...';
    btn.disabled = true;

    try {
      await asyncSaveFn();
      updateRowLed(row, isEnabled);
      btn.textContent = '✓ ' + t('common.saved');
      btn.classList.remove('ta-btn-primary');
      btn.classList.add('ta-btn-accent');
      if (window.TaarifaToast) window.TaarifaToast.success(t('admin.wm_toast_saved'));
      setTimeout(() => {
        btn.textContent = origText;
        btn.classList.remove('ta-btn-accent');
        btn.classList.add('ta-btn-primary');
      }, 1500);
    } catch (err) {
      const firstCell = row.querySelector('td:first-child');
      if (firstCell) {
        firstCell.innerHTML = '<span class="status-led led-err" title="' + t('common.save_error') + '">✕</span>';
      }
      btn.textContent = t('common.save_error');
      if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('common.save_error'));
      setTimeout(() => {
        btn.textContent = origText;
      }, 2000);
    } finally {
      btn.disabled = false;
    }
  }

  document.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-wm-filter]');
    if (tab) {
      const kind = tab.dataset.wmFilter;
      document.querySelectorAll('[data-wm-filter]').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      document.querySelectorAll('.wm-group-header').forEach(row => {
        row.style.display = (kind === 'all' || row.dataset.group === kind) ? '' : 'none';
      });
      document.querySelectorAll('.wm-row').forEach(row => {
        row.style.display = (kind === 'all' || row.dataset.kind === kind) ? '' : 'none';
      });
      return;
    }

    const settingsBtn = e.target.closest('[data-open-feed-settings]');
    if (settingsBtn) {
      const code = settingsBtn.dataset.openFeedSettings;
      if (code === 'home_news_feed') {
        document.getElementById('hfLayout').value = currentSiteConfig.home_feed_layout || 'grid';
        document.getElementById('hfGridCols').value = String(currentSiteConfig.home_feed_grid_cols || '2');
        document.getElementById('hfLimit').value = String(currentSiteConfig.home_feed_limit || '10');
        document.getElementById('hfDefaultSort').value = currentSiteConfig.home_feed_default_sort || 'date_desc';
        const activeFilters = String(currentSiteConfig.home_feed_filters ?? 'category,author,date,issue,only_new')
          .split(',')
          .map(s => s.trim());
        document.querySelectorAll('#homeFeedSettingsForm input[name="hf_filter"]').forEach(cb => {
          cb.checked = activeFilters.includes(cb.value);
        });
        window.TaarifaModal.open('homeFeedSettingsModal');
      } else if (code === 'issues_module') {
        document.getElementById('ifUnassignedEnabled').checked =
          String(currentSiteConfig.issue_unassigned_enabled ?? '1') !== '0';
        window.TaarifaModal.open('issuesFeedSettingsModal');
      } else if (code === 'language_switcher') {
        window.location.href = '/admin/languages';
      }
      return;
    }

    const widgetBtn = e.target.closest('[data-save-widget]');
    if (widgetBtn) {
      const id = widgetBtn.dataset.saveWidget;
      const row = document.getElementById('widget-row-' + id);
      const limitInput = row.querySelector('.w-limit');
      const stateVal = parseInt(row.querySelector('.w-state').value, 10);
      const payload = {
        title: row.querySelector('.w-title').value.trim(),
        position: row.querySelector('.w-pos').value,
        ordering: parseInt(row.querySelector('.w-order').value, 10) || 0,
        items_limit: limitInput ? (parseInt(limitInput.value, 10) || 0) : 0,
        state: stateVal
      };
      runSave(row, widgetBtn, () => window.TaarifaApi.put('/api/v1/widgets/' + id, payload), stateVal === 1);
      return;
    }

    const bannerBtn = e.target.closest('[data-save-banner]');
    if (bannerBtn) {
      const id = bannerBtn.dataset.saveBanner;
      const row = document.getElementById('banner-widget-row-' + id);
      const bannerObj = JSON.parse(row.dataset.banner || '{}');
      const stateVal = parseInt(row.querySelector('.b-state').value, 10);
      const payload = {
        name: row.querySelector('.b-name').value.trim(),
        position: row.querySelector('.b-pos').value,
        banner_type: bannerObj.banner_type,
        image_url: bannerObj.image_url || '',
        click_url: bannerObj.click_url || '#',
        custom_html: bannerObj.custom_html || '',
        max_width: Number(bannerObj.max_width) || 0,
        max_height: Number(bannerObj.max_height) || 0,
        ordering: parseInt(row.querySelector('.b-order').value, 10) || 0,
        state: stateVal
      };
      runSave(row, bannerBtn, () => window.TaarifaApi.put('/api/v1/banners/' + id, payload), stateVal === 1);
      return;
    }

    const moduleBtn = e.target.closest('[data-save-module]');
    if (moduleBtn) {
      const code = moduleBtn.dataset.saveModule;
      const row = document.getElementById('module-row-' + code);
      const settingKey = row.dataset.settingKey;
      const positionKey = row.dataset.positionKey;
      const posSelect = row.querySelector('.m-pos');
      const enabled = parseInt(row.querySelector('.m-state').value, 10) === 1;

      const saveFn = async () => {
        const updates = { [settingKey]: enabled ? '1' : '0' };
        if (positionKey && posSelect) {
          updates[positionKey] = posSelect.value;
        }
        const payload = buildBaseSettingsPayload(updates);
        await window.TaarifaApi.put('/api/v1/settings', payload);
        Object.assign(currentSiteConfig, updates);
      };

      runSave(row, moduleBtn, saveFn, enabled);
    }
  });

  const homeFeedForm = document.getElementById('homeFeedSettingsForm');
  if (homeFeedForm) {
    homeFeedForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const filters = Array.from(homeFeedForm.querySelectorAll('input[name="hf_filter"]:checked'))
        .map(cb => cb.value)
        .join(',');

      const updates = {
        home_feed_layout: document.getElementById('hfLayout').value,
        home_feed_grid_cols: document.getElementById('hfGridCols').value,
        home_feed_limit: String(Math.max(1, parseInt(document.getElementById('hfLimit').value, 10) || 10)),
        home_feed_default_sort: document.getElementById('hfDefaultSort').value,
        home_feed_filters: filters
      };

      try {
        await window.TaarifaApi.put('/api/v1/settings', buildBaseSettingsPayload(updates));
        Object.assign(currentSiteConfig, updates);
        window.TaarifaModal.close('homeFeedSettingsModal');
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.wm_hf_saved'));
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('common.save_error'));
      }
    });
  }

  const issuesFeedForm = document.getElementById('issuesFeedSettingsForm');
  if (issuesFeedForm) {
    issuesFeedForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const updates = {
        issue_unassigned_enabled: document.getElementById('ifUnassignedEnabled').checked ? '1' : '0'
      };
      try {
        await window.TaarifaApi.put('/api/v1/settings', buildBaseSettingsPayload(updates));
        Object.assign(currentSiteConfig, updates);
        window.TaarifaModal.close('issuesFeedSettingsModal');
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.wm_if_saved'));
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('common.save_error'));
      }
    });
  }
})();

(() => {
  const importBtn = document.getElementById("cfgImportZipBtn");
  const importInput = document.getElementById("cfgImportZipInput");

  if (importBtn && importInput) {
    importBtn.addEventListener("click", () => importInput.click());
    importInput.addEventListener("change", async () => {
      const file = importInput.files && importInput.files[0];
      if (!file) return;
      const fd = new FormData();
      fd.append("file", file);
      importBtn.disabled = true;
      try {
        const res = await fetch("/api/v1/configurator/import-zip", { method: "POST", body: fd });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || err.error || "ZIP import failed");
        }
        location.reload();
      } catch (err) {
        importBtn.disabled = false;
        importInput.value = "";
        if (window.TaarifaToast) window.TaarifaToast.error(err.message);
      }
    });
  }

  document.addEventListener("click", async (e) => {
    const applyBtn = e.target.closest("[data-cfg-apply]");
    const installBtn = e.target.closest("[data-cfg-install]");
    const btn = applyBtn || installBtn;
    if (!btn || !window.TaarifaApi) return;

    btn.disabled = true;
    try {
      if (applyBtn) {
        await window.TaarifaApi.post("/api/v1/configurator/presets/" + encodeURIComponent(applyBtn.dataset.cfgApply) + "/apply", {});
      } else if (installBtn) {
        await window.TaarifaApi.post("/api/v1/configurator/presets/" + encodeURIComponent(installBtn.dataset.cfgInstall) + "/install", {});
      }
      location.reload();
    } catch (err) {
      btn.disabled = false;
      if (window.TaarifaToast) window.TaarifaToast.error(err.message || "Error");
    }
  });
})();

(() => {
  const openSaveBtn = document.getElementById("cfgSaveAsPresetBtn");
  const saveForm = document.getElementById("savePresetForm");
  if (openSaveBtn) {
    openSaveBtn.addEventListener("click", () => {
      if (window.TaarifaModal) window.TaarifaModal.open("savePresetModal");
    });
  }
  if (saveForm) {
    saveForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const title = document.getElementById("savePresetTitleInput")?.value.trim() || "";
      const code = document.getElementById("savePresetCodeInput")?.value.trim() || "";
      const description = document.getElementById("savePresetDescInput")?.value.trim() || "";
      const submitBtn = document.getElementById("savePresetSubmitBtn");
      if (!title || !window.TaarifaApi) return;

      if (submitBtn) submitBtn.disabled = true;
      try {
        await window.TaarifaApi.post("/api/v1/configurator/presets", { title, code, description });
        location.reload();
      } catch (err) {
        if (submitBtn) submitBtn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || "Error");
      }
    });
  }
})();

(() => {
  const card = document.getElementById("cfgJsonEditorCard");
  const textarea = document.getElementById("cfgJsonTextarea");
  const saveJsonBtn = document.getElementById("cfgSaveJsonBtn");
  const dirtyBanner = document.getElementById("cfgJsonDirtyBanner");
  const dirtySaveBtn = document.getElementById("cfgDirtySaveAsBtn");
  if (!card || !textarea) return;

  const presetCode = card.dataset.activePresetCode || "";
  const isReadonly = card.dataset.activePresetReadonly === "1";

  function syncLiveJsonFromUi() {
    let baseObj = {};
    try {
      baseObj = JSON.parse(textarea.value || "{}");
    } catch (_) {
      baseObj = { code: presetCode, version: "1.0.0" };
    }

    const modules = [];
    const systemWidgets = {};
    document.querySelectorAll("tr.wm-row[data-kind=module]").forEach((row) => {
      const mType = row.dataset.moduleType || "";
      const code = row.dataset.moduleCode || "";
      const stateSel = row.querySelector(".m-state");
      const posSel = row.querySelector(".m-pos");
      const enabled = stateSel ? stateSel.value === "1" : true;
      const pos = posSel ? posSel.value : "";

      if (mType === "feature_module") {
        const canonical = row.querySelector("code")?.textContent?.trim() || code;
        if (enabled && canonical) modules.push(canonical);
      } else if (code && enabled) {
        systemWidgets[code] = pos ? { position: pos } : {};
      }
    });

    const widgets = {};
    document.querySelectorAll("tr.wm-row[data-kind=widget]").forEach((row) => {
      const code = row.querySelector("code")?.textContent?.trim() || "";
      const stateSel = row.querySelector(".w-state");
      const posSel = row.querySelector(".w-pos");
      if (code && stateSel && stateSel.value === "1") {
        widgets[code] = { position: posSel ? posSel.value : "right" };
      }
    });

    const banners = [];
    document.querySelectorAll("tr.wm-row[data-kind=banner]").forEach((row) => {
      const stateSel = row.querySelector(".b-state");
      const titleEl = row.querySelector("strong");
      if (stateSel && stateSel.value === "1") {
        const label = titleEl ? titleEl.textContent.trim() : (row.dataset.bannerId || "");
        if (label) banners.push(label);
      }
    });

    baseObj.modules = modules;
    baseObj.systemWidgets = systemWidgets;
    baseObj.widgets = widgets;
    baseObj.banners = banners;

    textarea.value = JSON.stringify(baseObj, null, 2);
    if (dirtyBanner) dirtyBanner.classList.remove("ta-hidden");
  }

  document.addEventListener("change", (e) => {
    if (e.target.closest("tr.wm-row")) {
      syncLiveJsonFromUi();
    }
  });

  if (dirtySaveBtn) {
    dirtySaveBtn.addEventListener("click", () => {
      if (window.TaarifaModal) window.TaarifaModal.open("savePresetModal");
    });
  }

  if (saveJsonBtn && !isReadonly && presetCode) {
    saveJsonBtn.addEventListener("click", async () => {
      try {
        JSON.parse(textarea.value);
      } catch (_) {
        if (window.TaarifaToast) window.TaarifaToast.error(window.TaarifaI18n ? window.TaarifaI18n.t("admin.cfg_json_invalid") : "Invalid JSON");
        return;
      }
      saveJsonBtn.disabled = true;
      try {
        await window.TaarifaApi.put("/api/v1/configurator/presets/" + encodeURIComponent(presetCode), { json: textarea.value });
        location.reload();
      } catch (err) {
        saveJsonBtn.disabled = false;
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || "Error");
      }
    });
  }
})();
