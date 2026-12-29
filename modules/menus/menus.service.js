const menusRepo = require('./menus.repository');
const trRepo = require('../../core/i18n/translations.repository');
const { slugify } = require('../../core/utils/slugify');
const { invalidateShellCache } = require('../../core/theme-engine/shell');
const { BadRequestError, ConflictError, NotFoundError } = require('../../core/server/AppError');

function normalizePosition(pos) {
  const clean = String(pos || 'none').trim().toLowerCase();
  if (!clean || clean === 'none') return 'none';
  return /^[a-z0-9_-]{1,32}$/.test(clean) ? clean : 'none';
}

function normalizeMenuCode(code) {
  const clean = String(code || '').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
  if (!clean) {
    throw new BadRequestError({ code: 'menu_invalid_code' });
  }
  return clean;
}

function buildLangPrefix(langObj) {
  if (!langObj || langObj.is_default) return '';
  return `/${langObj.sef}`;
}

async function resolveMenuLink(data, langObj, context = null) {
  const type = data.type || 'url';
  const targetId = data.target_id ? Number(data.target_id) : null;
  const prefix = buildLangPrefix(langObj);

  if (type === 'home') return prefix || '/';
  if (type === 'separator') return '#';

  if (type === 'category' && targetId && context?.categories) {
    const cat = await context.categories.getById(targetId, { lang: langObj?.sef || null });
    if (!cat) throw new BadRequestError({ code: 'menu_category_not_found' });
    return `${prefix}/category/${cat.slug || cat.alias}`;
  }

  if (type === 'archive') {
    const year = targetId || new Date().getFullYear();
    return `${prefix}/archive/${year}`;
  }

  if (context?.registry) {
    const linkResolvers = context.registry.getAll('menuLinkTypes');
    const customResolver = linkResolvers.get(type);
    if (typeof customResolver === 'function') {
      return customResolver({ data, targetId, prefix, langObj, context });
    }
  }

  const rawLink = String(data.link || '').trim();
  if (!rawLink) {
    throw new BadRequestError({ code: 'menu_link_required' });
  }
  return rawLink;
}

