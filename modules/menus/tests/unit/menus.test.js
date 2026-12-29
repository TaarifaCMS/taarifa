const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { buildMenuTree, flattenMenuTree } = require('../../menus.service');

describe('Menus Module Unit Tests', () => {
  it('builds nested menu tree and flattens with correct depth', () => {
    const items = [
      { id: 1, parent_id: 0, title: 'Home' },
      { id: 2, parent_id: 0, title: 'News' },
      { id: 3, parent_id: 2, title: 'World' },
      { id: 4, parent_id: 3, title: 'Europe' }
    ];

    const tree = buildMenuTree(items);
    assert.equal(tree.length, 2);
    assert.equal(tree[1].children[0].children[0].title, 'Europe');

    const flat = flattenMenuTree(tree);
    assert.deepEqual(flat.map((i) => ({ id: i.id, depth: i.depth })), [
      { id: 1, depth: 0 },
      { id: 2, depth: 0 },
      { id: 3, depth: 1 },
      { id: 4, depth: 2 }
    ]);
  });
});
