const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { createTrashManager } = require('../../../../core/trash');

describe('Trash Manager & Module Contract Tests', () => {
  it('aggregates trashed items from multiple providers and isolates errors', async () => {
    const trash = createTrashManager();
    const restored = [];
    const purged = [];

    trash.registerProvider('article', {
      labelKey: 'admin.trash_type_article',
      async listTrashed() {
        return [
          { id: 10, title: 'Old News', subtitle: 'Politics', trashedAt: '2026-06-01T10:00:00Z' }
        ];
      },
      async restore(id) { restored.push(id); return { id }; },
      async purge(id) { purged.push(id); return { deleted: true }; }
    });

    trash.registerProvider('broken', {
      labelKey: 'admin.broken',
      async listTrashed() { throw new Error('DB timeout'); },
      async restore() {},
      async purge() {}
    });

    const items = await trash.listAllTrashed();
    assert.equal(items.length, 1);
    assert.equal(items[0].entityType, 'article');
    assert.equal(items[0].title, 'Old News');

    await trash.restoreItem('article', 10);
    assert.deepEqual(restored, [10]);

    const emptied = await trash.emptyTrash('article');
    assert.equal(emptied.purged, 1);
    assert.deepEqual(purged, [10]);
  });
});
