const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeArticlePayload } = require('../../articles.service');

describe('Articles Module Unit Tests', () => {
  it('strips dangerous script tags while preserving allowed editorial markup', () => {
    const clean = sanitizeArticlePayload({
      introtext: '<p>Hello</p><script>alert("xss")</script>',
      fulltext: '<figure><img src="/images/uploads/test.jpg" alt="Photo"></figure><a href="javascript:evil()">bad</a>'
    });

    assert.equal(clean.introtext, '<p>Hello</p>');
    assert.ok(clean.fulltext.includes('<img src="/images/uploads/test.jpg" alt="Photo" />'));
    assert.ok(!clean.fulltext.includes('javascript:'));
  });
});
