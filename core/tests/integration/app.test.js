const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('../../server/app');

describe('Core Express Application (Zero Modules)', () => {
  it('starts cleanly with zero modules and renders fallback homepage', async () => {
    const { app } = await createApp({
      memorySession: true,
      skipDbMiddleware: true,
      modulesDir: '/non-existent-modules-dir'
    });

    const res = await request(app).get('/');
    assert.equal(res.status, 200);
    assert.match(res.text, /Taarifa CMS/);
  });

  it('redirects unauthenticated /admin requests to /admin/login', async () => {
    const { app } = await createApp({
      memorySession: true,
      skipDbMiddleware: true,
      modulesDir: '/non-existent-modules-dir'
    });

    const res = await request(app).get('/admin');
    assert.equal(res.status, 302);
    assert.equal(res.headers.location, '/admin/login');
  });

  it('serves /health and sets security headers without leaking X-Powered-By', async () => {
    const { app } = await createApp({
      memorySession: true,
      skipDbMiddleware: true,
      modulesDir: '/non-existent-modules-dir'
    });

    const res = await request(app).get('/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.db, 'skipped');
    assert.equal(typeof res.body.uptime, 'number');
    assert.equal(res.headers['x-powered-by'], undefined);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-frame-options'], 'SAMEORIGIN');
    assert.equal(res.headers['referrer-policy'], 'strict-origin-when-cross-origin');
    assert.equal(res.headers['permissions-policy'], 'camera=(), microphone=(), geolocation=()');
  });

  it('hides raw 500 error messages in production mode', () => {
    const errorMiddleware = require('../../server/error.middleware');
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    let capturedStatus = 0;
    let capturedJson = null;

    try {
      const req = { path: '/api/v1/test', originalUrl: '/api/v1/test', requestId: 'req-1' };
      const res = {
        locals: { currentLang: 'en' },
        status(code) { capturedStatus = code; return this; },
        json(payload) { capturedJson = payload; return this; }
      };
      errorMiddleware(new Error('SQL relation "tf_secret" does not exist'), req, res, () => {});
      assert.equal(capturedStatus, 500);
      assert.doesNotMatch(capturedJson.message, /tf_secret|SQL/i);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});
