(() => {
  const t = (key, params) => (window.TaarifaI18n ? window.TaarifaI18n.t(key, params) : key);

  function getThemeContext() {
    const cfgEl = document.getElementById('themeEditorConfig');
    if (cfgEl) {
      try {
        return JSON.parse(cfgEl.textContent || '{}');
      } catch (_) {}
    }
    const selector = document.getElementById('themeSelector');
    return {
      themeName: selector ? selector.value : 'default',
      filePath: 'css/theme.css'
    };
  }

  const context = getThemeContext();
  const themeName = context.themeName || 'default';
  const filePath = context.filePath || 'css/theme.css';
  const codeArea = document.getElementById('codeEditorArea');

  const PALETTE = ['#4f46e5', '#0284c7', '#0d9488', '#059669', '#d97706', '#7c3aed', '#db2777', '#2563eb'];

  function getDefaultRows() {
    return [
      {
        id: 'top',
        title: t('admin.themes_row_top'),
        zone: 'header',
        columns: [
          { slot: 'logo_top', percent: 40, color: '#4f46e5', isCore: false },
          { slot: 'auth_top', percent: 60, color: '#0284c7', isCore: false }
        ]
      },
      {
        id: 'header_nav',
        title: t('admin.themes_row_header_nav'),
        zone: 'header',
        columns: [
          { slot: 'header_nav', percent: 100, color: '#0d9488', isCore: false }
        ]
      },
      {
        id: 'main_body',
        title: t('admin.themes_row_main_body'),
        zone: 'main',
        columns: [
          { slot: 'left', percent: 18, color: '#059669', isCore: false },
          { slot: 'component', percent: 60, color: '#1e293b', isCore: true },
          { slot: 'right', percent: 22, color: '#d97706', isCore: false }
        ]
      },
      {
        id: 'bottom',
        title: t('admin.themes_row_bottom'),
        zone: 'after_main',
        columns: [
          { slot: 'bottom', percent: 100, color: '#7c3aed', isCore: false }
        ]
      },
      {
        id: 'footer',
        title: t('admin.themes_row_footer'),
        zone: 'footer',
        columns: [
          { slot: 'footer_left', percent: 34, color: '#334155', isCore: false },
          { slot: 'footer_center', percent: 33, color: '#475569', isCore: false },
          { slot: 'footer_right', percent: 33, color: '#1e293b', isCore: false }
        ]
      }
    ];
  }

  const initialCfg = (context && context.themeConfig && Array.isArray(context.themeConfig.layoutRows) && context.themeConfig.layoutRows.length > 0)
    ? context.themeConfig
    : { layoutRows: getDefaultRows() };
  let currentThemeConfig = JSON.parse(JSON.stringify(initialCfg));

  function switchMode(mode) {
    const isGrid = mode === 'grid';
    const gridPanel = document.getElementById('gridBuilderPanel');
    const codePanel = document.getElementById('codeEditorPanel');
    const tabGrid = document.getElementById('tabGridBtn');
    const tabCode = document.getElementById('tabCodeBtn');

    if (gridPanel) gridPanel.style.display = isGrid ? 'block' : 'none';
    if (codePanel) codePanel.style.display = isGrid ? 'none' : 'grid';
    if (tabGrid) tabGrid.classList.toggle('active', isGrid);
    if (tabCode) tabCode.classList.toggle('active', !isGrid);
  }

  if (new URLSearchParams(window.location.search).has('file')) {
    switchMode('code');
  }

  const escapeAttr = (str) => (window.TaarifaUI ? window.TaarifaUI.escapeHtml(str) : String(str ?? ''));

  function renderMiniPreview() {
    const mini = document.getElementById('layoutMiniPreview');
    if (!mini) return;

    const rows = Array.isArray(currentThemeConfig.layoutRows) ? currentThemeConfig.layoutRows : [];
    mini.innerHTML = rows.map((row, rIdx) => {
      const cols = Array.isArray(row.columns) ? row.columns : [];
      const colsHtml = cols.map((col, cIdx) => {
        const pct = Math.max(5, Number(col.percent) || 0);
        const isCore = Boolean(col.isCore || col.slot === 'component');
        const bg = col.color || PALETTE[(rIdx + cIdx) % PALETTE.length];
        const slotKey = "admin.themes_slot_label_" + String(col.slot || "").trim();
        const translatedSlot = t(slotKey);
        const humanName = (translatedSlot && translatedSlot !== slotKey) ? translatedSlot : "";
        const rawSlot = String(col.slot || "slot");
        const label = isCore
          ? ("📄 " + (humanName ? humanName + " [" + rawSlot + "]" : rawSlot))
          : (humanName ? humanName + " [" + rawSlot + "]" : rawSlot);

        return `
          <div class="ta-mini-col ${isCore ? 'is-core' : ''}"
               style="width: ${pct}%; background: ${escapeAttr(bg)};"
               title="${escapeAttr(row.title)}: ${escapeAttr(label)} (${pct}%)">
            <span style="overflow:hidden; text-overflow:ellipsis;">${escapeAttr(label)}</span>
            <span class="ta-mini-pct">${pct}%</span>
          </div>
        `;
      }).join('');

      return `<div class="ta-mini-row">${colsHtml}</div>`;
    }).join('');
  }

  function renderLayoutCanvas() {
    renderMiniPreview();

    const canvas = document.getElementById('layoutCanvas');
    if (!canvas) return;

    const rows = Array.isArray(currentThemeConfig.layoutRows) ? currentThemeConfig.layoutRows : [];
    canvas.innerHTML = rows.map((row, rIdx) => {
      const cols = Array.isArray(row.columns) ? row.columns : [];
      const sumPct = cols.reduce((acc, c) => acc + (Number(c.percent) || 0), 0);
      const sumOk = sumPct === 100;
      const isMainRow = row.zone === 'main' || cols.some(c => c.isCore || c.slot === 'component');

      const colsHtml = cols.map((col, cIdx) => {
        const pct = Math.max(5, Number(col.percent) || 0);
        const flexBasis = `calc(${pct}% - 8px)`;
        const isCore = Boolean(col.isCore || col.slot === 'component');
        const bg = col.color || PALETTE[(rIdx + cIdx) % PALETTE.length];

        return `
          <div class="ta-lcol-box" style="flex: 1 1 ${flexBasis}; max-width: ${pct}%; background: ${escapeAttr(bg)};">
            <div class="ta-lcol-top">
              <span class="ta-lcol-badge">${isCore ? t('admin.themes_core_badge') : t('admin.themes_slot_badge')} • ${pct}%</span>
              ${(!isCore && cols.length > 1) ? `<button type="button" class="ta-lcol-del" data-del-col="${rIdx}:${cIdx}" title="${escapeAttr(t('admin.themes_del_col'))}">✕</button>` : ''}
            </div>
            <div class="ta-lcol-controls">
              <input type="text" class="ta-lcol-slot-input"
                     data-col-field="slot" data-r="${rIdx}" data-c="${cIdx}"
                     value="${escapeAttr(col.slot)}"
                     ${isCore ? `readonly title="${escapeAttr(t('admin.themes_core_title'))}"` : `placeholder="${escapeAttr(t('admin.themes_slot_ph'))}"`}>
              <input type="number" class="ta-lcol-pct-input"
                     data-col-field="percent" data-r="${rIdx}" data-c="${cIdx}"
                     value="${pct}" min="5" max="100" title="${escapeAttr(t('admin.themes_width_pct'))}">
              <input type="color" class="ta-lcol-color-input"
                     data-col-field="color" data-r="${rIdx}" data-c="${cIdx}"
                     value="${escapeAttr(bg)}" title="${escapeAttr(t('admin.themes_slot_color'))}">
            </div>
          </div>
        `;
      }).join('');

      return `
        <div class="ta-lrow-card" data-row-idx="${rIdx}">
          <div class="ta-lrow-head">
            <div class="ta-lrow-title-group">
              <input type="text" class="ta-lrow-input-title" data-row-field="title" data-r="${rIdx}" value="${escapeAttr(row.title)}" placeholder="${escapeAttr(t('admin.themes_section_title_ph'))}">
              <input type="text" class="ta-lrow-input-id" data-row-field="id" data-r="${rIdx}" value="${escapeAttr(row.id)}" placeholder="${escapeAttr(t('admin.themes_section_id_ph'))}">
              <select class="ta-lrow-zone-select" data-row-field="zone" data-r="${rIdx}" ${isMainRow ? 'disabled' : ''}>
                <option value="header" ${row.zone === 'header' ? 'selected' : ''}>${t('admin.themes_zone_header')}</option>
                <option value="before_main" ${row.zone === 'before_main' ? 'selected' : ''}>${t('admin.themes_zone_before_main')}</option>
                <option value="main" ${row.zone === 'main' ? 'selected' : ''}>${t('admin.themes_zone_main')}</option>
                <option value="after_main" ${row.zone === 'after_main' ? 'selected' : ''}>${t('admin.themes_zone_after_main')}</option>
                <option value="footer" ${row.zone === 'footer' ? 'selected' : ''}>${t('admin.themes_zone_footer')}</option>
              </select>
              <span class="ta-badge ${sumOk ? 'ta-badge-success' : 'ta-badge-warning'}">${t('admin.themes_sum_pct', { pct: sumPct })}</span>
            </div>

            <div class="ta-lrow-presets">
              ${!isMainRow ? `
                <button type="button" class="ta-preset-btn" data-preset="${rIdx}:100">100%</button>
                <button type="button" class="ta-preset-btn" data-preset="${rIdx}:50,50">50/50</button>
                <button type="button" class="ta-preset-btn" data-preset="${rIdx}:35,65">35/65</button>
                <button type="button" class="ta-preset-btn" data-preset="${rIdx}:65,35">65/35</button>
                <button type="button" class="ta-preset-btn" data-preset="${rIdx}:25,50,25">25/50/25</button>
                <button type="button" class="ta-preset-btn" data-preset="${rIdx}:33,33,34">33/33/34</button>
              ` : `
                <button type="button" class="ta-preset-btn" data-main-preset="${rIdx}:18,60,22">${t('admin.themes_preset_3col')}</button>
                <button type="button" class="ta-preset-btn" data-main-preset="${rIdx}:22,78,0">${t('admin.themes_preset_left')}</button>
                <button type="button" class="ta-preset-btn" data-main-preset="${rIdx}:0,75,25">${t('admin.themes_preset_right')}</button>
                <button type="button" class="ta-preset-btn" data-main-preset="${rIdx}:0,100,0">${t('admin.themes_preset_center')}</button>
              `}
              <button type="button" class="ta-preset-btn" data-add-col="${rIdx}">${t('admin.themes_btn_add_col')}</button>
              <button type="button" class="ta-preset-btn" data-move-row="${rIdx}:-1" title="${escapeAttr(t('admin.themes_move_up'))}">↑</button>
              <button type="button" class="ta-preset-btn" data-move-row="${rIdx}:1" title="${escapeAttr(t('admin.themes_move_down'))}">↓</button>
              ${!isMainRow ? `<button type="button" class="ta-preset-btn" style="color:#dc2626;" data-del-row="${rIdx}" title="${escapeAttr(t('admin.themes_del_row'))}">🗑</button>` : ''}
            </div>
          </div>

          <div class="ta-lrow-cols">${colsHtml}</div>
        </div>
      `;
    }).join('');
  }

  document.addEventListener('input', (e) => {
    if (e.target.dataset.colField === 'color') {
      const r = Number(e.target.dataset.r);
      const c = Number(e.target.dataset.c);
      const col = currentThemeConfig.layoutRows[r]?.columns?.[c];
      if (!col) return;
      col.color = e.target.value;
      const box = e.target.closest('.ta-lcol-box');
      if (box) box.style.background = e.target.value;
      renderMiniPreview();
    }
  });

  document.addEventListener('change', (e) => {
    const rowField = e.target.dataset.rowField;
    if (rowField !== undefined) {
      const r = Number(e.target.dataset.r);
      const row = currentThemeConfig.layoutRows[r];
      if (!row) return;
      let val = e.target.value.trim();
      if (rowField === 'id') val = val.toLowerCase().replace(/[^a-z0-9_-]+/g, '_') || 'section_' + (r + 1);
      row[rowField] = val;
      renderLayoutCanvas();
      return;
    }

    const colField = e.target.dataset.colField;
    if (colField !== undefined) {
      const r = Number(e.target.dataset.r);
      const c = Number(e.target.dataset.c);
      const col = currentThemeConfig.layoutRows[r]?.columns?.[c];
      if (!col) return;

      if (colField === 'percent') {
        col.percent = Math.max(5, Math.min(100, Number(e.target.value) || 0));
      } else if (colField === 'slot') {
        col.slot = e.target.value.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_') || 'slot_' + (c + 1);
      } else {
        col[colField] = e.target.value;
      }
      renderLayoutCanvas();
    }
  });

  const themeSelector = document.getElementById('themeSelector');
  if (themeSelector) {
    themeSelector.addEventListener('change', () => {
      window.location.href = '/admin/themes?theme=' + encodeURIComponent(themeSelector.value);
    });
  }

  document.addEventListener('click', async (e) => {
    if (e.target.closest('#addLayoutRowBtn')) {
      const idx = currentThemeConfig.layoutRows.length + 1;
      const newId = idx === 6 ? 'under_top' : 'section_' + idx;
      const newRow = {
        id: newId,
        title: newId === 'under_top' ? t('admin.themes_row_under_top') : t('admin.themes_row_new', { num: idx }),
        zone: 'before_main',
        columns: [
          { slot: newId, percent: 100, color: PALETTE[idx % PALETTE.length], isCore: false }
        ]
      };
      const mainIdx = currentThemeConfig.layoutRows.findIndex(r => r.zone === 'main');
      if (mainIdx > 0) {
        currentThemeConfig.layoutRows.splice(mainIdx, 0, newRow);
      } else {
        currentThemeConfig.layoutRows.push(newRow);
      }
      renderLayoutCanvas();
      return;
    }

    if (e.target.closest('#resetLayoutRowsBtn')) {
      currentThemeConfig.layoutRows = getDefaultRows();
      renderLayoutCanvas();
      return;
    }

    const presetBtn = e.target.closest('[data-preset]');
    if (presetBtn) {
      const [rStr, pctsStr] = presetBtn.dataset.preset.split(':');
      const r = Number(rStr);
      const pcts = pctsStr.split(',').map(Number);
      const row = currentThemeConfig.layoutRows[r];
      if (!row) return;

      row.columns = pcts.map((pct, i) => {
        const prev = row.columns[i];
        const defaultName = pcts.length === 1 ? row.id : `${row.id}_${i + 1}`;
        return {
          slot: prev ? prev.slot : defaultName,
          percent: pct,
          color: prev ? prev.color : PALETTE[(r + i) % PALETTE.length],
          isCore: false
        };
      });
      renderLayoutCanvas();
      return;
    }

    const mainPresetBtn = e.target.closest('[data-main-preset]');
    if (mainPresetBtn) {
      const [rStr, pctsStr] = mainPresetBtn.dataset.mainPreset.split(':');
      const r = Number(rStr);
      const [leftPct, centerPct, rightPct] = pctsStr.split(',').map(Number);
      const row = currentThemeConfig.layoutRows[r];
      if (!row) return;

      const nextCols = [];
      if (leftPct > 0) nextCols.push({ slot: 'left', percent: leftPct, color: '#059669', isCore: false });
      nextCols.push({ slot: 'component', percent: centerPct, color: '#1e293b', isCore: true });
      if (rightPct > 0) nextCols.push({ slot: 'right', percent: rightPct, color: '#d97706', isCore: false });
      row.columns = nextCols;
      renderLayoutCanvas();
      return;
    }

    const addColBtn = e.target.closest('[data-add-col]');
    if (addColBtn) {
      const r = Number(addColBtn.dataset.addCol);
      const row = currentThemeConfig.layoutRows[r];
      if (!row || row.columns.length >= 6) return;
      const cIdx = row.columns.length + 1;
      row.columns.push({
        slot: `${row.id}_${cIdx}`,
        percent: 20,
        color: PALETTE[(r + cIdx) % PALETTE.length],
        isCore: false
      });
      renderLayoutCanvas();
      return;
    }

    const delColBtn = e.target.closest('[data-del-col]');
    if (delColBtn) {
      const [r, c] = delColBtn.dataset.delCol.split(':').map(Number);
      const row = currentThemeConfig.layoutRows[r];
      if (row && row.columns.length > 1) {
        row.columns.splice(c, 1);
        renderLayoutCanvas();
      }
      return;
    }

    const moveRowBtn = e.target.closest('[data-move-row]');
    if (moveRowBtn) {
      const [r, dir] = moveRowBtn.dataset.moveRow.split(':').map(Number);
      const target = r + dir;
      const rows = currentThemeConfig.layoutRows;
      if (target >= 0 && target < rows.length) {
        const [moved] = rows.splice(r, 1);
        rows.splice(target, 0, moved);
        renderLayoutCanvas();
      }
      return;
    }

    const delRowBtn = e.target.closest('[data-del-row]');
    if (delRowBtn) {
      const r = Number(delRowBtn.dataset.delRow);
      currentThemeConfig.layoutRows.splice(r, 1);
      renderLayoutCanvas();
      return;
    }

  });

  function bootThemesGrid() {
    renderLayoutCanvas();
    if (window.TaarifaApi) {
    window.TaarifaApi.get('/api/v1/themes/' + encodeURIComponent(themeName) + '/file?filePath=theme.json')
      .then(data => {
        if (!data || !data.content) return;
        const parsed = JSON.parse(data.content);
        currentThemeConfig = {
          ...currentThemeConfig,
          ...parsed,
          layoutRows: Array.isArray(parsed.layoutRows) && parsed.layoutRows.length > 0
            ? parsed.layoutRows
            : getDefaultRows()
        };
        for (const [k, v] of Object.entries(currentThemeConfig)) {
          if (k === 'layoutRows') continue;
          const el = document.getElementById('cfg_' + k);
          if (el) el.value = v;
        }
        renderLayoutCanvas();
      })
      .catch(() => {});
    }
  }
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', bootThemesGrid);
  } else {
    bootThemesGrid();
  }

  const gridForm = document.getElementById('gridForm');
  if (gridForm) {
    gridForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const updated = { ...currentThemeConfig, ...Object.fromEntries(fd.entries()) };
      ['containerMaxWidth', 'columnGap', 'baseFontSize'].forEach(k => {
        if (updated[k] !== undefined) updated[k] = Number(updated[k]);
      });
      currentThemeConfig = updated;

      const statusEl = document.getElementById('gridSaveStatus');
      if (statusEl) {
        statusEl.textContent = t('admin.saving');
        statusEl.className = 'status-msg';
      }

      try {
        await window.TaarifaApi.put('/api/v1/themes/' + encodeURIComponent(themeName) + '/file', {
          filePath: 'theme.json',
          content: JSON.stringify(updated, null, 2)
        });
        if (statusEl) {
          statusEl.textContent = t('common.saved');
          statusEl.className = 'status-msg is-success';
        }
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.themes_design_saved'));
      } catch (err) {
        if (statusEl) {
          statusEl.textContent = err.message || t('common.save_error');
          statusEl.className = 'status-msg is-error';
        }
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('common.save_error'));
      }
    });
  }

})();