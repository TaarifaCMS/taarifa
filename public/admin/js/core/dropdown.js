(() => {
  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-dropdown-toggle]');
    if (trigger) {
      const container = trigger.closest('.nav-dropdown, .ta-dropdown');
      if (!container) return;
      const wasOpen = container.classList.contains('open');
      document.querySelectorAll('.nav-dropdown.open, .ta-dropdown.open').forEach(el => el.classList.remove('open'));
      if (!wasOpen) container.classList.add('open');
      return;
    }

    if (!e.target.closest('.nav-dropdown, .ta-dropdown')) {
      document.querySelectorAll('.nav-dropdown.open, .ta-dropdown.open').forEach(el => el.classList.remove('open'));
    }
  });
})();
