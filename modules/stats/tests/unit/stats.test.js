const path = require('node:path');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { registerModuleLocalesDir, loadLocales } = require('../../../../core/i18n/loader');
const { formatExportReport } = require('../../stats.export.service');

registerModuleLocalesDir(path.resolve(__dirname, '../../locales'));
loadLocales(true);

describe('Stats Module Unit Tests', () => {
  it('exports analytics overview to CSV with UTF-8 BOM', () => {
    const sample = {
      summary: {
        total_views: 120,
        unique_visitors: 85,
        guest_visitors: 70,
        new_users: 5,
        published_articles: 12,
        comments_count: 9,
        shares_count: 3,
        avg_duration_sec: 42
      },
      registrations: [],
      devices: [],
      os: [],
      browsers: [],
      bannerClicks: [],
      shareNetworks: [],
      topPages: []
    };

    const report = formatExportReport(sample, 'month', 'csv', 'en');
    assert.match(report.contentType, /text\/csv/);
    assert.ok(report.body.startsWith('\uFEFF'));
    assert.match(report.body, /120/);
    assert.ok(!report.body.includes('admin.stats_'));
  });
});
