const db = require('../../core/database/pool');
const trackerRepo = require('./stats.tracker.repository');
const analyticsRepo = require('./stats.analytics.repository');
const { formatExportReport } = require('./stats.export.service');

function resolveAiPeriodSql(period) {
  switch (String(period || 'month').toLowerCase()) {
    case 'day':
      return 'created_at >= CURRENT_DATE';
    case 'week':
      return "created_at >= NOW() - INTERVAL '7 days'";
    case 'year':
      return "created_at >= NOW() - INTERVAL '365 days'";
    case 'all':
      return '1=1';
    case 'month':
    default:
      return "created_at >= NOW() - INTERVAL '30 days'";
  }
}

async function getAiUsageForPeriod(period = 'month') {
  const whereSql = resolveAiPeriodSql(period);
  try {
    const [totalsRes, modelsRes] = await Promise.all([
      db.query(
        `SELECT
           COUNT(*)::INT AS requests,
           COALESCE(SUM(prompt_tokens), 0)::BIGINT AS prompt_tokens,
           COALESCE(SUM(completion_tokens), 0)::BIGINT AS completion_tokens,
           COALESCE(SUM(total_tokens), 0)::BIGINT AS total_tokens
         FROM ${db.t('ai_usage')}
         WHERE ${whereSql}`
      ),
      db.query(
        `SELECT provider, model,
                COUNT(*)::INT AS requests,
                COALESCE(SUM(prompt_tokens), 0)::BIGINT AS prompt_tokens,
                COALESCE(SUM(completion_tokens), 0)::BIGINT AS completion_tokens,
                COALESCE(SUM(total_tokens), 0)::BIGINT AS total_tokens
         FROM ${db.t('ai_usage')}
         WHERE ${whereSql}
         GROUP BY provider, model
         ORDER BY total_tokens DESC
         LIMIT 20`
      )
    ]);

    const tRow = totalsRes.rows[0] || {};
    return {
      requests: Number(tRow.requests || 0),
      prompt_tokens: Number(tRow.prompt_tokens || 0),
      completion_tokens: Number(tRow.completion_tokens || 0),
      total_tokens: Number(tRow.total_tokens || 0),
      by_model: modelsRes.rows.map((r) => ({
        provider: r.provider || '',
        model: r.model || '',
        requests: Number(r.requests || 0),
        prompt_tokens: Number(r.prompt_tokens || 0),
        completion_tokens: Number(r.completion_tokens || 0),
        total_tokens: Number(r.total_tokens || 0)
      }))
    };
  } catch {
    return { requests: 0, prompt_tokens: 0, completion_tokens: 0, total_tokens: 0, by_model: [] };
  }
}

async function getOverview(period = 'month') {
  const [overview, aiUsage] = await Promise.all([
    analyticsRepo.getOverview(period),
    getAiUsageForPeriod(period)
  ]);
  return { ...overview, aiUsage };
}

async function trackPageView(payload) {
  return trackerRepo.recordPageView(payload);
}

async function trackPageDuration({ viewId, durationSec, pageTitle = '' }) {
  await trackerRepo.updateDuration(Number(viewId), Number(durationSec), pageTitle);
}

async function trackShareEvent({ articleId, network = 'copy', visitorHash = '' }) {
  await trackerRepo.recordEvent({
    eventType: 'share',
    targetId: Number(articleId),
    meta: network || 'copy',
    visitorHash
  });
}

async function buildExportReport(period = 'month', format = 'csv', lang = 'en') {
  const stats = await getOverview(period);
  return formatExportReport(stats, period, format, lang);
}

module.exports = {
  getOverview,
  trackPageView,
  trackPageDuration,
  trackShareEvent,
  buildExportReport
};
