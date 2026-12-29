const { createTranslator } = require('../../core/i18n/translate');
const { getDictionary } = require('../../core/i18n/loader');
const { formatDateTime } = require('../../core/utils/dateFormatter');
const { escapeHtml } = require('../../core/utils/html');

function translateVal(t, raw) {
  if (!raw) return '';
  const key = `admin.stats_val_${String(raw).toLowerCase().replace(/[^a-z0-9_]+/g, '_')}`;
  const translated = t(key);
  return translated !== key ? translated : raw;
}

function buildStatsRows(stats, period, t) {
  const periodKey = `admin.stats_period_${period}`;
  const periodLabel = t(periodKey) !== periodKey ? t(periodKey) : period;
  const secUnit = t('admin.stats_unit_sec');

  return [
    [t('admin.stats_exp_col_section'), t('admin.stats_exp_col_metric'), t('admin.stats_exp_col_value')],
    [t('admin.stats_exp_sec_summary'), t('admin.stats_exp_period'), periodLabel],
    [t('admin.stats_exp_sec_summary'), t('admin.stats_kpi_views'), stats.summary.total_views],
    [t('admin.stats_exp_sec_summary'), t('admin.stats_kpi_unique'), stats.summary.unique_visitors],
    [t('admin.stats_exp_sec_summary'), t('admin.stats_kpi_guests'), stats.summary.guest_visitors],
    [t('admin.stats_exp_sec_summary'), t('admin.stats_kpi_new_users'), stats.summary.new_users],
    [t('admin.stats_exp_sec_summary'), t('admin.stats_kpi_articles'), stats.summary.published_articles],
    [t('admin.stats_exp_sec_summary'), t('admin.stats_kpi_comments'), stats.summary.comments_count],
    [t('admin.stats_exp_sec_summary'), t('admin.stats_kpi_shares'), stats.summary.shares_count],
    [t('admin.stats_exp_sec_summary'), t('admin.stats_exp_avg_time_sec'), stats.summary.avg_duration_sec],
    ...stats.registrations.map(r => [t('admin.stats_exp_sec_reg'), translateVal(t, r.method), r.cnt]),
    ...stats.devices.map(d => [t('admin.stats_exp_sec_devices'), translateVal(t, d.label), d.cnt]),
    ...stats.os.map(o => [t('admin.stats_chart_os'), translateVal(t, o.label), o.cnt]),
    ...stats.browsers.map(b => [t('admin.stats_chart_browsers'), translateVal(t, b.label), b.cnt]),
    ...stats.bannerClicks.map(b => [t('admin.stats_exp_sec_banners'), `${b.name} (${b.position})`, b.clicks]),
    ...stats.shareNetworks.map(s => [t('admin.stats_exp_sec_shares'), s.network, s.cnt]),
    ...stats.topPages.map(p => [
      t('admin.stats_exp_sec_pages'),
      p.title && p.title !== p.path ? `${p.title} (${p.path})` : p.path,
      `${p.views} / ${p.avg_sec}${secUnit}`
    ]),
    ...(stats.aiUsage ? [
      [t('admin.ai_usage_heading'), t('admin.ai_usage_col_requests'), stats.aiUsage.requests || 0],
      [t('admin.ai_usage_heading'), t('admin.ai_usage_col_prompt'), stats.aiUsage.prompt_tokens || 0],
      [t('admin.ai_usage_heading'), t('admin.ai_usage_col_completion'), stats.aiUsage.completion_tokens || 0],
      [t('admin.ai_usage_heading'), t('admin.ai_usage_col_total'), stats.aiUsage.total_tokens || 0],
      ...(Array.isArray(stats.aiUsage.by_model) ? stats.aiUsage.by_model.map(m => [
        t('admin.ai_usage_heading'),
        `${m.provider} / ${m.model}`,
        `${m.total_tokens} (${t('admin.ai_usage_requests', { count: m.requests })})`
      ]) : [])
    ] : [])
  ];
}

function formatExportReport(stats, period = 'month', format = 'csv', lang = 'ru') {
  const { t } = createTranslator(lang);
  const dict = getDictionary(lang);
  const htmlLang = dict?.meta?.bcp47 || lang;
  const rows = buildStatsRows(stats, period, t);

  if (format === 'csv') {
    const body = '\uFEFF' + rows
      .map(r => r.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
      .join('\r\n');
    return {
      contentType: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="taarifa-stats-${period}.csv"`,
      body
    };
  }

  if (format === 'xlsx') {
    const trs = rows.map((r, idx) =>
      `<tr>${r.map(c => idx === 0
        ? `<th style="background:#0B132B;color:#fff;">${escapeHtml(c)}</th>`
        : `<td>${escapeHtml(c)}</td>`).join('')}</tr>`
    ).join('');
    const body = `\uFEFF<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"></head><body><table border="1">${trs}</table></body></html>`;
    return {
      contentType: 'application/vnd.ms-excel; charset=utf-8',
      disposition: `attachment; filename="taarifa-stats-${period}.xls"`,
      body
    };
  }

  const periodKey = `admin.stats_period_${period}`;
  const periodLabel = t(periodKey) !== periodKey ? t(periodKey) : period;
  const docTitle = t('admin.stats_exp_doc_title', { period: periodLabel });
  const heading = t('admin.stats_exp_doc_heading', { period: periodLabel });
  const generated = t('admin.stats_exp_generated', { date: formatDateTime(new Date(), lang) });

  const body = `<!DOCTYPE html><html lang="${escapeHtml(htmlLang)}"><head><meta charset="UTF-8"><title>${escapeHtml(docTitle)}</title>
    <style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a}h1{font-size:20px;margin-bottom:4px}table{width:100%;border-collapse:collapse;margin-top:16px;font-size:12px}th,td{border:1px solid #cbd5e1;padding:6px 10px;text-align:left}th{background:#f1f5f9}</style>
    </head><body><h1>${escapeHtml(heading)}</h1>
    <p style="font-size:12px;color:#64748b;">${escapeHtml(generated)}</p>
    <table><thead><tr><th>${escapeHtml(rows[0][0])}</th><th>${escapeHtml(rows[0][1])}</th><th>${escapeHtml(rows[0][2])}</th></tr></thead><tbody>
    ${rows.slice(1).map(r => `<tr><td>${escapeHtml(r[0])}</td><td>${escapeHtml(r[1])}</td><td><strong>${escapeHtml(r[2])}</strong></td></tr>`).join('')}
    </tbody></table><script>window.onload=()=>window.print();</script></body></html>`;

  return {
    contentType: 'text/html; charset=utf-8',
    disposition: null,
    body
  };
}

module.exports = { formatExportReport };
