const { BadRequestError, NotFoundError } = require('../server/AppError');

function createTrashManager() {
  const providers = new Map();

  function registerProvider(entityType, provider) {
    const key = String(entityType || '').trim();
    if (!key) throw new BadRequestError({ code: 'invalid_trash_provider' });
    if (
      !provider ||
      typeof provider.listTrashed !== 'function' ||
      typeof provider.restore !== 'function' ||
      typeof provider.purge !== 'function'
    ) {
      throw new BadRequestError({ code: 'invalid_trash_provider' });
    }
    providers.set(key, {
      entityType: key,
      labelKey: provider.labelKey || key,
      listTrashed: provider.listTrashed,
      restore: provider.restore,
      purge: provider.purge
    });
  }

  function unregisterProvider(entityType) {
    providers.delete(String(entityType || '').trim());
  }

  function getProviders() {
    return Array.from(providers.values()).map((p) => ({
      entityType: p.entityType,
      labelKey: p.labelKey
    }));
  }

  async function listAllTrashed({ type = '' } = {}) {
    const filterType = String(type || '').trim();
    const entries = filterType
      ? (providers.has(filterType) ? [providers.get(filterType)] : [])
      : Array.from(providers.values());

    const collected = [];
    for (const p of entries) {
      try {
        const items = await p.listTrashed();
        for (const it of Array.isArray(items) ? items : []) {
          collected.push({
            id: Number(it.id),
            entityType: p.entityType,
            labelKey: p.labelKey,
            title: String(it.title || `#${it.id}`),
            subtitle: String(it.subtitle || ''),
            trashedAt: it.trashedAt || it.modified || it.created || null,
            editUrl: it.editUrl || ''
          });
        }
      } catch (_) {}
    }

    collected.sort((a, b) => {
      const ta = a.trashedAt ? new Date(a.trashedAt).getTime() : 0;
      const tb = b.trashedAt ? new Date(b.trashedAt).getTime() : 0;
      return tb - ta;
    });

    return collected;
  }

  async function restoreItem(entityType, id, context = null) {
    const p = providers.get(String(entityType || '').trim());
    if (!p) throw new NotFoundError({ code: 'trash_provider_not_found' });
    return p.restore(Number(id), context);
  }

  async function purgeItem(entityType, id, context = null) {
    const p = providers.get(String(entityType || '').trim());
    if (!p) throw new NotFoundError({ code: 'trash_provider_not_found' });
    return p.purge(Number(id), context);
  }

  async function emptyTrash(entityType = '', context = null) {
    const items = await listAllTrashed({ type: entityType });
    let purged = 0;
    for (const it of items) {
      await purgeItem(it.entityType, it.id, context);
      purged += 1;
    }
    return { purged };
  }

  return Object.freeze({
    registerProvider,
    unregisterProvider,
    getProviders,
    listAllTrashed,
    restoreItem,
    purgeItem,
    emptyTrash
  });
}

function initTrash(context) {
  const manager = createTrashManager();
  if (context) {
    context.trash = manager;
  }
  return manager;
}

module.exports = { createTrashManager, initTrash };
