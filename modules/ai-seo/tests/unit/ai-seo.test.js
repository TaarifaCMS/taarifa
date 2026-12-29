const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { stripHtmlToPlain } = require('../../ai-seo.service');

describe('AI SEO Module Unit Tests', () => {
  it('strips HTML tags, scripts and styles into clean plain text', () => {
    const clean = stripHtmlToPlain('<style>body{color:red}</style><h1>Title &amp; News</h1><script>alert(1)</script><p>Body&nbsp;text</p>');
    assert.equal(clean, 'Title & News Body text');
  });
});
