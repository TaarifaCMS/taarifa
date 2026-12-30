(() => {
  const t = (key, params) => (window.TaarifaI18n ? window.TaarifaI18n.t(key, params) : key);

  const cfgEl = document.getElementById("aiProvidersConfig");
  let providers = {};
  if (cfgEl) {
    try { providers = JSON.parse(cfgEl.textContent || "{}"); } catch (_) {}
  }

  const tabPanes = {
    general: document.getElementById("aiSettingsPaneGeneral"),
    translator: document.getElementById("aiSettingsPaneTranslator"),
    seo: document.getElementById("aiSettingsPaneSeo")
  };

  function switchSettingsTab(tabName) {
    const activeName = tabPanes[tabName] ? tabName : "general";
    Object.entries(tabPanes).forEach(([key, pane]) => {
      if (pane) pane.classList.toggle("ta-hidden", key !== activeName);
    });
    document.querySelectorAll("[data-ai-settings-tab]").forEach((btn) => {
      const isActive = btn.dataset.aiSettingsTab === activeName;
      btn.classList.toggle("ta-btn-primary", isActive);
      btn.classList.toggle("ta-btn-secondary", !isActive);
    });
  }

  document.addEventListener("click", (e) => {
    const tabBtn = e.target.closest("[data-ai-settings-tab]");
    if (!tabBtn) return;
    e.preventDefault();
    const tab = tabBtn.dataset.aiSettingsTab;
    switchSettingsTab(tab);
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, "", "#" + tab);
    }
  });

  if (tabPanes.general) {
    const initialHash = String(window.location.hash || "").replace(/^#/, "");
    switchSettingsTab(tabPanes[initialHash] ? initialHash : "general");
  }

  const providerSelect = document.getElementById("aiProviderSelect");
  const protocolSelect = document.getElementById("aiProtocolSelect");
  const modelSelect = document.getElementById("aiModelSelect");
  const modelInput = document.getElementById("aiModelInput");
  const endpointInput = document.getElementById("aiEndpointInput");
  const apiKeyInput = document.getElementById("aiApiKeyInput");
  const statusEl = document.getElementById("aiSettingsStatus");

  function showManualModelInput(clearValue = false) {
    if (modelSelect) modelSelect.style.display = "none";
    if (modelInput) {
      modelInput.style.display = "block";
      if (clearValue) modelInput.value = "";
      modelInput.focus();
    }
  }

  function showModelDropdown(models) {
    if (!modelSelect || !modelInput) return;
    const current = modelInput.value.trim();
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
    const optionsHtml = models
      .map(m => `<option value="${esc(m)}" ${m === current ? "selected" : ""}>${esc(m)}</option>`)
      .join("");
    modelSelect.innerHTML = optionsHtml + `<option value="__manual__">✏️ ${esc(t("admin.ai_model"))}...</option>`;

    if (models.includes(current)) {
      modelSelect.value = current;
    } else if (models.length > 0) {
      const preferred =
        models.find(m => m === "gemini-2.5-flash") ||
        models.find(m => m === "gpt-4o-mini") ||
        models.find(m => m.startsWith("gemini-") && m.includes("flash")) ||
        models.find(m => m.includes("mini") || m.includes("haiku")) ||
        models[0];
      modelSelect.value = preferred;
      modelInput.value = preferred;
    }
    modelInput.style.display = "none";
    modelSelect.style.display = "block";
    modelSelect.style.appearance = "auto";
  }

  if (modelSelect) {
    modelSelect.addEventListener("change", () => {
      if (modelSelect.value === "__manual__") {
        showManualModelInput(false);
      } else if (modelInput) {
        modelInput.value = modelSelect.value;
      }
    });
  }

  function getConnectionPayload() {
    const payload = {
      ai_provider: providerSelect ? providerSelect.value : "openai",
      ai_protocol: protocolSelect ? protocolSelect.value : "",
      ai_model: modelInput ? modelInput.value.trim() : "",
      ai_custom_endpoint: endpointInput ? endpointInput.value.trim() : ""
    };
    const rawKey = apiKeyInput ? apiKeyInput.value.trim() : "";
    if (rawKey) payload.ai_api_key = rawKey;
    return payload;
  }

  function syncProviderModelsUi(code) {
    const p = providers[code];
    const btn = document.getElementById("aiLoadModelsBtn");
    const hasStaticModels = Boolean(p && Array.isArray(p.models) && p.models.length > 0);
    if (btn) {
      btn.disabled = hasStaticModels;
    }
    if (hasStaticModels) {
      showModelDropdown(p.models);
    }
  }

  if (providerSelect) {
    syncProviderModelsUi(providerSelect.value);
    providerSelect.addEventListener("change", () => {
      const p = providers[providerSelect.value];
      if (!p) return;
      if (protocolSelect && p.protocol) protocolSelect.value = p.protocol;
      if (endpointInput) {
        endpointInput.value = "";
        endpointInput.placeholder = p.baseUrl || "";
      }
      if (Array.isArray(p.models) && p.models.length > 0) {
        syncProviderModelsUi(providerSelect.value);
      } else {
        syncProviderModelsUi(providerSelect.value);
        showManualModelInput(false);
      }
    });
  }

  const loadModelsBtn = document.getElementById("aiLoadModelsBtn");
  if (loadModelsBtn) {
    loadModelsBtn.addEventListener("click", async () => {
      loadModelsBtn.disabled = true;
      if (statusEl) {
        statusEl.textContent = t("admin.ai_loading_models");
        statusEl.className = "status-msg";
      }
      try {
        const res = await window.TaarifaApi.post("/api/v1/ai-translator/models", getConnectionPayload());
        const models = Array.isArray(res.models) ? res.models : [];
        if (models.length > 0) showModelDropdown(models);
        const msg = t("admin.ai_models_loaded", { count: models.length });
        if (statusEl) { statusEl.textContent = msg; statusEl.className = "status-msg is-success"; }
        if (window.TaarifaToast) window.TaarifaToast.success(msg);
      } catch (err) {
        if (statusEl) { statusEl.textContent = err.message || t("admin.ai_models_err"); statusEl.className = "status-msg is-error"; }
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t("admin.ai_models_err"));
      } finally {
        loadModelsBtn.disabled = false;
      }
    });
  }

  const form = document.getElementById("aiSettingsForm") || document.getElementById("aiTranslatorForm");
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (statusEl) { statusEl.textContent = t("admin.saving"); statusEl.className = "status-msg"; }
      const payload = {
        ...getConnectionPayload(),
        ai_daily_token_limit: Number(document.getElementById("aiDailyLimitInput")?.value) || 500000,
        ai_translator_enabled: document.getElementById("aiEnabledSelect")?.value || "0",
        ai_translator_serbian_translit: document.getElementById("aiSrTranslitSelect")?.value || "1",
        ai_translator_prompt: document.getElementById("aiTranslatorPromptInput")?.value || "",
        ai_seo_enabled: document.getElementById("aiSeoEnabledSelect")?.value || "0",
        ai_seo_title_max: Number(document.getElementById("aiSeoTitleMaxInput")?.value) || 60,
        ai_seo_desc_max: Number(document.getElementById("aiSeoDescMaxInput")?.value) || 160,
        ai_seo_keywords_count: Number(document.getElementById("aiSeoKeywordsCountInput")?.value) || 8,
        ai_seo_prompt: document.getElementById("aiSeoPromptInput")?.value || ""
      };
      try {
        const updated = await window.TaarifaApi.put("/api/v1/ai-translator/settings", payload);
        if (apiKeyInput) {
          apiKeyInput.value = "";
          if (updated.has_api_key) apiKeyInput.placeholder = updated.ai_api_key_masked;
        }
        if (statusEl) { statusEl.textContent = t("admin.saved"); statusEl.className = "status-msg is-success"; }
        if (window.TaarifaToast) window.TaarifaToast.success(t("admin.saved"));
      } catch (err) {
        if (statusEl) { statusEl.textContent = err.message || t("admin.save_error"); statusEl.className = "status-msg is-error"; }
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t("admin.save_error"));
      }
    });
  }

  const testBtn = document.getElementById("aiTestBtn");
  if (testBtn) {
    testBtn.addEventListener("click", async () => {
      testBtn.disabled = true;
      if (statusEl) { statusEl.textContent = t("admin.ai_testing"); statusEl.className = "status-msg"; }
      const payload = getConnectionPayload();
      try {
        const res = await window.TaarifaApi.post("/api/v1/ai-translator/test", payload);
        const msg = t("admin.ai_test_ok", { model: res.model || payload.ai_model });
        if (statusEl) { statusEl.textContent = msg; statusEl.className = "status-msg is-success"; }
        if (window.TaarifaToast) window.TaarifaToast.success(msg);
      } catch (err) {
        if (statusEl) { statusEl.textContent = err.message || t("admin.ai_test_err"); statusEl.className = "status-msg is-error"; }
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t("admin.ai_test_err"));
      } finally {
        testBtn.disabled = false;
      }
    });
  }

  const clearBtn = document.getElementById("aiClearKeyBtn");
  if (clearBtn) {
    clearBtn.addEventListener("click", async () => {
      try {
        await window.TaarifaApi.put("/api/v1/ai-translator/settings", { clear_api_key: true });
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t("admin.save_error"));
      }
    });
  }
})();
