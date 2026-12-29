const statsService = require('./stats.service');
const { wrapController } = require('../../core/server/asyncHandler');

const StatsApiController = wrapController({
  async getStatsOverview(req, res) {
    const period = req.query.period || 'month';
    res.json(await statsService.getOverview(period));
  },

  async exportStatsReport(req, res) {
    const period = req.query.period || 'month';
    const format = req.query.format || 'csv';
    const lang = res.locals?.currentLang || 'en';
    const report = await statsService.buildExportReport(period, format, lang);
    res.setHeader('Content-Type', report.contentType);
    if (report.disposition) {
      res.setHeader('Content-Disposition', report.disposition);
    }
    res.send(report.body);
  },

  async trackPageDuration(req, res) {
    await statsService.trackPageDuration({
      viewId: req.body.view_id,
      durationSec: req.body.duration_sec,
      pageTitle: req.body.page_title || ''
    });
    res.json({ ok: true });
  },

  async trackShareEvent(req, res) {
    await statsService.trackShareEvent({
      articleId: req.body.article_id,
      network: req.body.network || 'copy',
      visitorHash: req.sessionID || ''
    });
    res.json({ ok: true });
  }
});

module.exports = StatsApiController;
