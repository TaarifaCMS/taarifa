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

  it('requires valid current_password on PATCH /api/v1/auth/profile and invalidates sessions after password change', async (t) => {
    if (!dbReady) return t.skip('PostgreSQL not reachable');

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
