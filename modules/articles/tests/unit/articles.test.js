const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeArticlePayload, isArticlePubliclyVisible } = require('../../articles.service');

describe('Articles Module Unit Tests', () => {
  it('strips dangerous script tags while preserving allowed editorial markup', () => {
    const clean = sanitizeArticlePayload({
      introtext: '<p>Hello <strong>world</strong><script>alert(1)</script></p>',
      fulltext: '<figure class="ta-media"><img src="/uploads/a.jpg" alt="ok"></figure>'
    });

    assert.equal(clean.introtext, '<p>Hello <strong>world</strong></p>');
    assert.ok(clean.fulltext.includes('<img src="/uploads/a.jpg" alt="ok" />'));
  });

  it('enforces publish_up, publish_down and trash state for public visibility', () => {
    const now = new Date('2026-06-15T12:00:00Z');
    assert.equal(isArticlePubliclyVisible({ state: 1, publish_up: null, publish_down: null }, now), true);
    assert.equal(isArticlePubliclyVisible({ state: 1, publish_up: '2026-06-15T13:00:00Z', publish_down: null }, now), false);
    assert.equal(isArticlePubliclyVisible({ state: 1, publish_up: '2026-06-15T10:00:00Z', publish_down: '2026-06-15T11:00:00Z' }, now), false);
    assert.equal(isArticlePubliclyVisible({ state: 1, publish_up: '2026-06-15T10:00:00Z', publish_down: '2026-06-15T14:00:00Z' }, now), true);
    assert.equal(isArticlePubliclyVisible({ state: -2, publish_up: null, publish_down: null }, now), false);
    assert.equal(isArticlePubliclyVisible({ state: 0, publish_up: null, publish_down: null }, now), false);
  });
});
