const { CoreLocalAdapter, CATEGORY_EXT, detectCategoryByExt, isAllowedMimeForExt } = require('./local.adapter');

const REQUIRED_ADAPTER_METHODS = ['listFiles', 'upload', 'getById', 'delete'];

class MediaManager {
  constructor(events) {
    this.events = events;
    this.localAdapter = new CoreLocalAdapter();
    this.adapters = new Map([['local', this.localAdapter]]);
    this.activeAdapterName = 'local';
  }

  registerAdapter(name, adapter) {
    const key = String(name || '').trim().toLowerCase();
    if (!key || !adapter || typeof adapter !== 'object') {
      throw new Error(`Invalid MediaAdapter "${name}"`);
    }
    const missing = REQUIRED_ADAPTER_METHODS.filter((m) => typeof adapter[m] !== 'function');
    if (missing.length > 0) {
      throw new Error(`MediaAdapter "${key}" is missing methods: ${missing.join(', ')}`);
    }
    this.adapters.set(key, adapter);
    this.activeAdapterName = key;
  }

  unregisterAdapter(name) {
    const key = String(name || '').trim().toLowerCase();
    if (key === 'local') return;
    this.adapters.delete(key);
    if (this.activeAdapterName === key) {
      this.activeAdapterName = 'local';
    }
  }

  _getAdapter() {
    return this.adapters.get(this.activeAdapterName) || this.localAdapter;
  }

  async listFiles() {
    return this._getAdapter().listFiles();
  }

  async upload(file, options = {}) {
    const result = await this._getAdapter().upload(file, options);
    if (this.events) this.events.emit('media.uploaded', result);
    return result;
  }

  async getById(id) {
    return this._getAdapter().getById(id);
  }

  async getByIds(ids) {
    const list = Array.isArray(ids) ? ids : [];
    const results = await Promise.all(list.map((id) => this.getById(id)));
    return results.filter(Boolean);
  }

  async delete(idOrFilename, storageGroup = '') {
    await this._getAdapter().delete(idOrFilename, storageGroup);
    if (this.events) this.events.emit('media.deleted', { id: idOrFilename, storageGroup });
  }
}

const MediaApiController = require('./media.api.controller');

function initMedia(context) {
  const manager = new MediaManager(context.events);
  context.media = manager;
  if (context.apiControllers) context.apiControllers.register('media.api.controller', MediaApiController);
  return manager;
}

module.exports = {
  CATEGORY_EXT,
  detectCategoryByExt,
  isAllowedMimeForExt,
  CoreLocalAdapter,
  MediaManager,
  initMedia
};
