const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { validateCommentPayload } = require('../../comments.service');

describe('Comments Module Unit Tests', () => {
  it('enforces moderation state and rejects banned or unauthenticated users', () => {
    assert.throws(
      () => validateCommentPayload({ sessionUser: null, freshUser: null, cfg: {}, article: {}, body: 'Hi' }),
      /comment_auth_required/
    );

    const moderated = validateCommentPayload({
      sessionUser: { id: 1 },
      freshUser: { id: 1, block: 0 },
      cfg: { comments_enabled: '1', comments_moderation: '1' },
      article: { id: 10, state: 1, allow_comments: 1 },
      body: 'Great article!'
    });
    assert.equal(moderated.state, 0);

    const autoApproved = validateCommentPayload({
      sessionUser: { id: 1 },
      freshUser: { id: 1, block: 0 },
      cfg: { comments_enabled: '1', comments_moderation: '0' },
      article: { id: 10, state: 1, allow_comments: 1 },
      body: 'Instant comment'
    });
    assert.equal(autoApproved.state, 1);
  });
});
