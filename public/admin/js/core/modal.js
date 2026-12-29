(() => {
  const t = (key) => (window.TaarifaI18n ? window.TaarifaI18n.t(key) : key);

  function open(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('is-open');
    el.setAttribute('aria-hidden', 'false');
    const firstInput = el.querySelector('input:not([type="hidden"]), select, textarea');
    if (firstInput) setTimeout(() => firstInput.focus(), 20);
  }

  function close(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('is-open');
    el.setAttribute('aria-hidden', 'true');
  }

  function closeAll() {
    document.querySelectorAll('.ta-modal-backdrop.is-open').forEach(el => {
      el.classList.remove('is-open');
      el.setAttribute('aria-hidden', 'true');
    });
  }

  function confirmAction(message, title) {
    const resolvedTitle = title || t('common.confirm_title');
    return new Promise((resolve) => {
      let modal = document.getElementById('taGlobalConfirmModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'taGlobalConfirmModal';
        modal.className = 'ta-modal-backdrop';
        modal.setAttribute('aria-hidden', 'true');
        modal.innerHTML =
          '<div class="ta-modal ta-modal-sm" role="dialog" aria-modal="true">' +
            '<div class="ta-modal-header">' +
              '<h3 id="taConfirmTitle"></h3>' +
              '<button type="button" class="ta-modal-close" data-confirm-cancel aria-label="' + t('common.close') + '">&times;</button>' +
            '</div>' +
            '<div class="ta-modal-body"><p id="taConfirmMessage"></p></div>' +
            '<div class="ta-modal-footer">' +
              '<button type="button" class="ta-btn ta-btn-secondary" data-confirm-cancel>' + t('common.cancel') + '</button>' +
              '<button type="button" class="ta-btn ta-btn-danger" data-confirm-ok>' + t('common.confirm') + '</button>' +
            '</div>' +
          '</div>';
        document.body.appendChild(modal);
      }

      modal.querySelector('#taConfirmTitle').textContent = resolvedTitle;
      modal.querySelector('#taConfirmMessage').textContent = message;

      const cleanup = (result) => {
        close('taGlobalConfirmModal');
        modal.querySelectorAll('[data-confirm-cancel]').forEach(b => b.onclick = null);
        modal.querySelector('[data-confirm-ok]').onclick = null;
        resolve(result);
      };

      modal.querySelectorAll('[data-confirm-cancel]').forEach(b => {
        b.onclick = () => cleanup(false);
      });
      modal.querySelector('[data-confirm-ok]').onclick = () => cleanup(true);
      open('taGlobalConfirmModal');
    });
  }

  document.addEventListener('click', (e) => {
    const opener = e.target.closest('[data-modal-open]');
    if (opener) {
      open(opener.dataset.modalOpen);
      return;
    }
    const closer = e.target.closest('[data-modal-close]');
    if (closer) {
      const targetId = closer.dataset.modalClose || closer.closest('.ta-modal-backdrop')?.id;
      if (targetId) close(targetId);
      return;
    }
    if (e.target.classList.contains('ta-modal-backdrop')) {
      close(e.target.id);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAll();
  });

  window.TaarifaModal = {
    open,
    close,
    closeAll,
    confirm: confirmAction
  };
})();
