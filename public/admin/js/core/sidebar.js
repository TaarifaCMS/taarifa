(() => {
  const STORAGE_KEY = 'ta_admin_sidebar_collapsed';
  const body = document.body;
  const sidebar = document.getElementById('adminSidebar');
  const backdrop = document.getElementById('adminSidebarBackdrop');
  const collapseBtn = document.getElementById('adminSidebarCollapseBtn');
  const openBtn = document.getElementById('adminSidebarOpenBtn');

  if (!sidebar) return;

  if (localStorage.getItem(STORAGE_KEY) === '1' && window.innerWidth > 960) {
    body.classList.add('sidebar-collapsed');
  }

  function closeMobile() {
    body.classList.remove('sidebar-mobile-open');
  }

  if (collapseBtn) {
    collapseBtn.addEventListener('click', () => {
      const collapsed = body.classList.toggle('sidebar-collapsed');
      localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0');
    });
  }

  if (openBtn) {
    openBtn.addEventListener('click', () => {
      body.classList.toggle('sidebar-mobile-open');
    });
  }

  if (backdrop) {
    backdrop.addEventListener('click', closeMobile);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMobile();
  });

  sidebar.addEventListener('click', (e) => {
    if (e.target.closest('a.admin-nav-item') && window.innerWidth <= 960) {
      closeMobile();
    }
  });
})();
