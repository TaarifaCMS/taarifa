(() => {
  function getContainer() {
    let box = document.getElementById('taToastContainer');
    if (!box) {
      box = document.createElement('div');
      box.id = 'taToastContainer';
      box.className = 'ta-toast-container';
      document.body.appendChild(box);
    }
    return box;
  }

  function show(message, type = 'info', timeoutMs = 3200) {
    const container = getContainer();
    const el = document.createElement('div');
    el.className = 'ta-toast is-' + type;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, timeoutMs);
  }

  window.TaarifaToast = {
    show,
    success: (msg) => show(msg, 'success'),
    error: (msg) => show(msg, 'error', 4500),
    info: (msg) => show(msg, 'info')
  };
})();
