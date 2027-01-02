const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const request = require('supertest');

const db = require('../../database/pool');
const { createApp } = require('../../server/app');

describe('Beta Release Blockers HTTP Regression Suite', () => {
  let app = null;
  let dbReady = false;

  before(async () => {
    try {
      await db.query('SELECT 1');
      dbReady = true;
      const built = await createApp();
      app = built.app;
    } catch {
      dbReady = false;
    }
  });

  after(async () => {
    await db.end().catch(() => {});
  });

  it('blocks anonymous POST /auth/profile/avatar with 401 BEFORE saving any file on disk', async () => {
    if (!dbReady) return;
    const imgDir = path.join(process.cwd(), 'public', 'media', 'images');
    fs.mkdirSync(imgDir, { recursive: true });
    const beforeFiles = new Set(fs.readdirSync(imgDir));

    const res = await request(app)
      .post('/auth/profile/avatar')
      .attach('avatar', Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'unauth-test.jpg');

    assert.equal(res.status, 401);
    const afterFiles = fs.readdirSync(imgDir);
    assert.deepEqual(afterFiles.filter((f) => !beforeFiles.has(f)), []);
  });

  it('enforces author pre-moderation and ownership over HTTP', async (t) => {
    if (!dbReady) return t.skip('PostgreSQL not reachable');

    const ts = Date.now();
    const adminPass = 'AdminPass123!';
    const authorPass = 'AuthorPass123!';
    const adminHash = await bcrypt.hash(adminPass, 10);
    const authorHash = await bcrypt.hash(authorPass, 10);

    const adminRes = await db.query(
      `INSERT INTO ${db.t('users')} (name, username, email, password, role, block, is_activated, "registerDate")
       VALUES ('Test Admin', $1, $2, $3, 'admin', 0, TRUE, NOW()) RETURNING id`,
      [`test_admin_${ts}`, `admin_${ts}@example.com`, adminHash]
    );
    const authorRes = await db.query(
      `INSERT INTO ${db.t('users')} (name, username, email, password, role, block, is_activated, "registerDate")
       VALUES ('Test Author', $1, $2, $3, 'author', 0, TRUE, NOW()) RETURNING id`,
      [`test_author_${ts}`, `author_${ts}@example.com`, authorHash]
    );
    const adminId = adminRes.rows[0].id;
    const authorId = authorRes.rows[0].id;
    const createdArticleIds = [];

    try {
      const adminAgent = request.agent(app);
      const authorAgent = request.agent(app);

      await adminAgent.post('/admin/login').send({ username: `test_admin_${ts}`, password: adminPass }).expect(302);
      await authorAgent.post('/admin/login').send({ username: `test_author_${ts}`, password: authorPass }).expect(302);

      const artByAdmin = await adminAgent
        .post('/api/v1/articles')
        .send({ title: `Admin Article ${ts}`, introtext: 'Body', catid: 1, state: 1 })
        .expect(201);
      createdArticleIds.push(artByAdmin.body.id);

      const pubAttempt = await authorAgent
        .post('/api/v1/articles')
        .send({ title: `Author Pub ${ts}`, introtext: 'Body', catid: 1, state: 1 });
      assert.equal(pubAttempt.status, 403);

      const draftRes = await authorAgent
        .post('/api/v1/articles')
        .send({ title: `Author Draft ${ts}`, introtext: 'Body', catid: 1, state: 0 })
        .expect(201);
      createdArticleIds.push(draftRes.body.id);

      const dbDraft = await db.query(`SELECT created_by FROM ${db.t('articles')} WHERE id = $1`, [draftRes.body.id]);
      assert.equal(Number(dbDraft.rows[0].created_by), Number(authorId));

      const stateAttempt = await authorAgent
        .patch(`/api/v1/articles/${draftRes.body.id}/state`)
        .send({ state: 1 });
      assert.equal(stateAttempt.status, 403);

      const editForeign = await authorAgent
        .put(`/api/v1/articles/${artByAdmin.body.id}`)
        .send({ title: 'Hacked', introtext: 'Body', catid: 1, state: 0 });
      assert.equal(editForeign.status, 403);

      const delForeign = await authorAgent.delete(`/api/v1/articles/${artByAdmin.body.id}`);
      assert.equal(delForeign.status, 403);
    } finally {
      for (const aid of createdArticleIds) {
        await db.query(`DELETE FROM ${db.t('article_translations')} WHERE article_id = $1`, [aid]);
        await db.query(`DELETE FROM ${db.t('articles')} WHERE id = $1`, [aid]);
      }
      await db.query(`DELETE FROM ${db.t('users')} WHERE id IN ($1, $2)`, [adminId, authorId]);
    }
  });

  async function withInstantActivation(fn) {
    const settingsSvc = require('../../settings');
    const prev = await settingsSvc.getSettings();
    await settingsSvc.updateSettings({ user_activation_mode: 'none', smtp_enabled: '0' });
    try {
      return await fn();
    } finally {
      await settingsSvc.updateSettings({
        user_activation_mode: prev.user_activation_mode || 'none',
        smtp_enabled: prev.smtp_enabled || '0'
      });
    }
  }

  it('requires valid current_password on PATCH /api/v1/auth/profile and invalidates sessions after password change', async (t) => {
    if (!dbReady) return t.skip('PostgreSQL not reachable');
    return withInstantActivation(async () => {

    const ts = Date.now();
    const email = `reader_${ts}@example.com`;
    const oldPass = 'ReaderPass123!';
    const newPass = 'NewReaderPass456!';

    const agent = request.agent(app);
    const reg = await agent
      .post('/api/v1/auth/register')
      .send({ name: 'Reader Test', email, phone: '', password: oldPass })
      .expect(201);
    const userId = reg.body.id;

    try {
      const badChange = await agent
        .patch('/api/v1/auth/profile')
        .send({ current_password: 'WrongPassword999!', new_password: newPass });
      assert.equal(badChange.status, 400);
      assert.equal(badChange.body.code, 'current_password_required');

      const goodChange = await agent
        .patch('/api/v1/auth/profile')
        .send({ current_password: oldPass, new_password: newPass })
        .expect(200);
      assert.equal(goodChange.body.id, userId);

      const sessRows = await db.query(
        `SELECT sid FROM ${db.t('session')} WHERE sess->'user'->>'id' = $1`,
        [String(userId)]
      );
      assert.equal(sessRows.rows.length, 0);
    } finally {
      await db.query(`DELETE FROM ${db.t('users')} WHERE id = $1`, [userId]);
    }
    });
  });

  it('invalidates ALL user sessions (including second device session) on password change and user ban', async (t) => {
    if (!dbReady) return t.skip('PostgreSQL not reachable');
    return withInstantActivation(async () => {

    const ts = Date.now();
    const email = `multisess_${ts}@example.com`;
    const pass1 = 'MultiPass123!';
    const pass2 = 'MultiPass456!';

    const deviceA = request.agent(app);
    const deviceB = request.agent(app);

    const reg = await deviceA
      .post('/api/v1/auth/register')
      .send({ name: 'Multi Session User', email, phone: '', password: pass1 })
      .expect(201);
    const userId = reg.body.id;

    try {
      // Sign in from a second device (deviceB)
      await deviceB.post('/api/v1/auth/login').send({ email, phone: '', password: pass1 }).expect(200);

      // Check that the user has 2 active sessions before the password change
      const beforeSess = await db.query(
        `SELECT sid FROM ${db.t('session')} WHERE sess->'user'->>'id' = $1`,
        [String(userId)]
      );
      assert.equal(beforeSess.rows.length, 2);

      // Change the password on device A -> both sessions (A and B) must be removed
      await deviceA
        .patch('/api/v1/auth/profile')
        .send({ current_password: pass1, new_password: pass2 })
        .expect(200);

      const afterPassSess = await db.query(
        `SELECT sid FROM ${db.t('session')} WHERE sess->'user'->>'id' = $1`,
        [String(userId)]
      );
      assert.equal(afterPassSess.rows.length, 0);

      // Sign in again with the new password and check that a ban ends the session
      await deviceB.post('/api/v1/auth/login').send({ email, phone: '', password: pass2 }).expect(200);
      const userRepo = require('../../auth/user.repository');
      await userRepo.updateUserModeration(userId, { block: 1, ban_reason: 'Test ban' });

      const afterBanSess = await db.query(
        `SELECT sid FROM ${db.t('session')} WHERE sess->'user'->>'id' = $1`,
        [String(userId)]
      );
      assert.equal(afterBanSess.rows.length, 0);
    } finally {
      await db.query(`DELETE FROM ${db.t('users')} WHERE id = $1`, [userId]);
    }
    });
  });

  it('prevents author from publishing/deleting foreign translations and editing published articles under premoderation', async (t) => {
    if (!dbReady) return t.skip('PostgreSQL not reachable');

    const ts = Date.now();
    const adminPass = 'AdminTr123!';
    const authorPass = 'AuthorTr123!';
    const adminHash = await bcrypt.hash(adminPass, 10);
    const authorHash = await bcrypt.hash(authorPass, 10);

    const adminRes = await db.query(
      `INSERT INTO ${db.t('users')} (name, username, email, password, role, block, is_activated, "registerDate")
       VALUES ('Tr Admin', $1, $2, $3, 'admin', 0, TRUE, NOW()) RETURNING id`,
      [`tr_admin_${ts}`, `tr_admin_${ts}@example.com`, adminHash]
    );
    const authorRes = await db.query(
      `INSERT INTO ${db.t('users')} (name, username, email, password, role, block, is_activated, "registerDate")
       VALUES ('Tr Author', $1, $2, $3, 'author', 0, TRUE, NOW()) RETURNING id`,
      [`tr_author_${ts}`, `tr_author_${ts}@example.com`, authorHash]
    );
    const adminId = adminRes.rows[0].id;
    const authorId = authorRes.rows[0].id;
    const createdIds = [];

    try {
      const adminAgent = request.agent(app);
      const authorAgent = request.agent(app);
      await adminAgent.post('/admin/login').send({ username: `tr_admin_${ts}`, password: adminPass }).expect(302);
      await authorAgent.post('/admin/login').send({ username: `tr_author_${ts}`, password: authorPass }).expect(302);

      // Admin creates a published article (state: 1) with a draft translation
      const art = await adminAgent
        .post('/api/v1/articles')
        .send({ title: `Admin Published ${ts}`, introtext: 'Body', catid: 1, state: 1, language: 'en' })
        .expect(201);
      createdIds.push(art.body.id);

      await adminAgent
        .put(`/api/v1/articles/${art.body.id}`)
        .send({ title: `Admin RU Draft ${ts}`, introtext: 'Текст', catid: 1, state: 1, language: 'ru', translation_status: 'draft' })
        .expect(200);

      // Author can NOT publish a translation of someone else's article via ai-translator
      const pubForeignTr = await authorAgent.patch(`/api/v1/ai-translator/articles/${art.body.id}/translations/ru/publish`);
      assert.equal(pubForeignTr.status, 403);

      // Author can NOT delete a translation of someone else's article
      const delForeignTr = await authorAgent.delete(`/api/v1/articles/${art.body.id}/translations/ru`);
      assert.equal(delForeignTr.status, 403);

      // Author creates a draft (state: 0), admin publishes it (state: 1) -> with pre-moderation the author can no longer edit it
      const ownDraft = await authorAgent
        .post('/api/v1/articles')
        .send({ title: `Author Own ${ts}`, introtext: 'Draft', catid: 1, state: 0 })
        .expect(201);
      createdIds.push(ownDraft.body.id);

      await adminAgent.patch(`/api/v1/articles/${ownDraft.body.id}/state`).send({ state: 1 }).expect(200);

      const editPublished = await authorAgent
        .put(`/api/v1/articles/${ownDraft.body.id}`)
        .send({ title: `Author Edited ${ts}`, introtext: 'Changed', catid: 1 });
      assert.equal(editPublished.status, 403);
      assert.equal(editPublished.body.code, 'author_cannot_edit_published');
    } finally {
      for (const aid of createdIds) {
        await db.query(`DELETE FROM ${db.t('article_translations')} WHERE article_id = $1`, [aid]);
        await db.query(`DELETE FROM ${db.t('articles')} WHERE id = $1`, [aid]);
      }
      await db.query(`DELETE FROM ${db.t('users')} WHERE id IN ($1, $2)`, [adminId, authorId]);
    }
  });

  it('immediately revokes admin access when an administrator is demoted to reader', async (t) => {
    if (!dbReady) return t.skip('PostgreSQL not reachable');

    const ts = Date.now();
    const pass = 'DemotePass123!';
    const hash = await bcrypt.hash(pass, 10);

    const resIns = await db.query(
      `INSERT INTO ${db.t('users')} (name, username, email, password, role, block, is_activated, "registerDate")
       VALUES ('Demote Admin', $1, $2, $3, 'admin', 0, TRUE, NOW()) RETURNING id`,
      [`demote_admin_${ts}`, `demote_${ts}@example.com`, hash]
    );
    const adminId = resIns.rows[0].id;

    try {
      const agent = request.agent(app);
      await agent.post('/admin/login').send({ username: `demote_admin_${ts}`, password: pass }).expect(302);
      await agent.get('/api/v1/settings').expect(200);

      // Demote the administrator to reader
      const userRepo = require('../../auth/user.repository');
      await userRepo.updateUserModeration(adminId, { role: 'reader' });

      // The open session no longer has access to /api/v1/settings
      const afterDemote = await agent.get('/api/v1/settings');
      assert.equal([401, 403].includes(afterDemote.status), true);
    } finally {
      await db.query(`DELETE FROM ${db.t('users')} WHERE id = $1`, [adminId]);
    }
  });

  it('prevents author from running AI-SEO on foreign articles', async (t) => {
    if (!dbReady) return t.skip('PostgreSQL not reachable');

    const ts = Date.now();
    const adminPass = 'SeoAdmin123!';
    const authorPass = 'SeoAuthor123!';
    const adminHash = await bcrypt.hash(adminPass, 10);
    const authorHash = await bcrypt.hash(authorPass, 10);

    const adminRes = await db.query(
      `INSERT INTO ${db.t('users')} (name, username, email, password, role, block, is_activated, "registerDate")
       VALUES ('SEO Admin', $1, $2, $3, 'admin', 0, TRUE, NOW()) RETURNING id`,
      [`seo_admin_${ts}`, `seo_admin_${ts}@example.com`, adminHash]
    );
    const authorRes = await db.query(
      `INSERT INTO ${db.t('users')} (name, username, email, password, role, block, is_activated, "registerDate")
       VALUES ('SEO Author', $1, $2, $3, 'author', 0, TRUE, NOW()) RETURNING id`,
      [`seo_author_${ts}`, `seo_author_${ts}@example.com`, authorHash]
    );
    const adminId = adminRes.rows[0].id;
    const authorId = authorRes.rows[0].id;
    let artId = null;

    try {
      const adminAgent = request.agent(app);
      const authorAgent = request.agent(app);
      await adminAgent.post('/admin/login').send({ username: `seo_admin_${ts}`, password: adminPass }).expect(302);
      await authorAgent.post('/admin/login').send({ username: `seo_author_${ts}`, password: authorPass }).expect(302);

      const art = await adminAgent
        .post('/api/v1/articles')
        .send({ title: `Admin SEO Art ${ts}`, introtext: 'Body', catid: 1, state: 1 })
        .expect(201);
      artId = art.body.id;

      const seoAttempt = await authorAgent
        .post(`/api/v1/ai/seo/article/${artId}`)
        .send({ lang: 'en' });
      assert.equal(seoAttempt.status, 403);
    } finally {
      if (artId) {
        await db.query(`DELETE FROM ${db.t('article_translations')} WHERE article_id = $1`, [artId]);
        await db.query(`DELETE FROM ${db.t('articles')} WHERE id = $1`, [artId]);
      }
      await db.query(`DELETE FROM ${db.t('users')} WHERE id IN ($1, $2)`, [adminId, authorId]);
    }
  });
});
