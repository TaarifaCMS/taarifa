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
});
