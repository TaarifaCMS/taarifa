const express = require('express');
const issuesService = require('./issues.service');
const IssuesApiController = require('./issues.api.controller');
const trRepo = require('../../core/i18n/translations.repository');
const { requireRole } = require('../../core/auth/auth.middleware');
const { formatNewspaperDate } = require('../../core/utils/dateFormatter');
const { renderModuleAdminPage } = require('../../core/theme-engine/viewRenderer');
const { wrapController } = require('../../core/server/asyncHandler');

const webCtrl = wrapController({
  async issuesPage(req, res) {
    const issues = await issuesService.listIssues(res.locals.currentLang || 'en');
    const moduleEnabled = res.locals.siteConfig?.issue_module_enabled !== '0';
    renderModuleAdminPage(req, res, 'issues', 'index', {
      activeTab: 'issues',
      issues,
      moduleEnabled
    });
  }
});

const adminRouter = express.Router();
adminRouter.get('/issues', requireRole('admin', 'moderator'), webCtrl.issuesPage);

function init(app, context) {
  context.apiControllers.register('issues.api.controller', IssuesApiController);

  trRepo.registerTranslatableEntity('issue', {
    table: 'issue_translations',
    fk: 'issue_id',
    hasSlug: true,
    hasSeo: false,
    fields: ['title', 'slug']
  });

  context.services.register('issues', {
    listIssues: issuesService.listIssues,
    listPublishedIssues: issuesService.listPublishedIssues,
    findCurrentIssue: issuesService.findCurrentIssue,
    findIssueById: issuesService.findIssueById,
    getIssuePeriodRange: issuesService.getIssuePeriodRange
  });

  if (context.registry) {
    context.registry.add('menuLinkTypes', 'issues', async ({ prefix }) => `${prefix}/issues`);

    context.registry.add('shellData', 'issues', async ({ req, res, lang, cfg }) => {
      try {
        const currentIssue = await issuesService.findCurrentIssue(lang);
        res.locals.currentIssue = currentIssue
          ? { ...currentIssue, formattedDate: formatNewspaperDate(currentIssue.published_date, lang) }
          : null;

        const isIssueModuleEnabled = cfg.issue_module_enabled !== '0';
        const requestedIssueId = parseInt(req.query.issue, 10);
        const activeIssue = isIssueModuleEnabled
          ? (requestedIssueId ? await issuesService.findIssueById(requestedIssueId, lang) : currentIssue)
          : null;

        if (activeIssue && isIssueModuleEnabled) {
          const articlesSvc = context.services?.get('articles');
          const periodInfo = issuesService.getIssuePeriodRange(activeIssue);
          const [allIssues, issueArticles, unassignedArticles] = await Promise.all([
            issuesService.listPublishedIssues(lang),
            articlesSvc && typeof articlesSvc.findByIssue === 'function'
              ? articlesSvc.findByIssue(activeIssue.id, lang)
              : Promise.resolve([]),
            articlesSvc && typeof articlesSvc.findUnassignedInPeriod === 'function'
              ? articlesSvc.findUnassignedInPeriod(periodInfo.startIso, periodInfo.endIso, lang)
              : Promise.resolve([])
          ]);

          res.locals.issuesFeedData = {
            enabled: true,
            activeIssue: {
              ...activeIssue,
              formattedDate: formatNewspaperDate(activeIssue.published_date, lang)
            },
            periodInfo,
            allIssues,
            articles: issueArticles,
            unassignedArticles
          };
        } else {
          res.locals.issuesFeedData = {
            enabled: false,
            activeIssue: null,
            periodInfo: null,
            allIssues: [],
            articles: [],
            unassignedArticles: []
          };
        }
      } catch {}
    });
  }
}

module.exports = {
  init,
  adminRouter
};
