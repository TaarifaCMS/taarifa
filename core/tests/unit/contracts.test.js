const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { createCoreContext } = require('../../events');
const { initCategories } = require('../../categories');
const { initMedia } = require('../../media');

describe('Core Contracts & Joomla-style Providers', () => {
  it('CategoryManager validates provider contract and falls back safely on error', async () => {
    const ctx = createCoreContext({ db: {}, env: { db: { prefix: 'tf_' } }, brand: {} });
    const categories = initCategories(ctx);

    assert.throws(() => {
      categories.registerProvider('ecommerce', { getTree: () => {} });
    }, /missing methods/);

    categories.registerProvider('ecommerce', {
      getTree: async () => { throw new Error('Custom provider crashed'); },
      getById: async () => null,
      getBySlug: async () => null,
      getByIds: async () => [],
      getBreadcrumb: async () => [],
      getTranslations: async () => []
    });

    categories.coreProvider.getTree = async () => [{ id: 1, title: 'Fallback Category' }];
    const tree = await categories.getTree('ecommerce');
    assert.equal(tree.length, 1);
    assert.equal(tree[0].title, 'Fallback Category');

    categories.unregisterProvider('ecommerce');
  });

  it('MediaManager validates adapter contract and restores local adapter on unregister', () => {
    const ctx = createCoreContext({ db: {}, env: { db: { prefix: 'tf_' } }, brand: {} });
    const media = initMedia(ctx);

    assert.throws(() => {
      media.registerAdapter('s3', { listFiles: () => {} });
    }, /missing methods/);

    media.registerAdapter('s3', {
      listFiles: async () => [{ id: 's3:1.jpg' }],
      upload: async () => ({ id: 's3:1.jpg' }),
      getById: async () => ({ id: 's3:1.jpg' }),
      delete: async () => {}
    });
    assert.equal(media.activeAdapterName, 's3');

    media.unregisterAdapter('s3');
    assert.equal(media.activeAdapterName, 'local');
  });
});
