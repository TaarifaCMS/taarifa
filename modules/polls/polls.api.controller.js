const crypto = require('crypto');
const pollsService = require('./polls.service');
const { wrapController } = require('../../core/server/asyncHandler');

function ensureVoterCookie(req, res) {
  let token = pollsService.extractVoterCookie(req);
  if (!token) {
    token = crypto.randomBytes(16).toString('hex');
    res.cookie('ta_voter', token, {
      maxAge: 365 * 24 * 60 * 60 * 1000,
      httpOnly: true,
      sameSite: 'lax',
      secure: req.secure,
      path: '/'
    });
    req.cookies = { ...(req.cookies || {}), ta_voter: token };
  }
  return pollsService.buildVoterHash(req);
}

const PollsApiController = wrapController({
  async listPollsAdmin(req, res) {
    const lang = res.locals.currentLang || 'en';
    const polls = await pollsService.listPollsAdmin(lang);
    const articlesSvc = req.app?.locals?.context?.services?.get('articles');
    if (articlesSvc && typeof articlesSvc.getTitlesByIds === 'function') {
      const ids = polls.map((p) => p.article_id).filter(Boolean);
      const titlesMap = await articlesSvc.getTitlesByIds(ids, lang);
      for (const p of polls) {
        if (p.article_id && titlesMap[p.article_id]) {
          p.article_title = titlesMap[p.article_id];
        }
      }
    }
    res.json(polls);
  },

  async createPoll(req, res) {
    const created = await pollsService.createPoll(req.body, req.session?.adminUser);
    res.status(201).json(created);
  },

  async getPollPublic(req, res) {
    const lang = req.query.content_lang || res.locals.currentLang || 'en';
    const voterHash = pollsService.buildVoterHash(req);
    const user = req.session?.user || null;
    const includeUnpublished = Boolean(req.session?.adminUser);
    res.json(await pollsService.getPollForPublic(req.params.id, lang, { user, voterHash, includeUnpublished }));
  },

  async updatePoll(req, res) {
    res.json(await pollsService.updatePoll(req.params.id, req.body, req.session?.adminUser));
  },

  async togglePollClosed(req, res) {
    res.json(await pollsService.togglePollClosed(req.params.id, req.body.is_closed, req.session?.adminUser));
  },

  async deletePoll(req, res) {
    res.json(await pollsService.deletePoll(req.params.id, req.session?.adminUser));
  },

  async votePoll(req, res) {
    const lang = res.locals.currentLang || 'en';
    const voterHash = ensureVoterCookie(req, res);
    const user = req.session?.user || null;
    const updated = await pollsService.submitVote(req.params.id, req.body.option_ids, {
      lang,
      user,
      voterHash
    });
    res.json(updated);
  }
});

module.exports = PollsApiController;
