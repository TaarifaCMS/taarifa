const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { evaluatePollStateForViewer } = require('../../polls.service');

describe('Polls Module Unit Tests', () => {
  it('hides vote counts before voting when results_visibility is after_vote', () => {
    const poll = {
      id: 1,
      access_mode: 'all',
      allow_multiple: 0,
      allow_revote: 0,
      results_visibility: 'after_vote',
      effectively_closed: false,
      total_votes: 10,
      options: [
        { id: 101, label: 'Option A', votes_count: 7, ordering: 0 },
        { id: 102, label: 'Option B', votes_count: 3, ordering: 1 }
      ]
    };

    const guestView = evaluatePollStateForViewer(poll, { user: null, votedOptionIds: [] });
    assert.equal(guestView.viewer.can_vote, true);
    assert.equal(guestView.viewer.can_see_results, false);
    assert.equal(guestView.options[0].votes_count, undefined);

    const votedView = evaluatePollStateForViewer(poll, { user: null, votedOptionIds: [101] });
    assert.equal(votedView.viewer.can_vote, false);
    assert.equal(votedView.viewer.can_see_results, true);
    assert.equal(votedView.options[0].percent, 70);
  });
});
