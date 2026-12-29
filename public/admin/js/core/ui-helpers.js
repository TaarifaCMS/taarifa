(() => {
  const t = (key) => (window.TaarifaI18n ? window.TaarifaI18n.t(key) : key);

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function withButtonState(btn, asyncFn, options = {}) {
    if (!btn) return asyncFn();
    const origText = btn.textContent;
    const loadingText = options.loadingText || '...';
    const successText = options.successText || ('✓ ' + t('common.saved'));
    const errorText = options.errorText || t('common.save_error');

    btn.textContent = loadingText;
    btn.disabled = true;

    try {
      const result = await asyncFn();
      btn.textContent = successText;
      btn.classList.add('ta-btn-accent');
      setTimeout(() => {
        btn.textContent = origText;
        btn.classList.remove('ta-btn-accent');
      }, 1500);
      return result;
    } catch (err) {
      btn.textContent = errorText;
      btn.classList.add('ta-btn-danger');
      setTimeout(() => {
        btn.textContent = origText;
        btn.classList.remove('ta-btn-danger');
      }, 2000);
      throw err;
    } finally {
      btn.disabled = false;
    }
  }

  async function copyToClipboard(text, btn) {
    await navigator.clipboard.writeText(text);
    if (btn) {
      const orig = btn.textContent;
      btn.textContent = t('common.done');
      btn.classList.add('ta-btn-success');
      setTimeout(() => {
        btn.textContent = orig;
        btn.classList.remove('ta-btn-success');
      }, 1400);
    }
  }

  function setStatus(el, text, isError = false) {
    if (!el) return;
    el.textContent = text || '';
    el.classList.remove('is-success', 'is-error');
    if (text) {
      el.classList.add(isError ? 'is-error' : 'is-success');
    }
  }

  window.TaarifaUI = {
    escapeHtml,
    withButtonState,
    copyToClipboard,
    setStatus
  };
})();
