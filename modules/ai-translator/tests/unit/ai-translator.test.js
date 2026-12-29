const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeTargets } = require('../../ai-translator.service');

describe('AI Translator Module Unit Tests', () => {
  it('deduplicates and trims target languages and rejects empty arrays', () => {
    const res = normalizeTargets([' en ', 'sr', 'en']);
    assert.deepEqual(res, ['en', 'sr']);

    assert.throws(() => normalizeTargets([]), /ai_no_target_languages/);
  });
});
