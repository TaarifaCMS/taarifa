const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { getSystemModules } = require('../../configurator.service');

describe('Configurator Module Unit Tests', () => {
  it('discovers installed modules and system position blocks', () => {
    const list = getSystemModules({ home_feed_enabled: '1', comments_enabled: '0' });
    const homeFeed = list.find((m) => m.code === 'home_news_feed');
    const comments = list.find((m) => m.code === 'comments_module');

    assert.equal(homeFeed.enabled, true);
    assert.equal(comments.enabled, false);
    assert.ok(list.some((m) => m.canonicalId === 'module:configurator'));
  });
});
