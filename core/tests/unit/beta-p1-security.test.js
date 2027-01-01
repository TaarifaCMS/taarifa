const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const request = require('supertest');

const { assertArticleWriteAccess } = require('../../../modules/articles/articles.service');
const localProvider = require('../../auth/providers/local.provider');
const { createApp } = require('../../server/app');

describe('Beta P1 Security & RBAC Regression Suite', () => {
  it('P1-1: prevents role "author" from publishing or modifying other users articles', () => {
    const author = { id: 10, role: 'author' };
    const moderator = { id: 20, role: 'moderator' };

    assert.doesNotThrow(() => assertArticleWriteAccess(author, { id: 1, created_by: 10 }, 0));

    assert.throws(
      () => assertArticleWriteAccess(author, { id: 1, created_by: 10 }, 1),
      (err) => err && err.code === 'author_cannot_publish'
    );

    assert.throws(
      () => assertArticleWriteAccess(author, { id: 2, created_by: 99 }, 0),
      (err) => err && err.code === 'author_own_articles_only'
    );

    assert.doesNotThrow(() => assertArticleWriteAccess(moderator, { id: 2, created_by: 99 }, 1));
  });

  it('P1-2: escapes HTML tags in user.name and siteName when dispatching verification emails', async () => {
    let sentHtml = '';
    await localProvider.dispatchVerification({
      user: { name: '<script>alert(1)</script>Hacker', email: 'reader@example.com' },
      token: 'b'.repeat(64),
      siteUrl: 'https://example.com',
      siteName: '<b>Taarifa</b>',
      mailer: {
        isConfigured: async () => true,
        send: async (msg) => { sentHtml = msg.html; }
      }
    });
    assert.equal(sentHtml.includes('<script>'), false);
    assert.equal(sentHtml.includes('&lt;script&gt;'), true);
    assert.equal(sentHtml.includes('&lt;b&gt;Taarifa&lt;/b&gt;'), true);
  });

  it('P1-3: rate-limits excessive POST /api/v1/comments requests with HTTP 429', async () => {
    const { app } = await createApp({ skipDbMiddleware: true, memorySession: true, modulesDir: path.join(__dirname, '__nonexistent__') });
    let lastStatus = 0;
    for (let i = 0; i < 12; i += 1) {
      const res = await request(app).post('/api/v1/comments').send({ article_id: 1, content: 'test' });
      lastStatus = res.status;
    }
    assert.equal(lastStatus, 429);
  });
});
