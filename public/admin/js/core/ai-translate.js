(() => {
  const t = (key, params) => (window.TaarifaI18n ? window.TaarifaI18n.t(key, params) : key);
  const adapters = new Map();
  let currentEntity = null;
  let explicitEntityId = null;
  let isRunning = false;

  const ENDPOINTS = {
    article: (id) => `/api/v1/ai-translator/articles/${id}`,
    category: (id) => `/api/v1/ai-translator/categories/${id}`,
    menu_item: (id) => `/api/v1/ai-translator/menu-items/${id}`,
    poll: (id) => `/api/v1/ai-translator/polls/${id}`
  };

  function openFor(entityType, explicitSourceLang = '', forcedId = null) {
    currentEntity = entityType;
    explicitEntityId = forcedId ? Number(forcedId) : null;
    const adapter = adapters.get(entityType);
    let sourceLang = explicitSourceLang || (adapter && adapter.getSourceLang ? adapter.getSourceLang() : '');
    if (!sourceLang || sourceLang === '*') sourceLang = document.documentElement.lang || 'ru';

    const modal = document.getElementById('aiTranslateModal');
    if (!modal) {
      console.error('[TaarifaAiTranslate] Modal #aiTranslateModal not found on page');
      return;
    }

    modal.querySelectorAll('input[name="target_languages"]').forEach(cb => {
      const code = cb.value;
      const isSameLang = sourceLang && sourceLang !== '*' && (
        sourceLang.toLowerCase() === code.toLowerCase() ||
        sourceLang.toLowerCase().startsWith(code.toLowerCase() + '-')
      );
      cb.disabled = Boolean(isSameLang);
      cb.checked = !isSameLang;
    });

    const prog = document.getElementById('aiTranslateProgress');
    if (prog) {
      prog.textContent = '';
      prog.className = 'status-msg';
    }

    if (window.TaarifaModal) {
      window.TaarifaModal.open('aiTranslateModal');
    } else {
      modal.classList.add('is-open');
    }
  }

  async function executeTranslation() {
    if (isRunning) return;
    const modal = document.getElementById('aiTranslateModal');
    if (!modal) return;

    const prog = document.getElementById('aiTranslateProgress');
    const submitBtn = modal.querySelector('.ta-modal-footer .ta-btn-primary, button[type="submit"]');

    const targetLangs = Array.from(modal.querySelectorAll('input[name="target_languages"]:checked:not(:disabled)'))
      .map(cb => cb.value);

    if (targetLangs.length === 0) {
      if (prog) {
        prog.textContent = t('admin.ai_select_at_least_one');
        prog.className = 'status-msg is-error';
      }
      return;
    }

    const adapter = adapters.get(currentEntity);
    if (!ENDPOINTS[currentEntity]) {
      console.error('[TaarifaAiTranslate] Unknown entity type:', currentEntity);
      return;
    }

    isRunning = true;
    if (submitBtn) submitBtn.disabled = true;
    if (prog) {
      prog.textContent = t('admin.ai_translating_progress');
      prog.className = 'status-msg';
    }

    try {
      const entityId = explicitEntityId || (adapter ? await adapter.resolveEntityId() : null);
      if (!entityId) {
        throw new Error(t('admin.ai_save_first_err'));
      }

      const res = await window.TaarifaApi.post(ENDPOINTS[currentEntity](entityId), {
        target_languages: targetLangs,
        async: true
      });

      const count = Array.isArray(res.translations) ? res.translations.length : (Array.isArray(res.jobs) ? res.jobs.length : targetLangs.length);
      const doneMsg = t('admin.ai_translate_done', { count });
      if (prog) {
        prog.textContent = doneMsg;
        prog.className = 'status-msg is-success';
      }
      if (window.TaarifaToast) window.TaarifaToast.success(doneMsg);

      setTimeout(() => {
        if (window.TaarifaModal) window.TaarifaModal.close('aiTranslateModal');
        if (adapter && adapter.onTranslated) {
          adapter.onTranslated(res);
        } else {
          window.location.reload();
        }
      }, 700);
    } catch (err) {
      if (prog) {
        prog.textContent = err.message || t('admin.ai_translate_err');
        prog.className = 'status-msg is-error';
      }
      if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.ai_translate_err'));
    } finally {
      isRunning = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  document.addEventListener('click', (e) => {
    const openBtn = e.target.closest('#editorAiTranslateBtn, [data-ai-translate-open], .ta-ai-notice button');
    if (openBtn) {
      e.preventDefault();
      const entity = openBtn.dataset.aiTranslateOpen || openBtn.dataset.aiEntity || 'article';
      openFor(entity);
      return;
    }

    const catRowBtn = e.target.closest('[data-ai-translate-category]');
    if (catRowBtn) {
      e.preventDefault();
      openFor('category', catRowBtn.dataset.lang || '', catRowBtn.dataset.aiTranslateCategory);
      return;
    }

    const pollRowBtn = e.target.closest('[data-ai-translate-poll]');
    if (pollRowBtn) {
      e.preventDefault();
      openFor('poll', pollRowBtn.dataset.lang || '', pollRowBtn.dataset.aiTranslatePoll);
      return;
    }

    const menuRowBtn = e.target.closest('[data-ai-translate-menu-item]');
    if (menuRowBtn) {
      e.preventDefault();
      openFor('menu_item', menuRowBtn.dataset.lang || '', menuRowBtn.dataset.aiTranslateMenuItem);
      return;
    }

    const modalSubmitBtn = e.target.closest('#aiTranslateModal .ta-modal-footer .ta-btn-primary, #aiTranslateModal button[type="submit"]');
    if (modalSubmitBtn) {
      e.preventDefault();
      executeTranslation();
    }
  });

  document.addEventListener('submit', (e) => {
    if (e.target && e.target.id === 'aiTranslateForm') {
      e.preventDefault();
      executeTranslation();
    }
  });

  window.TaarifaAiTranslate = {
    register(adapter) {
      if (adapter && adapter.entityType) {
        adapters.set(adapter.entityType, adapter);
      }
    },
    openFor
  };
})();