function buildMenuTree(items) {
  const map = new Map();
  const roots = [];

  for (const item of items) {
    map.set(item.id, { ...item, children: [] });
  }

  for (const node of map.values()) {
    if (node.parent_id && map.has(node.parent_id) && node.parent_id !== node.id) {
      map.get(node.parent_id).children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

function flattenMenuTree(nodes, depth = 0) {
  let result = [];
  for (const node of nodes) {
    const { children, ...rest } = node;
    result.push({ ...rest, depth });
    if (children && children.length > 0) {
      result = result.concat(flattenMenuTree(children, depth + 1));
    }
  }
  return result;
}

async function listMenuTypes() {
  return menusRepo.findAllMenuTypes();
}

async function createMenuType(payload, context = null) {
  const menutype = normalizeMenuCode(payload.menutype);
  const title = String(payload.title || '').trim();
  if (!title) throw new BadRequestError({ code: 'menu_title_required' });

  const existing = await menusRepo.findMenuTypeByCode(menutype);
  if (existing) throw new ConflictError({ code: 'menu_code_exists', params: { code: menutype } });

  const created = await menusRepo.createMenuType({
    menutype,
    title,
    description: String(payload.description || '').trim(),
    position: normalizePosition(payload.position || 'none'),
    ordering: Number(payload.ordering) || 0,
    show_home: Number(payload.show_home) ? 1 : 0,
    show_articles: payload.show_articles !== undefined ? (Number(payload.show_articles) ? 1 : 0) : 1,
    show_subcategories: payload.show_subcategories !== undefined ? (Number(payload.show_subcategories) ? 1 : 0) : 1
  });
  invalidateShellCache();
  if (context?.events) context.events.emit('menu.changed', created);
  return created;
}

async function updateMenuType(id, payload, context = null) {
  const existing = await menusRepo.findMenuTypeById(id);
  if (!existing) throw new NotFoundError({ code: 'menu_not_found' });

  const patch = {};
  if (payload.menutype !== undefined) {
    const nextCode = normalizeMenuCode(payload.menutype);
    if (nextCode !== existing.menutype) {
      const dup = await menusRepo.findMenuTypeByCode(nextCode);
      if (dup) throw new ConflictError({ code: 'menu_code_exists', params: { code: nextCode } });
    }
    patch.menutype = nextCode;
  }
  if (payload.title !== undefined) patch.title = String(payload.title).trim();
  if (payload.description !== undefined) patch.description = String(payload.description).trim();
  if (payload.position !== undefined) patch.position = normalizePosition(payload.position);
  if (payload.ordering !== undefined) patch.ordering = Number(payload.ordering) || 0;
  if (payload.show_home !== undefined) patch.show_home = Number(payload.show_home) ? 1 : 0;
  if (payload.show_articles !== undefined) patch.show_articles = Number(payload.show_articles) ? 1 : 0;
  if (payload.show_subcategories !== undefined) patch.show_subcategories = Number(payload.show_subcategories) ? 1 : 0;

  const updated = await menusRepo.updateMenuType(id, patch);
  invalidateShellCache();
  if (context?.events) context.events.emit('menu.changed', updated);
  return updated;
}

async function deleteMenuType(id, context = null) {
  const existing = await menusRepo.findMenuTypeById(id);
  if (!existing) throw new NotFoundError({ code: 'menu_not_found' });
  if (existing.menutype === 'mainmenu') {
    throw new BadRequestError({ code: 'menu_mainmenu_protected' });
  }
  await menusRepo.deleteMenuType(id);
  invalidateShellCache();
  if (context?.events) context.events.emit('menu.changed', { id });
}

async function listMenuItemsFlat(menutype = null, lang = 'en') {
  const rows = await menusRepo.findMenuItems({ menutype, onlyPublished: false, lang });
  const tree = buildMenuTree(rows);
  return flattenMenuTree(tree, 0);
}

function enrichItemsWithCategories(rows, categoriesTree = []) {
  const catById = new Map();
  function indexCats(nodes) {
    for (const c of nodes || []) {
      catById.set(Number(c.id), c);
      if (c.children) indexCats(c.children);
    }
  }
  indexCats(categoriesTree);

  return rows.map((item) => {
    if (item.type === 'category' && item.target_id && catById.has(Number(item.target_id))) {
      const cat = catById.get(Number(item.target_id));
      return { ...item, recent_articles: cat.recent_articles || [] };
    }
    return { ...item, recent_articles: [] };
  });
}

async function listPublishedMenuTree(menutype = 'mainmenu', categoriesTree = [], lang = 'en') {
  const rows = await menusRepo.findMenuItems({ menutype, onlyPublished: true, lang });
  if (rows.length === 0) return [];
  return buildMenuTree(enrichItemsWithCategories(rows, categoriesTree));
}

async function listPositionedMenus(categoriesTree = [], lang = 'en') {
  const [types, allItems] = await Promise.all([
    menusRepo.findAllMenuTypes(),
    menusRepo.findMenuItems({ onlyPublished: true, lang })
  ]);

  const enriched = enrichItemsWithCategories(allItems, categoriesTree);

  const byType = new Map();
  for (const item of enriched) {
    if (!byType.has(item.menutype)) byType.set(item.menutype, []);
    byType.get(item.menutype).push(item);
  }

  return types
    .filter((mt) => mt.position && mt.position !== 'none')
    .map((mt) => {
      const itemsTree = buildMenuTree(byType.get(mt.menutype) || []);
      return {
        id: mt.id,
        menutype: mt.menutype,
        title: mt.title,
        position: mt.position,
        ordering: Number(mt.ordering) || 0,
        show_home: Number(mt.show_home) === 1,
        show_articles: mt.show_articles === undefined ? true : Number(mt.show_articles) === 1,
        show_subcategories: mt.show_subcategories === undefined ? true : Number(mt.show_subcategories) === 1,
        items: itemsTree
      };
    });
}

async function createMenuItem(payload, context = null) {
  const title = String(payload.title || '').trim();
  if (!title) throw new BadRequestError({ code: 'menu_item_title_required' });

  const menutype = normalizeMenuCode(payload.menutype || 'mainmenu');
  const menuTypeObj = await menusRepo.findMenuTypeByCode(menutype);
  if (!menuTypeObj) throw new NotFoundError({ code: 'menu_code_not_found', params: { code: menutype } });

  const langObj = await trRepo.resolveLanguage(payload.language || 'en');
  const link = await resolveMenuLink(payload, langObj, context);
  const slug = String(payload.slug || payload.alias || '').trim() || slugify(title);
  const parentId = Number(payload.parent_id) || 0;
  let level = 1;
  if (parentId > 0) {
    const parent = await menusRepo.findMenuItemById(parentId);
    if (parent) level = (Number(parent.level) || 1) + 1;
  }

  const created = await menusRepo.createMenuItem({
    menutype,
    title,
    slug,
    alias: slug,
    link,
    type: payload.type || 'url',
    target_id: payload.target_id ? Number(payload.target_id) : null,
    parent_id: parentId,
    level,
    ordering: Number(payload.ordering) || 0,
    published: payload.published !== undefined ? Number(payload.published) : 1,
    browser_nav: Number(payload.browser_nav) || 0,
    icon: String(payload.icon || '').trim(),
    language: langObj.sef
  });
  invalidateShellCache();
  if (context?.events) context.events.emit('menu.changed', created);
  return created;
}

async function updateMenuItem(id, payload, context = null) {
  const existing = await menusRepo.findMenuItemById(id, payload.language || null);
  if (!existing) throw new NotFoundError({ code: 'menu_item_not_found' });

  const merged = { ...existing, ...payload };
  if (merged.parent_id && Number(merged.parent_id) === Number(id)) {
    throw new BadRequestError({ code: 'menu_item_self_parent' });
  }

  const langObj = await trRepo.resolveLanguage(payload.language || existing.lang_sef || 'en');
  const patch = { language: langObj.sef };

  if (payload.menutype !== undefined) patch.menutype = normalizeMenuCode(payload.menutype);
  if (payload.title !== undefined) patch.title = String(payload.title).trim();
  if (payload.slug !== undefined || payload.alias !== undefined) {
    const rawSlug = payload.slug !== undefined ? payload.slug : payload.alias;
    patch.slug = String(rawSlug || '').trim() || slugify(merged.title);
    patch.alias = patch.slug;
  }
  if (payload.type !== undefined) patch.type = payload.type;
  if (payload.target_id !== undefined) patch.target_id = payload.target_id ? Number(payload.target_id) : null;
  if (payload.parent_id !== undefined) {
    patch.parent_id = Number(payload.parent_id) || 0;
    if (patch.parent_id > 0) {
      const parent = await menusRepo.findMenuItemById(patch.parent_id);
      patch.level = parent ? (Number(parent.level) || 1) + 1 : 1;
    } else {
      patch.level = 1;
    }
  }
  if (payload.ordering !== undefined) patch.ordering = Number(payload.ordering) || 0;
  if (payload.published !== undefined) patch.published = Number(payload.published);
  if (payload.browser_nav !== undefined) patch.browser_nav = Number(payload.browser_nav);
  if (payload.icon !== undefined) patch.icon = String(payload.icon).trim();

  if (payload.type !== undefined || payload.target_id !== undefined || payload.link !== undefined || payload.language !== undefined) {
    patch.link = await resolveMenuLink({ ...existing, ...patch, link: payload.link ?? existing.link }, langObj, context);
  }

  const updated = await menusRepo.updateMenuItem(id, patch);
  invalidateShellCache();
  if (context?.events) context.events.emit('menu.changed', updated);
  return updated;
}

async function deleteMenuItem(id, context = null) {
  const ok = await menusRepo.deleteMenuItem(id);
  if (!ok) throw new NotFoundError({ code: 'menu_item_not_found' });
  invalidateShellCache();
  if (context?.events) context.events.emit('menu.changed', { id });
}

module.exports = {
  buildMenuTree,
  flattenMenuTree,
  listMenuTypes,
  createMenuType,
  updateMenuType,
  deleteMenuType,
  listMenuItemsFlat,
  listPublishedMenuTree,
  listPositionedMenus,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem
};
