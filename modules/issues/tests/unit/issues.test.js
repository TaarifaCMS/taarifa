const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { getIssuePeriodRange } = require('../../issues.service');

describe('Issues Module Unit Tests', () => {
  it('computes Monday-Sunday UTC range for weekly issues', () => {
    const range = getIssuePeriodRange({
      published_date: '2026-12-30',
      period_type: 'weekly'
    });

    assert.equal(range.periodType, 'weekly');
    assert.equal(range.startIso, '2026-12-28T00:00:00.000Z');
    assert.equal(range.endIso, '2027-01-03T23:59:59.999Z');
  });
});
