const ADMIN_MENU_SECTIONS = [
  {
    id: 'content',
    labelKey: 'admin.menu_section_content',
    items: [
      { tab: 'categories', href: '/admin/categories', icon: '🗂️', labelKey: 'admin.categories', roles: ['admin', 'moderator', 'author'], order: 20 },
      { tab: 'media', href: '/admin/media', icon: '🖼️', labelKey: 'admin.media', roles: ['admin', 'moderator', 'author'], order: 50 }
    ]
  },
  {
    id: 'audience',
    labelKey: 'admin.menu_section_audience',
    items: [
      {
        tab: 'users',
        href: '/admin/users',
        icon: '👥',
        labelKeyByRole: { admin: 'admin.users_roles', moderator: 'admin.users_bans' },
        roles: ['admin', 'moderator'],
        order: 30
      }
    ]
  },
  {
    id: 'appearance',
    labelKey: 'admin.menu_section_appearance',
    items: [
      { tab: 'themes', href: '/admin/themes', icon: '🎨', labelKey: 'admin.themes', roles: ['admin'], order: 40 }
    ]
  },
  {
    id: 'ai_assistant',
    labelKey: 'admin.menu_section_ai',
    items: []
  },
  {
    id: 'system',
    labelKey: 'admin.menu_section_system',
    items: [
      { tab: 'settings', href: '/admin/settings', icon: '⚙️', labelKey: 'admin.settings', roles: ['admin'], order: 10 },
      { tab: 'languages', href: '/admin/languages', icon: '🌐', labelKey: 'admin.languages_manager', roles: ['admin'], order: 20 },
      { href: '/api-docs', icon: '📘', label: 'API Docs ↗', target: '_blank', roles: ['admin'], hideInProduction: true, order: 90 }
    ]
  }
];

function registerAdminMenuItems(items) {
  const list = Array.isArray(items) ? items : (items ? [items] : []);
  for (const item of list) {
    if (!item || !item.section) continue;
    const sec = ADMIN_MENU_SECTIONS.find((s) => s.id === item.section);
    if (!sec) continue;
    const exists = sec.items.some((existing) => (item.tab && existing.tab === item.tab) || (item.href && existing.href === item.href));
    if (exists) continue;
    sec.items.push(item);
    sec.items.sort((a, b) => (Number(a.order ?? 100) - Number(b.order ?? 100)));
  }
}

function removeAdminMenuItemsByModule(moduleName) {
  for (const sec of ADMIN_MENU_SECTIONS) {
    sec.items = sec.items.filter((item) => item.moduleName !== moduleName);
  }
}

function buildAdminMenuForRole(role = 'author', activeTab = '', options = {}) {
  const isProd = options.isProduction ?? (process.env.NODE_ENV === 'production');
  const cfg = options.siteConfig || {};

  return ADMIN_MENU_SECTIONS
    .map((section) => {
      const items = (section.items || [])
        .filter((item) => {
          if (item.roles && !item.roles.includes(role)) return false;
          if (item.hideInProduction && isProd) return false;
          if (item.featureFlag && String(cfg[item.featureFlag] ?? '1') === '0') return false;
          return true;
        })
        .map((item) => {
          const resolvedLabelKey = (item.labelKeyByRole && item.labelKeyByRole[role]) || item.labelKey;
          const matchTabs = Array.isArray(item.activeTabs) ? item.activeTabs : (item.tab ? [item.tab] : []);
          return {
            ...item,
            labelKey: resolvedLabelKey,
            isActive: Boolean(activeTab && matchTabs.includes(activeTab))
          };
        });

      return { ...section, items };
    })
    .filter((section) => section.items.length > 0);
}

module.exports = {
  ADMIN_MENU_SECTIONS,
  registerAdminMenuItems,
  removeAdminMenuItemsByModule,
  buildAdminMenuForRole
};
