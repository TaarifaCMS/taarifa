const issueRepo = require('./issue.repository');
const settingsService = require('../../core/settings');
const { NotFoundError } = require('../../core/server/AppError');

const VALID_PERIOD_TYPES = ['daily', 'weekly', 'monthly', 'yearly', 'special'];

function getIssuePeriodRange(issue) {
  const base = new Date(issue.published_date);
  const year = base.getUTCFullYear();
  const month = base.getUTCMonth();
  const day = base.getUTCDate();
  const type = VALID_PERIOD_TYPES.includes(issue.period_type) ? issue.period_type : 'weekly';

  let start;
  let end;

  if (type === 'daily' || type === 'special') {
    start = new Date(Date.UTC(year, month, day, 0, 0, 0));
    end = new Date(Date.UTC(year, month, day, 23, 59, 59, 999));
  } else if (type === 'monthly') {
    start = new Date(Date.UTC(year, month, 1, 0, 0, 0));
    end = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));
  } else if (type === 'yearly') {
    start = new Date(Date.UTC(year, 0, 1, 0, 0, 0));
    end = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
  } else {
    const dow = base.getUTCDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    start = new Date(Date.UTC(year, month, day + diffToMon, 0, 0, 0));
    end = new Date(Date.UTC(year, month, day + diffToMon + 6, 23, 59, 59, 999));
  }

  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    periodType: type,
    periodLabelKey: `admin.issues_period_${type}`
  };
}

async function listIssues(lang = 'en') {
  return issueRepo.findAll(lang);
}

async function listPublishedIssues(lang = 'en') {
  return issueRepo.findPublishedList(lang);
}

async function findCurrentIssue(lang = 'en') {
  return issueRepo.findCurrent(lang);
}

async function findIssueById(id, lang = 'en') {
  return issueRepo.findById(Number(id), lang);
}

async function createIssue(data) {
  return issueRepo.create(data);
}

async function updateIssue(id, data) {
  const updated = await issueRepo.update(Number(id), data);
  if (!updated) throw new NotFoundError({ code: 'issue_not_found' }, 'Issue not found');
  return updated;
}

async function setIssueState(id, state) {
  const updated = await issueRepo.updateState(Number(id), Number(state));
  if (!updated) throw new NotFoundError({ code: 'issue_not_found' }, 'Issue not found');
  return updated;
}

async function setCurrentIssue(id) {
  const updated = await issueRepo.setCurrent(Number(id));
  if (!updated) throw new NotFoundError({ code: 'issue_not_found' }, 'Issue not found');
  return updated;
}

async function deleteIssue(id) {
  await issueRepo.remove(Number(id));
}

async function toggleIssueModule(enabled) {
  const val = enabled ? '1' : '0';
  await settingsService.updateSettings({ issue_module_enabled: val });
  return { ok: true, enabled: Boolean(enabled) };
}

module.exports = {
  VALID_PERIOD_TYPES,
  getIssuePeriodRange,
  listIssues,
  listPublishedIssues,
  findCurrentIssue,
  findIssueById,
  createIssue,
  updateIssue,
  setIssueState,
  setCurrentIssue,
  deleteIssue,
  toggleIssueModule
};
