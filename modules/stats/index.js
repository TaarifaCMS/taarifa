const crypto = require('crypto');
const express = require('express');
const statsService = require('./stats.service');
const StatsApiController = require('./stats.api.controller');
const { requireRole } = require('../../core/auth/auth.middleware');
const { renderModuleAdminPage } = require('../../core/theme-engine/viewRenderer');
const { wrapController } = require('../../core/server/asyncHandler');

function createDurationFormatter(t) {
  return function fmtDuration(sec) {
    const s = Number(sec) || 0;
    if (s < 60) return t('admin.stats_dur_sec', { sec: s });
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return t('admin.stats_dur_min_sec', { min: m, sec: rem });
  };
}

const webCtrl = wrapController({
  async statsPage(req, res) {
    const period = ['day', 'week', 'month', 'year', 'all'].includes(req.query.period)
      ? req.query.period
      : 'month';
    const stats = await statsService.getOverview(period);
    renderModuleAdminPage(req, res, 'stats', 'index', {
      activeTab: 'stats',
      stats,
      fmtDuration: createDurationFormatter(res.locals.t)
    });
  }
});

const adminRouter = express.Router();
adminRouter.get('/stats', requireRole('admin'), webCtrl.statsPage);

function init(app, context) {
  context.apiControllers.register('stats.api.controller', StatsApiController);
  context.services.register('stats', {
    trackPageView: statsService.trackPageView
  });

  if (context.events) {
    context.events.on('analytics.event', async (payload) => {
      try {
        await require('./stats.tracker.repository').recordEvent(payload);
      } catch {}
    });
  }

  context.registry.add('shellData', 'stats', async ({ req, res }) => {
    res.locals.currentViewId = null;
    if (req.method !== 'GET' || req.path.startsWith('/admin') || req.path.startsWith('/api')) return;
    try {
      const rawId = req.sessionID || `${req.ip}-${req.get('user-agent') || ''}`;
      const visitorHash = crypto.createHash('sha256').update(rawId).digest('hex').slice(0, 32);
      res.locals.currentViewId = await statsService.trackPageView({
        visitorHash,
        userId: req.session?.user?.id || null,
        path: req.originalUrl || req.path,
        pageTitle: res.locals.pageTitle || req.path,
        articleId: null,
        userAgent: req.get('user-agent') || ''
      });
    } catch {}
  });
}

module.exports = {
  init,
  adminRouter
};
