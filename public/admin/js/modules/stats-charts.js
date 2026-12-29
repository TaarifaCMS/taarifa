(() => {
  const t = (key) => (window.TaarifaI18n ? window.TaarifaI18n.t(key) : key);

  function translateLabel(raw) {
    if (!raw) return raw;
    const key = 'admin.stats_val_' + String(raw).toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    const translated = t(key);
    return translated !== key ? translated : raw;
  }

  const periodSelect = document.getElementById('statsPeriodSelect');
  if (periodSelect) {
    periodSelect.addEventListener('change', () => {
      window.location.href = '/admin/stats?period=' + encodeURIComponent(periodSelect.value);
    });
  }

  const dataEl = document.getElementById('statsOverviewData');
  if (!dataEl) return;

  let statsData = {};
  try {
    statsData = JSON.parse(dataEl.textContent || '{}');
  } catch (_) {
    statsData = {};
  }

  const palette = ['#1E88E5', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#06B6D4', '#64748B'];

  function renderTimeline() {
    const box = document.getElementById('timelineSvgBox');
    if (!box) return;

    const rows = statsData.timeline || [];
    if (rows.length === 0) {
      box.innerHTML = '<div style="padding:40px;text-align:center;color:#64748B;font-size:13px;">' + t('admin.stats_no_period_data') + '</div>';
      return;
    }

    const w = 860, h = 230, padL = 40, padR = 20, padT = 20, padB = 32;
    const chartW = w - padL - padR;
    const chartH = h - padT - padB;
    const maxVal = Math.max(1, ...rows.map(r => Math.max(r.views, r.visitors, r.guests)));

    const getX = (i) => padL + (rows.length === 1 ? chartW / 2 : (i / (rows.length - 1)) * chartW);
    const getY = (v) => padT + chartH - (v / maxVal) * chartH;

    const makePath = (key) => rows.map((r, i) =>
      (i === 0 ? 'M ' : 'L ') + getX(i).toFixed(1) + ' ' + getY(r[key]).toFixed(1)
    ).join(' ');

    const makeDots = (key, color) => rows.map((r, i) =>
      '<circle cx="' + getX(i).toFixed(1) + '" cy="' + getY(r[key]).toFixed(1) + '" r="4" fill="' + color + '">' +
      '<title>' + r.label + ': ' + r[key] + '</title></circle>'
    ).join('');

    let grid = '';
    for (let g = 0; g <= 4; g++) {
      const val = Math.round((maxVal / 4) * g);
      const y = getY(val);
      grid += '<line x1="' + padL + '" y1="' + y + '" x2="' + (w - padR) + '" y2="' + y + '" stroke="#E2E8F0" stroke-dasharray="3,3"/>';
      grid += '<text x="' + (padL - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="10" fill="#64748B">' + val + '</text>';
    }

    const step = Math.max(1, Math.ceil(rows.length / 12));
    const xLabels = rows.map((r, i) => i % step === 0
      ? '<text x="' + getX(i) + '" y="' + (h - 8) + '" text-anchor="middle" font-size="10" fill="#64748B">' + r.label + '</text>'
      : ''
    ).join('');

    box.innerHTML =
      '<svg viewBox="0 0 ' + w + ' ' + h + '" style="width:100%; height:230px; display:block;">' +
      grid + xLabels +
      '<path d="' + makePath('views') + '" fill="none" stroke="#1E88E5" stroke-width="2.5"/>' +
      '<path d="' + makePath('visitors') + '" fill="none" stroke="#10B981" stroke-width="2"/>' +
      '<path d="' + makePath('guests') + '" fill="none" stroke="#F59E0B" stroke-width="2" stroke-dasharray="4,3"/>' +
      makeDots('views', '#1E88E5') +
      makeDots('visitors', '#10B981') +
      makeDots('guests', '#F59E0B') +
      '</svg>';
  }

  function renderSvgDonut(donutId, legendId, rows) {
    const donutEl = document.getElementById(donutId);
    const legendEl = document.getElementById(legendId);
    if (!donutEl || !legendEl) return;

    const total = rows.reduce((s, r) => s + Number(r.cnt || 0), 0);

    if (total === 0) {
      donutEl.innerHTML = '<div style="height:130px;display:flex;align-items:center;color:#64748B;font-size:12px;">' + t('common.no_data') + '</div>';
      legendEl.innerHTML = '';
      return;
    }

    const r = 46, cx = 65, cy = 65, circ = 2 * Math.PI * r;
    let offset = 0;
    const circles = rows.map((row, idx) => {
      const val = Number(row.cnt || 0);
      const len = (val / total) * circ;
      const color = palette[idx % palette.length];
      const lbl = translateLabel(row.label || row.method);
      const seg =
        '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="18" ' +
        'stroke-dasharray="' + len.toFixed(2) + ' ' + circ.toFixed(2) + '" ' +
        'stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')">' +
        '<title>' + lbl + ': ' + val + '</title></circle>';
      offset += len;
      return seg;
    }).join('');

    donutEl.innerHTML =
      '<svg width="130" height="130" viewBox="0 0 130 130">' +
      circles +
      '<text x="' + cx + '" y="' + (cy + 5) + '" text-anchor="middle" font-size="16" font-weight="800" fill="#0B132B">' + total + '</text>' +
      '</svg>';

    legendEl.innerHTML = rows.map((row, idx) => {
      const color = palette[idx % palette.length];
      const pct = Math.round((Number(row.cnt) / total) * 100);
      const lbl = translateLabel(row.label || row.method);
      return '<div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;padding:4px 0;border-bottom:1px solid #F1F5F9;">' +
        '<span><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + color + ';margin-right:6px;"></i>' + lbl + '</span>' +
        '<strong>' + row.cnt + ' <span style="color:#64748B;font-weight:400;">(' + pct + '%)</span></strong>' +
        '</div>';
    }).join('');
  }

  renderTimeline();
  renderSvgDonut('regDonut', 'regLegend', statsData.registrations || []);
  renderSvgDonut('deviceDonut', 'deviceLegend', statsData.devices || []);
  renderSvgDonut('osDonut', 'osLegend', statsData.os || []);
  renderSvgDonut('browserDonut', 'browserLegend', statsData.browsers || []);
})();
