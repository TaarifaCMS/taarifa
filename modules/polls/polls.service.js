const crypto = require('crypto');
const pollsRepo = require('./polls.repository');
const { BadRequestError, NotFoundError, ForbiddenError } = require('../../core/server/AppError');

function extractVoterCookie(req) {
  if (req.cookies && req.cookies.ta_voter) return String(req.cookies.ta_voter);
  const raw = String(req.headers?.cookie || '');
  const match = raw.match(/(?:^|;\s*)ta_voter=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

function buildVoterHash(req) {
  const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
  const ua = req.headers['user-agent'] || '';
  const cookieToken = extractVoterCookie(req);
  return crypto.createHash('sha256').update(`${ip}|${ua}|${cookieToken}`).digest('hex');
}

function evaluatePollStateForViewer(poll, { user = null, votedOptionIds = [] }) {
  const hasVoted = Array.isArray(votedOptionIds) && votedOptionIds.length > 0;
  const isAuth = Boolean(user && user.id);
  const isStaff = Boolean(user && ['admin', 'moderator', 'author'].includes(user.role));

  const canVote =
    !poll.effectively_closed &&
    (poll.access_mode === 'all' || isAuth) &&
    (!hasVoted || Number(poll.allow_revote) === 1);

  let canSeeResults = false;
  if (isStaff) {
    canSeeResults = true;
  } else if (poll.results_visibility === 'always') {
    canSeeResults = true;
  } else if (poll.results_visibility === 'after_vote') {
    canSeeResults = hasVoted || poll.effectively_closed;
  } else if (poll.results_visibility === 'after_close') {
    canSeeResults = poll.effectively_closed;
  }

  const totalVotes = poll.total_votes || 0;
  const options = (poll.options || []).map((o) => {
    const count = Number(o.votes_count) || 0;
    const percent = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
    return {
      id: o.id,
      label: o.label,
      ordering: o.ordering,
      selected: votedOptionIds.includes(Number(o.id)),
      ...(canSeeResults ? { votes_count: count, percent } : {})
    };
  });

  return {
    ...poll,
    options,
    viewer: {
      is_authenticated: isAuth,
      has_voted: hasVoted,
      voted_option_ids: votedOptionIds,
      can_vote: canVote,
      can_see_results: canSeeResults,
      requires_auth: poll.access_mode === 'auth_only' && !isAuth
    }
  };
}

async function getPollForPublic(id, lang, { user = null, voterHash = '', includeUnpublished = false } = {}) {
  const poll = await pollsRepo.findById(id, lang, { includeUnpublished });
  if (!poll) throw new NotFoundError({ code: 'not_found' });

  const votedOptionIds = await pollsRepo.getUserVoteOptionIds(poll.id, {
    userId: user?.id || null,
    voterHash
  });

  return evaluatePollStateForViewer(poll, { user, votedOptionIds });
}

async function getPollsForPosition(position, lang, { user = null, voterHash = '' } = {}) {
  const polls = await pollsRepo.findByPosition(position, lang);
  const result = [];
  for (const p of polls) {
    const votedOptionIds = await pollsRepo.getUserVoteOptionIds(p.id, {
      userId: user?.id || null,
      voterHash
    });
    result.push(evaluatePollStateForViewer(p, { user, votedOptionIds }));
  }
  return result;
}

async function submitVote(id, optionIds, { lang = 'ru', user = null, voterHash = '' } = {}) {
  const poll = await pollsRepo.findById(id, lang, { includeUnpublished: false });
  if (!poll) throw new NotFoundError({ code: 'not_found' });

  if (poll.effectively_closed) {
    throw new BadRequestError({ code: 'poll_closed' });
  }
  if (poll.access_mode === 'auth_only' && (!user || !user.id)) {
    throw new ForbiddenError({ code: 'poll_auth_required' });
  }

  const cleanIds = Array.isArray(optionIds) ? optionIds.map(Number).filter((n) => n > 0) : [];
  if (cleanIds.length === 0) {
    throw new BadRequestError({ code: 'poll_option_required' });
  }
  if (Number(poll.allow_multiple) !== 1 && cleanIds.length > 1) {
    throw new BadRequestError({ code: 'poll_single_choice' });
  }

  const validOptionSet = new Set((poll.options || []).map((o) => Number(o.id)));
  if (!cleanIds.every((oid) => validOptionSet.has(oid))) {
    throw new BadRequestError({ code: 'poll_invalid_option' });
  }

  const voteRes = await pollsRepo.recordVote(poll.id, cleanIds, {
    userId: user?.id || null,
    voterHash,
    allowRevote: Number(poll.allow_revote) === 1
  });

  if (voteRes.alreadyVoted) {
    throw new BadRequestError({ code: 'poll_already_voted' });
  }

  return getPollForPublic(poll.id, lang, { user, voterHash });
}

async function listPollsAdmin(lang = 'ru') {
  return pollsRepo.findAllForAdmin(lang);
}

async function createPoll(payload, staffUser) {
  if (!payload.title || !String(payload.title).trim()) {
    throw new BadRequestError({ code: 'title_required' });
  }
  const opts = Array.isArray(payload.options)
    ? payload.options.filter((o) => String(typeof o === 'string' ? o : o?.label || '').trim())
    : [];
  if (opts.length < 2) {
    throw new BadRequestError({ code: 'poll_min_options' });
  }

  return pollsRepo.createPoll({
    ...payload,
    created_by: staffUser?.id || 0
  });
}

async function updatePoll(id, payload, staffUser) {
  const existing = await pollsRepo.findById(id, payload.language || 'ru', { includeUnpublished: true });
  if (!existing) throw new NotFoundError({ code: 'not_found' });

  if (staffUser?.role === 'author' && Number(existing.created_by) !== Number(staffUser.id)) {
    throw new ForbiddenError({ code: 'forbidden' });
  }

  return pollsRepo.updatePoll(id, payload);
}

async function togglePollClosed(id, isClosed, staffUser) {
  return updatePoll(id, { is_closed: Number(isClosed) === 1 ? 1 : 0 }, staffUser);
}

async function deletePoll(id, staffUser) {
  const existing = await pollsRepo.findById(id, 'ru', { includeUnpublished: true });
  if (!existing) throw new NotFoundError({ code: 'not_found' });

  if (staffUser?.role === 'author' && Number(existing.created_by) !== Number(staffUser.id)) {
    throw new ForbiddenError({ code: 'forbidden' });
  }

  await pollsRepo.removePoll(id);
  return { deleted: true, id: Number(id) };
}

module.exports = {
  extractVoterCookie,
  buildVoterHash,
  evaluatePollStateForViewer,
  getPollForPublic,
  getPollsForPosition,
  submitVote,
  listPollsAdmin,
  createPoll,
  updatePoll,
  togglePollClosed,
  deletePoll
};