(function () {
  if (window.TaarifaMediaPicker) return;

  let overlay = null;
  let currentCallback = null;
  let currentFilter = 'all';
  let cachedFiles = [];

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function t(key, fallback) {
    const parts = key.split('.');
    let cur = window.TAARIFA_I18N || {};
    for (const p of parts) {
      if (cur && typeof cur === 'object' && p in cur) cur = cur[p];
      else return fallback;
    }
    return typeof cur === 'string' ? cur : fallback;
  }

  function ensureModal() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.id = 'taarifa-media-picker-modal';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.6);z-index:9999;display:none;align-items:center;justify-content:center;padding:20px;';
    overlay.innerHTML = `
      <div style="background:#fff;border-radius:12px;width:100%;max-width:860px;max-height:85vh;display:flex;flex-direction:column;box-shadow:0 25px 50px -12px rgba(0,0,0,.25);overflow:hidden;">
        <div style="padding:16px 20px;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <strong style="font-size:16px;color:#0f172a;">🖼️ ${esc(t('admin.media', 'Media Manager'))}</strong>
          <div style="display:flex;align-items:center;gap:8px;">
            <label class="btn btn-primary" style="margin:0;cursor:pointer;font-size:13px;padding:6px 12px;">
              + ${esc(t('admin.media_upload_btn', 'Upload'))}
              <input type="file" id="tmp-upload-input" style="display:none;" accept="image/*,.svg,.ico">
            </label>
            <button type="button" id="tmp-close-btn" class="btn" style="padding:6px 10px;">✕</button>
          </div>
        </div>
        <div style="padding:10px 20px;background:#f8fafc;border-bottom:1px solid #e2e8f0;display:flex;gap:8px;">
          <input type="search" id="tmp-search" placeholder="Search..." style="flex:1;padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;">
        </div>
        <div id="tmp-grid" style="padding:16px 20px;overflow-y:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;flex:1;"></div>
      </div>
    `;
    document.body.appendChild(overlay);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });
    overlay.querySelector('#tmp-close-btn').addEventListener('click', close);
    overlay.querySelector('#tmp-search').addEventListener('input', renderGrid);
    overlay.querySelector('#tmp-upload-input').addEventListener('change', handleUpload);
  }

  async function handleUpload(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch('/admin/upload-media', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || 'Upload failed');
      await loadFiles();
      if (data.url && typeof currentCallback === 'function') {
        currentCallback(data.url);
        close();
      }
    } catch (err) {
      alert(err.message);
    } finally {
      e.target.value = '';
    }
  }

  function renderGrid() {
    const grid = overlay.querySelector('#tmp-grid');
    const q = overlay.querySelector('#tmp-search').value.trim().toLowerCase();
    const list = cachedFiles.filter((f) => {
      if (currentFilter === 'images' && !['images', 'vectors'].includes(f.category)) return false;
      if (q && !f.filename.toLowerCase().includes(q)) return false;
      return true;
    });

    if (!list.length) {
      grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:#64748b;padding:32px;">No files found</div>`;
      return;
    }

    grid.innerHTML = list.map((f) => {
      const isImg = ['images', 'vectors'].includes(f.category);
      const thumb = isImg
        ? `<img src="${esc(f.url)}" alt="${esc(f.filename)}" style="width:100%;height:100px;object-fit:contain;background:#f1f5f9;border-radius:6px;">`
        : `<div style="width:100%;height:100px;display:flex;align-items:center;justify-content:center;background:#f1f5f9;border-radius:6px;font-weight:700;color:#475569;">${esc(f.ext)}</div>`;
      return `
        <button type="button" data-url="${esc(f.url)}" style="border:1px solid #e2e8f0;border-radius:8px;padding:8px;background:#fff;cursor:pointer;text-align:left;display:flex;flex-direction:column;gap:6px;">
          ${thumb}
          <span style="font-size:12px;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;width:100%;" title="${esc(f.filename)}">${esc(f.filename)}</span>
          <span style="font-size:11px;color:#64748b;">${esc(f.sizeFormatted)}</span>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('button[data-url]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const url = btn.getAttribute('data-url');
        if (typeof currentCallback === 'function') currentCallback(url);
        close();
      });
    });
  }

  async function loadFiles() {
    const grid = overlay.querySelector('#tmp-grid');
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:#64748b;padding:32px;">Loading...</div>`;
    try {
      const res = await fetch('/api/v1/media');
      cachedFiles = res.ok ? await res.json() : [];
    } catch {
      cachedFiles = [];
    }
    renderGrid();
  }

  function open({ filter = 'all', onSelect } = {}) {
    ensureModal();
    currentFilter = filter;
    currentCallback = onSelect || null;
    overlay.querySelector('#tmp-search').value = '';
    overlay.style.display = 'flex';
    loadFiles();
  }

  function close() {
    if (overlay) overlay.style.display = 'none';
  }

  window.TaarifaMediaPicker = { open, close };
})();
