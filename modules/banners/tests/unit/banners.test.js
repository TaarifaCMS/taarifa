const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeBannerPosition } = require('../../banners.service');

describe('Banners Module Unit Tests', () => {
  it('validates and normalizes banner slot positions', () => {
    assert.equal(normalizeBannerPosition(' Header_Top '), 'header_top');
    assert.throws(() => normalizeBannerPosition('../evil'), /banner_invalid_position/);
  });
});
