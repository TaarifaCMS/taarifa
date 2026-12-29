const issuesService = require('./issues.service');
const { wrapController } = require('../../core/server/asyncHandler');

const IssuesApiController = wrapController({
  async listIssues(req, res) {
    res.json(await issuesService.listIssues(res.locals.currentLang || 'en'));
  },

  async createIssue(req, res) {
    const created = await issuesService.createIssue(req.body);
    res.status(201).json(created);
  },

  async updateIssue(req, res) {
    res.json(await issuesService.updateIssue(req.params.id, req.body));
  },

  async setIssueState(req, res) {
    res.json(await issuesService.setIssueState(req.params.id, req.body.state));
  },

  async setCurrentIssue(req, res) {
    res.json(await issuesService.setCurrentIssue(req.params.id));
  },

  async deleteIssue(req, res) {
    await issuesService.deleteIssue(req.params.id);
    res.json({ ok: true });
  },

  async toggleIssueModule(req, res) {
    res.json(await issuesService.toggleIssueModule(req.body.enabled));
  }
});

module.exports = IssuesApiController;
