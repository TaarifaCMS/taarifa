const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const request = require('supertest');

const { sanitizeSvgContent } = require('../../media/svgSanitizer');
const { isArticlePubliclyVisible } = require('../../../modules/articles/articles.service');
const localProvider = require('../../auth/providers/local.provider');
const { createApp } = require('../../server/app');

describe('Beta P0 Security Regression Suite', () => {
  it('P0-1: hides draft, trashed and future-scheduled articles from public visibility', () => {
    const now = new Date('2027-01-01T12:00:00Z');
    assert.equal(isArticlePubliclyVisible({ state: 0 }, now), false);
    assert.equal(isArticlePubliclyVisible({ state: -2 }, now), false);
    assert.equal(isArticlePubliclyVisible({ state: 1, publish_up: '2027-01-02T00:00:00Z' }, now), false);
    assert.equal(isArticlePubliclyVisible({ state: 1, publish_down: '2026-12-31T00:00:00Z' }, now), false);
    assert.equal(isArticlePubliclyVisible({ state: 1, publish_up: '2026-12-31T00:00:00Z' }, now), true);
  });

  it('P0-2: generates 64-char cryptographic verification/reset tokens instead of 6-digit codes', () => {
    const t1 = localProvider.generateVerificationToken(true);
    const t2 = localProvider.generateVerificationToken(false);
    assert.equal(t1.length, 64);
    assert.equal(t2.length, 64);
    assert.notEqual(t1, t2);
  });

  it('P0-3: blocks password reset link generation in production when SITE_URL is missing', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await assert.rejects(
        () => localProvider.dispatchVerification({
          user: { name: 'User', email: 'user@example.com' },
          token: 'a'.repeat(64),
          siteUrl: '',
          siteName: 'Taarifa',
          mailer: { isConfigured: async () => true, send: async () => {} }
        }),
        (err) => err && err.code === 'site_url_required_in_production'
      );
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

  it('P0-4: strips script tags, event handlers and javascript URIs from uploaded SVG and sets sandbox CSP headers', async () => {
    const dirtySvg = '<svg xmlns="http://w3.org" onload="alert(1)"><script>alert(2)</script><a href="javascript:alert(3)"><rect width="10" height="10"/></a></svg>';
    const cleanSvg = sanitizeSvgContent(dirtySvg);
    assert.equal(cleanSvg.includes('<script'), false);
    assert.equal(cleanSvg.includes('onload='), false);
    assert.equal(cleanSvg.includes('javascript:'), false);

    const vecDir = path.join(process.cwd(), 'public', 'media', 'vectors');
    fs.mkdirSync(vecDir, { recursive: true });
    const tmpSvg = path.join(vecDir, '_test_p0_xss.svg');
    fs.writeFileSync(tmpSvg, cleanSvg, 'utf8');
    try {
      const { app } = await createApp({ skipDbMiddleware: true, memorySession: true, modulesDir: path.join(__dirname, '__nonexistent__') });
      const res = await request(app).get('/media/vectors/_test_p0_xss.svg');
      assert.equal(res.status, 200);
      assert.match(String(res.headers['content-security-policy'] || ''), /sandbox/);
      assert.equal(res.headers['content-disposition'], 'attachment');
    } finally {
      fs.unlinkSync(tmpSvg);
    }
  });

  it('P0-5: enforces minimum 8-character password on registration and password reset', async () => {
    await assert.rejects(
      () => localProvider.registerLocal({ name: 'Short', email: 'short@example.com', password: '123' }),
      (err) => err && err.code === 'password_too_short'
    );
    await assert.rejects(
      () => localProvider.resetPasswordWithToken({ token: 'abc', password: '1234567' }),
      (err) => err && err.code === 'password_too_short'
    );
  });

  it('P0-6: binds PostgreSQL port to 127.0.0.1 and requires PG_PASSWORD in docker-compose.yml', () => {
    const compose = fs.readFileSync(path.join(process.cwd(), 'docker-compose.yml'), 'utf8');
    assert.match(compose, /127\.0\.0\.1:\$\{PG_PORT:-5432\}:5432/);
    assert.match(compose, /PG_PASSWORD:\s*\$\{PG_PASSWORD:\?/);
  });
});
