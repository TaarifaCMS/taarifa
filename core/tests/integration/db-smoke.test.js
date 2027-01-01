const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const db = require('../../database/pool');
const { createApp } = require('../../server/app');
const categoryRepo = require('../../categories/category.repository');
const trRepo = require('../../i18n/translations.repository');
const settingsService = require('../../settings');

async function isDatabaseReady() {
  try {
    await db.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

describe('Database Integration Smoke Tests', () => {
  let dbReady = false;
  let app = null;

  before(async () => {
    dbReady = await isDatabaseReady();
    if (!dbReady) {
      if (process.env.CI === 'true') {
        throw new Error('PostgreSQL must be reachable when CI=true');
      }
      return;
    }
    const created = await createApp();
    app = created.app;
  });

  after(async () => {
    if (typeof db.end === 'function') {
      await db.end();
    }
  });

  it('reports db: ok from GET /health', async (t) => {
    if (!dbReady) return t.skip('PostgreSQL is not reachable locally');
    const res = await request(app).get('/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.db, 'ok');
  });

  it('keeps new manual category translations as draft until published and supports delete', async (t) => {
    if (!dbReady) return t.skip('PostgreSQL is not reachable locally');

    const langs = await trRepo.getAllLanguages();
    if (langs.length < 2) return t.skip('At least 2 languages required');

    const origLang = langs[0];
    const targetLang = langs[1];
    const suffix = Date.now();
    let createdCat = null;

    try {
      createdCat = await categoryRepo.create({
        title: `Smoke Cat ${suffix}`,
        alias: `smoke-cat-${suffix}`,
        language: origLang.sef,
        published: 1
      });
      assert.ok(createdCat.id);

      await categoryRepo.update(createdCat.id, {
        title: `Smoke Cat TR ${suffix}`,
        alias: `smoke-cat-tr-${suffix}`,
        language: targetLang.sef,
        published: 1
      });

      const draftTr = await trRepo.getTranslation('category', createdCat.id, targetLang.sef);
      assert.equal(draftTr.status, 'draft');

      const publishedTr = await trRepo.publishTranslation('category', createdCat.id, targetLang.sef);
      assert.equal(publishedTr.status, 'published');

      const deletedTr = await trRepo.deleteTranslation('category', createdCat.id, targetLang.sef);
      assert.ok(deletedTr);

      const afterDelete = await trRepo.getTranslation('category', createdCat.id, targetLang.sef);
      assert.equal(afterDelete, null);
    } finally {
      if (createdCat?.id) {
        await categoryRepo.remove(createdCat.id);
      }
    }
  });

  it('allows phone-only reader registration and login through OpenAPI validation', async (t) => {
    if (!dbReady) return t.skip('PostgreSQL is not reachable locally');

    const cfg = await settingsService.getSettings();
    if (String(cfg.registration_enabled ?? '1') === '0') {
      return t.skip('Reader registration is disabled in DB settings');
    }

    const prevActivationMode = cfg.user_activation_mode || 'none';
    const phone = `+38160${String(Date.now()).slice(-7)}`;
    const password = 'SmokePassword123!';
    let userId = null;

    try {
      if (prevActivationMode !== 'none') {
        await settingsService.updateSettings({ user_activation_mode: 'none' });
      }
      const regRes = await request(app)
        .post('/api/v1/auth/register')
        .send({ name: 'Smoke Reader', email: '', phone, password });
      assert.equal(regRes.status, 201, JSON.stringify(regRes.body));
      userId = regRes.body.id;
      assert.equal(regRes.body.phone, phone);

      const loginRes = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: '', phone, password });
      assert.equal(loginRes.status, 200, JSON.stringify(loginRes.body));
      assert.equal(loginRes.body.id, userId);
    } finally {
      if (prevActivationMode !== 'none') {
        await settingsService.updateSettings({ user_activation_mode: prevActivationMode });
      }
      if (userId) {
        await db.query(`DELETE FROM ${db.t('users')} WHERE id = $1`, [userId]);
      }
    }
  });
});
