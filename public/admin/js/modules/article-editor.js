(() => {
  const t = (key) => (window.TaarifaI18n ? window.TaarifaI18n.t(key) : key);

  const cfgEl = document.getElementById('articleEditorConfig');
  let config = { articleId: '', articleState: 0, lang: 'ru' };
  if (cfgEl) {
    try {
      config = JSON.parse(cfgEl.textContent || '{}');
    } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function detectMediaKind(url, category = '') {
    if (category === 'videos') return 'video';
    if (category === 'audio') return 'audio';
    if (category === 'images' || category === 'vectors') return 'image';

    const ext = String(url || '').split('?')[0].split('.').pop().toLowerCase();
    if (['mp4', 'webm', 'ogg', 'ogv', 'mov', 'avi', 'mkv'].includes(ext)) return 'video';
    if (['mp3', 'wav', 'm4a', 'flac', 'aac'].includes(ext)) return 'audio';
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'avif'].includes(ext)) return 'image';
    return 'file';
  }

  function buildMediaHtml({ url, category, filename, floatClass, caption, captionWidth = 100, captionPos = 'below', shapeMode = 'rect', shapeMargin = 14 }) {
    const safeUrl = escapeHtml(url);
    const safeCaption = escapeHtml(caption);
    const kind = detectMediaKind(url, category);
    const wPct = Math.max(20, Math.min(100, Number(captionWidth) || 100));
    const capStyle = ` style="width:${wPct}%"`;
    const overlayCls = captionPos === 'overlay' ? ' caption-overlay' : '';

    if (kind === 'image') {
      const useContour = shapeMode === 'contour';
      const effectiveFloat = useContour && !floatClass ? 'float-left' : floatClass;
      const contourCls = useContour ? ' has-contour' : '';
      const marginPx = Math.max(0, Math.min(60, Number(shapeMargin) || 14));
      const figStyle = useContour
        ? ` style="shape-outside:url('${safeUrl}');shape-image-threshold:0.5;shape-margin:${marginPx}px"`
        : '';

      return (
        `<figure class="ta-media ${effectiveFloat}${overlayCls}${contourCls}"${figStyle}>` +
          `<img src="${safeUrl}" alt="${safeCaption}">` +
          (safeCaption ? `<figcaption${capStyle}>${safeCaption}</figcaption>` : '') +
        `</figure><p><br></p>`
      );
    }

    if (kind === 'video') {
      return (
        `<figure class="ta-media media-video-figure ${floatClass}${overlayCls}">` +
          `<video src="${safeUrl}" controls preload="metadata" style="max-width:100%; border-radius:6px;"></video>` +
          (safeCaption ? `<figcaption${capStyle}>${safeCaption}</figcaption>` : '') +
        `</figure><p><br></p>`
      );
    }

    if (kind === 'audio') {
      return (
        `<figure class="media-audio-figure" style="margin: 14px 0;">` +
          `<audio src="${safeUrl}" controls preload="metadata" style="width: 100%;"></audio>` +
          (safeCaption ? `<figcaption${capStyle}>${safeCaption}</figcaption>` : '') +
        `</figure><p><br></p>`
      );
    }

    const linkText = safeCaption || escapeHtml(filename || url.split('/').pop() || t('editor.download_file_fallback'));
    return (
      `<p><a href="${safeUrl}" class="article-file-link" target="_blank" rel="noopener">📎 ${linkText}</a></p><p><br></p>`
    );
  }

  let joomlaEditor = null;
  let introEditor = null;
  let fullEditor = null;
  let lastFocusedModernEditor = null;
  let currentMode = config.editorMode === 'joomla' ? 'joomla' : 'modern';
  let activeInsertTab = 'upload';
  let libraryLoaded = false;

  function getTargetEditor() {
    if (currentMode === 'modern') {
      const active = window.TaarifaEditor?.getActiveInstance();
      if (active === introEditor || active === fullEditor) return active;
      return lastFocusedModernEditor || introEditor || fullEditor;
    }
    return joomlaEditor;
  }

  function switchEditorMode(nextMode) {
    if (nextMode !== 'joomla' && nextMode !== 'modern') return;
    if (nextMode === currentMode) return;

    if (nextMode === 'modern' && joomlaEditor && introEditor && fullEditor) {
      const { introtext, fulltext } = joomlaEditor.getSplitContents();
      introEditor.setContents(introtext || '<p></p>');
      fullEditor.setContents(fulltext || '');
    } else if (nextMode === 'joomla' && joomlaEditor && introEditor && fullEditor) {
      const intro = introEditor.getContents().trim();
      const full = fullEditor.getContents().trim();
      const combined = full ? `${intro}<hr class="ta-readmore">${full}` : (intro || '<p></p>');
      joomlaEditor.setContents(combined);
    }

    currentMode = nextMode;
    config.editorMode = nextMode;

    document.querySelectorAll('[data-editor-mode-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.editorModeTab === nextMode);
    });
    const joomlaPane = document.getElementById('joomlaEditorPane');
    const modernPane = document.getElementById('modernEditorPane');
    if (joomlaPane) joomlaPane.classList.toggle('ta-hidden', nextMode !== 'joomla');
    if (modernPane) modernPane.classList.toggle('ta-hidden', nextMode !== 'modern');
    document.querySelectorAll('.modern-only-heading').forEach((el) => {
      el.classList.toggle('ta-hidden', nextMode !== 'modern');
    });
  }

  function initTaarifaEditor() {
    if (joomlaEditor || typeof window.TaarifaEditor === 'undefined') return;
    const sharedCallbacks = {
      onOpenMedia() {
        imageModalTarget = 'editor';
        if (!libraryLoaded) loadMediaLibrary();
        if (window.TaarifaModal) window.TaarifaModal.open('imageModal');
      },
      async onOpenPoll() {
        const sel = document.getElementById('articlePollSelect');
        if (sel && sel.options.length <= 1 && window.TaarifaApi) {
          try {
            const polls = await window.TaarifaApi.get('/api/v1/polls');
            const list = Array.isArray(polls) ? polls : (polls.items || polls.polls || []);
            sel.innerHTML = list.length
              ? list.map((p) => `<option value="${Number(p.id)}">#${Number(p.id)} — ${escapeHtml(p.title)}</option>`).join('')
              : `<option value="">${escapeHtml(t('admin.editor_insert_poll_empty'))}</option>`;
          } catch (_) {
            sel.innerHTML = `<option value="">${escapeHtml(t('admin.editor_insert_poll_err'))}</option>`;
          }
        }
        if (window.TaarifaModal) window.TaarifaModal.open('insertPollModal');
      }
    };

    joomlaEditor = window.TaarifaEditor.create('#articleEditorArea', sharedCallbacks);
    introEditor = window.TaarifaEditor.create('#articleIntroEditorArea', {
      ...sharedCallbacks,
      hideReadMore: true,
      minHeight: 220,
      onFocus(inst) { lastFocusedModernEditor = inst; }
    });
    fullEditor = window.TaarifaEditor.create('#articleFullEditorArea', {
      ...sharedCallbacks,
      hideReadMore: true,
      minHeight: 380,
      onFocus(inst) { lastFocusedModernEditor = inst; }
    });
    lastFocusedModernEditor = introEditor;
  }
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initTaarifaEditor);
  } else {
    initTaarifaEditor();
  }

  let cachedMediaFiles = [];
  let activeMediaKindFilter = 'all';

  function renderMediaLibraryPreview() {
    const select = document.getElementById('mediaLibrarySelect');
    const preview = document.getElementById('mediaLibraryPreview');
    if (!select || !preview) return;

    const opt = select.options[select.selectedIndex];
    const url = select.value;
    if (!url) {
      preview.classList.add('ta-hidden');
      preview.innerHTML = '';
      return;
    }

    const cat = opt ? opt.dataset.cat : '';
    const name = opt ? opt.dataset.name : url.split('/').pop();
    const kind = detectMediaKind(url, cat);
    const safeUrl = escapeHtml(url);
    const safeName = escapeHtml(name);

    let mediaEl = `<div style="font-size:13px; font-weight:600; color:#1e293b;">📄 <a href="${safeUrl}" target="_blank" rel="noopener">${safeName}</a></div>`;
    if (kind === 'image') {
      mediaEl = `<img src="${safeUrl}" alt="${safeName}" style="max-width:100%; max-height:145px; border-radius:6px; object-fit:contain; display:block; margin:0 auto 6px;">` +
                `<div style="font-size:12px; color:#475569;">${safeName}</div>`;
    } else if (kind === 'video') {
      mediaEl = `<video src="${safeUrl}" controls preload="metadata" style="max-width:100%; max-height:145px; border-radius:6px; display:block; margin:0 auto 6px;"></video>` +
                `<div style="font-size:12px; color:#475569;">${safeName}</div>`;
    } else if (kind === 'audio') {
      mediaEl = `<audio src="${safeUrl}" controls preload="metadata" style="width:100%; margin-bottom:6px;"></audio>` +
                `<div style="font-size:12px; color:#475569;">${safeName}</div>`;
    }

    preview.innerHTML = mediaEl;
    preview.classList.remove('ta-hidden');
  }

  function renderMediaLibraryOptions() {
    const select = document.getElementById('mediaLibrarySelect');
    if (!select) return;

    const filtered = activeMediaKindFilter === 'all'
      ? cachedMediaFiles
      : cachedMediaFiles.filter((f) => detectMediaKind(f.url, f.category) === activeMediaKindFilter);

    if (filtered.length === 0) {
      select.innerHTML = '<option value="">' + escapeHtml(t('editor.media_library_empty')) + '</option>';
      renderMediaLibraryPreview();
      return;
    }

    select.innerHTML = '<option value="">' + escapeHtml(t('editor.media_library_select_ph')) + '</option>' +
      filtered.map((f) => {
        const label = `[${f.category}] ${f.filename}`;
        return `<option value="${escapeHtml(f.url)}" data-cat="${escapeHtml(f.category)}" data-name="${escapeHtml(f.filename)}">${escapeHtml(label)}</option>`;
      }).join('');
    syncCustomMediaMenu(filtered);
    renderMediaLibraryPreview();
  }

  document.getElementById('mediaLibrarySelect')?.addEventListener('change', renderMediaLibraryPreview);

  function previewMediaItem(url, cat, name) {
    const preview = document.getElementById('mediaLibraryPreview');
    if (!preview) return;
    if (!url) {
      preview.classList.add('ta-hidden');
      preview.innerHTML = '';
      return;
    }
    const kind = detectMediaKind(url, cat);
    const safeUrl = escapeHtml(url);
    const safeName = escapeHtml(name || url.split('/').pop());

    let mediaEl = `<div style="font-size:13px; font-weight:600; color:#1e293b;">📄 <a href="${safeUrl}" target="_blank" rel="noopener">${safeName}</a></div>`;
    if (kind === 'image') {
      mediaEl = `<img src="${safeUrl}" alt="${safeName}" style="max-width:100%; max-height:145px; border-radius:6px; object-fit:contain; display:block; margin:0 auto 6px;">` +
                `<div style="font-size:12px; color:#475569;">${safeName}</div>`;
    } else if (kind === 'video') {
      mediaEl = `<video src="${safeUrl}" controls preload="metadata" style="max-width:100%; max-height:145px; border-radius:6px; display:block; margin:0 auto 6px;"></video>` +
                `<div style="font-size:12px; color:#475569;">${safeName}</div>`;
    } else if (kind === 'audio') {
      mediaEl = `<audio src="${safeUrl}" controls preload="metadata" style="width:100%; margin-bottom:6px;"></audio>` +
                `<div style="font-size:12px; color:#475569;">${safeName}</div>`;
    }
    preview.innerHTML = mediaEl;
    preview.classList.remove('ta-hidden');
  }

  function syncCustomMediaMenu(filtered) {
    const menu = document.getElementById('mediaLibraryMenu');
    const triggerText = document.getElementById('mediaLibraryTriggerText');
    const select = document.getElementById('mediaLibrarySelect');
    if (!menu || !triggerText || !select) return;

    if (!filtered || filtered.length === 0) {
      triggerText.textContent = t('editor.media_library_empty');
      menu.innerHTML = `<div style="padding:8px 12px; font-size:13px; color:#64748b;">${escapeHtml(t('editor.media_library_empty'))}</div>`;
      return;
    }

    triggerText.textContent = t('editor.media_library_select_ph');
    menu.innerHTML = filtered.map((f, idx) => {
      const label = `[${f.category}] ${f.filename}`;
      return `<div data-media-opt-idx="${idx}" data-url="${escapeHtml(f.url)}" data-cat="${escapeHtml(f.category)}" data-name="${escapeHtml(f.filename)}" style="padding:7px 12px; font-size:13px; cursor:pointer; border-bottom:1px solid #f1f5f9; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(label)}</div>`;
    }).join('');
  }

  document.getElementById('mediaLibraryTrigger')?.addEventListener('click', (e) => {
    e.stopPropagation();
    document.getElementById('mediaLibraryMenu')?.classList.toggle('ta-hidden');
  });

  document.getElementById('mediaLibraryMenu')?.addEventListener('mouseover', (e) => {
    const item = e.target.closest('[data-media-opt-idx]');
    if (!item) return;
    document.querySelectorAll('#mediaLibraryMenu [data-media-opt-idx]').forEach((el) => {
      el.style.background = el === item ? '#eff6ff' : '#fff';
    });
    previewMediaItem(item.dataset.url, item.dataset.cat, item.dataset.name);
  });

  document.getElementById('mediaLibraryMenu')?.addEventListener('click', (e) => {
    const item = e.target.closest('[data-media-opt-idx]');
    if (!item) return;
    const select = document.getElementById('mediaLibrarySelect');
    const triggerText = document.getElementById('mediaLibraryTriggerText');
    const menu = document.getElementById('mediaLibraryMenu');
    if (select) {
      select.value = item.dataset.url;
      select.dispatchEvent(new Event('change'));
    }
    if (triggerText) triggerText.textContent = item.textContent;
    if (menu) menu.classList.add('ta-hidden');
    previewMediaItem(item.dataset.url, item.dataset.cat, item.dataset.name);
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#mediaLibraryDropdown')) {
      document.getElementById('mediaLibraryMenu')?.classList.add('ta-hidden');
    }
  });


  document.addEventListener('click', (e) => {
    const filterBtn = e.target.closest('[data-media-kind-filter]');
    if (!filterBtn) return;
    activeMediaKindFilter = filterBtn.dataset.mediaKindFilter || 'all';
    document.querySelectorAll('[data-media-kind-filter]').forEach((btn) => {
      const isActive = btn === filterBtn;
      btn.classList.toggle('ta-btn-primary', isActive);
      btn.classList.toggle('ta-btn-secondary', !isActive);
    });
    renderMediaLibraryOptions();
  });

  async function loadMediaLibrary() {
    const select = document.getElementById('mediaLibrarySelect');
    if (!select || !window.TaarifaApi) return;
    try {
      const files = await window.TaarifaApi.get('/api/v1/media');
      if (!Array.isArray(files) || files.length === 0) {
        cachedMediaFiles = [];
        select.innerHTML = '<option value="">' + escapeHtml(t('editor.media_library_empty')) + '</option>';
        renderMediaLibraryPreview();
        return;
      }
      cachedMediaFiles = files;
      renderMediaLibraryOptions();
      libraryLoaded = true;
    } catch (_) {
      select.innerHTML = '<option value="">' + escapeHtml(t('editor.media_library_err')) + '</option>';
    }
  }

  document.addEventListener('click', (e) => {
    const modeTab = e.target.closest('[data-editor-mode-tab]');
    if (modeTab) {
      switchEditorMode(modeTab.dataset.editorModeTab);
      return;
    }

    const tabBtn = e.target.closest('[data-media-insert-tab]');
    if (tabBtn) {
      activeInsertTab = tabBtn.dataset.mediaInsertTab;
      document.querySelectorAll('[data-media-insert-tab]').forEach(b => {
        b.classList.toggle('active', b === tabBtn);
      });
      const uploadPane = document.getElementById('mediaTabUpload');
      const libPane = document.getElementById('mediaTabLibrary');
      if (uploadPane) uploadPane.classList.toggle('ta-hidden', activeInsertTab !== 'upload');
      if (libPane) libPane.classList.toggle('ta-hidden', activeInsertTab !== 'library');
      if (activeInsertTab === 'library' && !libraryLoaded) {
        loadMediaLibrary();
      }
      return;
    }

  });

  const confirmInsertPollBtn = document.getElementById('confirmInsertPollBtn');
  if (confirmInsertPollBtn) {
    confirmInsertPollBtn.addEventListener('click', () => {
      const sel = document.getElementById('articlePollSelect');
      if (!sel || !sel.value) {
        if (window.TaarifaToast) window.TaarifaToast.error(t('admin.editor_insert_poll_required'));
        return;
      }
      const targetEd = getTargetEditor();
      if (targetEd) {
        targetEd.insertHTML(`<p>[[poll:${Number(sel.value)}]]</p><p><br></p>`);
      }
      if (window.TaarifaModal) window.TaarifaModal.close('insertPollModal');
    });
  }


  // Intro cover and gallery controls (left of the editor in the "2. Intro" block)
  let imageModalTarget = 'editor';
  let galleryList = [];
  const galJsonInput = document.getElementById('introGalleryJsonInput');
  if (galJsonInput) {
    try { galleryList = JSON.parse(galJsonInput.value || '[]'); } catch (_) { galleryList = []; }
  }

  function renderGalleryState(preferredCover = '') {
    galleryList = [...new Set(galleryList.map((u) => String(u || '').trim()).filter(Boolean))];
    const hidden = document.getElementById('introCoverUrlInput');
    const currentCover = (preferredCover && galleryList.includes(preferredCover))
      ? preferredCover
      : (hidden && galleryList.includes(hidden.value) ? hidden.value : (galleryList[0] || ''));

    if (hidden) hidden.value = currentCover;
    if (galJsonInput) galJsonInput.value = JSON.stringify(galleryList);

    const previewBox = document.getElementById('introCoverPreviewBox');
    const previewImg = document.getElementById('introCoverPreviewImg');
    const placeholder = document.getElementById('introCoverPlaceholder');
    const thumbsWrap = document.getElementById('introGalleryThumbs');

    if (previewImg) previewImg.src = currentCover;
    if (previewBox) previewBox.classList.toggle('ta-hidden', !currentCover);
    if (placeholder) placeholder.classList.toggle('ta-hidden', Boolean(currentCover));

    if (thumbsWrap) {
      thumbsWrap.classList.toggle('ta-hidden', galleryList.length === 0);
      thumbsWrap.innerHTML = galleryList.map((u) => {
        const isMain = u === currentCover;
        return `<div data-gal-item="${escapeHtml(u)}" title="${escapeHtml(t('editor.intro_cover_make_main'))}" style="position:relative; width:54px; height:42px; border-radius:6px; overflow:hidden; border:2px solid ${isMain ? '#2563eb' : '#cbd5e1'}; cursor:pointer;">` +
          `<img src="${escapeHtml(u)}" alt="" style="width:100%; height:100%; object-fit:cover; display:block;">` +
          `<button type="button" data-gal-del="${escapeHtml(u)}" style="position:absolute; top:1px; right:1px; width:16px; height:16px; border:none; border-radius:50%; background:rgba(15,23,42,0.75); color:#fff; font-size:10px; line-height:1; cursor:pointer;">✕</button>` +
        `</div>`;
      }).join('');
    }

    const ogInput = document.getElementById('articleOgImageInput');
    if (currentCover && ogInput && !ogInput.value.trim()) {
      ogInput.value = currentCover;
    }
  }

  function setIntroCoverUrl(url) {
    const clean = String(url || '').trim();
    if (!clean) {
      galleryList = [];
      renderGalleryState('');
      return;
    }
    if (!galleryList.includes(clean)) galleryList.push(clean);
    renderGalleryState(clean);
  }

  async function uploadIntroCoverFiles(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length || !window.TaarifaApi) return;
    for (const file of files) {
      try {
        const uploaded = await window.TaarifaApi.uploadMedia(file);
        if (uploaded && uploaded.url) {
          if (!galleryList.includes(uploaded.url)) galleryList.push(uploaded.url);
          libraryLoaded = false;
        }
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('editor.err_upload_file'));
      }
    }
    renderGalleryState();
  }

  const introCoverUploadBtn = document.getElementById('introCoverUploadBtn');
  const introCoverFileInput = document.getElementById('introCoverFileInput');
  const introCoverLibraryBtn = document.getElementById('introCoverLibraryBtn');
  const introCoverDropzone = document.getElementById('introCoverDropzone');
  const introGalleryThumbs = document.getElementById('introGalleryThumbs');

  if (introGalleryThumbs) {
    introGalleryThumbs.addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-gal-del]');
      if (delBtn) {
        e.stopPropagation();
        const targetUrl = delBtn.dataset.galDel;
        galleryList = galleryList.filter((u) => u !== targetUrl);
        renderGalleryState();
        return;
      }
      const item = e.target.closest('[data-gal-item]');
      if (item) {
        renderGalleryState(item.dataset.galItem);
      }
    });
  }

  if (introCoverUploadBtn && introCoverFileInput) {
    introCoverUploadBtn.addEventListener('click', () => introCoverFileInput.click());
    introCoverFileInput.addEventListener('change', () => {
      if (introCoverFileInput.files && introCoverFileInput.files.length) {
        uploadIntroCoverFiles(introCoverFileInput.files);
        introCoverFileInput.value = '';
      }
    });
  }
  if (introCoverLibraryBtn) {
    introCoverLibraryBtn.addEventListener('click', () => {
      imageModalTarget = 'introCover';
      activeInsertTab = 'library';
      document.querySelectorAll('[data-media-insert-tab]').forEach((b) => b.classList.toggle('active', b.dataset.mediaInsertTab === 'library'));
      document.getElementById('mediaTabUpload')?.classList.add('ta-hidden');
      document.getElementById('mediaTabLibrary')?.classList.remove('ta-hidden');
      if (!libraryLoaded) loadMediaLibrary();
      if (window.TaarifaModal) window.TaarifaModal.open('imageModal');
    });
  }
  if (introCoverDropzone) {
    introCoverDropzone.addEventListener('click', () => {
      if (introCoverFileInput) introCoverFileInput.click();
    });
    introCoverDropzone.addEventListener('dragover', (e) => { e.preventDefault(); introCoverDropzone.style.borderColor = '#2563eb'; });
    introCoverDropzone.addEventListener('dragleave', () => { introCoverDropzone.style.borderColor = ''; });
    introCoverDropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      introCoverDropzone.style.borderColor = '';
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        uploadIntroCoverFiles(e.dataTransfer.files);
      }
    });
  }

  const insertImgBtn = document.getElementById('insertImageConfirmBtn');
  if (insertImgBtn) {
    insertImgBtn.addEventListener('click', async () => {
      const allowedFloats = ['float-left', 'float-right', ''];
      const rawFloat = document.getElementById('imgFloatSelect').value;
      const floatClass = allowedFloats.includes(rawFloat) ? rawFloat : '';
      const caption = document.getElementById('imgCaptionInput').value.trim();
      const captionWidth = Number(document.getElementById('imgCaptionWidthInput')?.value || 100);
      const captionPos = document.getElementById('imgCaptionPosSelect')?.value || 'below';
      const shapeMode = document.getElementById('imgShapeModeSelect')?.value || 'rect';
      const shapeMargin = Number(document.getElementById('imgShapeMarginInput')?.value || 14);

      insertImgBtn.disabled = true;
      try {
        let mediaData = null;

        if (activeInsertTab === 'library') {
          const select = document.getElementById('mediaLibrarySelect');
          const opt = select && select.options[select.selectedIndex];
          if (!select || !select.value) {
            if (window.TaarifaToast) window.TaarifaToast.error(t('editor.err_select_library'));
            return;
          }
          mediaData = {
            url: select.value,
            category: opt ? opt.dataset.cat : '',
            filename: opt ? opt.dataset.name : ''
          };
        } else {
          const fileInput = document.getElementById('imgFileInput');
          if (!fileInput || !fileInput.files || !fileInput.files[0]) {
            if (window.TaarifaToast) window.TaarifaToast.error(t('editor.err_select_file'));
            return;
          }
          const origName = fileInput.files[0].name;
          const uploaded = await window.TaarifaApi.uploadMedia(fileInput.files[0]);
          mediaData = {
            url: uploaded.url,
            category: uploaded.category,
            filename: origName
          };
          fileInput.value = '';
          libraryLoaded = false;
        }

        const html = buildMediaHtml({
          ...mediaData,
          floatClass,
          caption,
          captionWidth,
          captionPos,
          shapeMode,
          shapeMargin
        });

        window.TaarifaModal.close('imageModal');
        document.getElementById('imgCaptionInput').value = '';
        if (imageModalTarget === 'introCover') {
          setIntroCoverUrl(mediaData.url);
          imageModalTarget = 'editor';
        } else {
          const targetEd = getTargetEditor();
          if (targetEd) targetEd.insertHTML(html);
        }
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('editor.err_upload_file'));
      } finally {
        insertImgBtn.disabled = false;
      }
    });
  }

  const editorForm = document.getElementById('articleEditorForm') || document.getElementById('editorForm') || document.querySelector('main form') || document.getElementById('articleEditorArea')?.closest('form');

  async function saveArticleRecord(overrideState) {
    const fd = new FormData(editorForm);
    let introtext = '';
    let fulltext = '';
    if (currentMode === 'modern' && introEditor && fullEditor) {
      introtext = introEditor.getContents().trim();
      fulltext = fullEditor.getContents().trim();
    } else if (joomlaEditor) {
      const split = joomlaEditor.getSplitContents();
      introtext = split.introtext;
      fulltext = split.fulltext;
    } else {
      const rawHtml = document.getElementById('articleEditorArea')?.value || '';
      const parts = rawHtml.split(/<hr\b[^>]*>/i);
      introtext = parts[0].trim();
      fulltext = parts.slice(1).join('').trim();
    }

    const payload = {
      title: String(fd.get('title') || '').trim(),
      alias: String(fd.get('alias') || '').trim(),
      created_by_alias: String(fd.get('created_by_alias') || '').trim(),
      catid: Number(fd.get('catid')),
      language: String(fd.get('language') || 'ru').trim() || 'ru',
      issue_id: fd.get('issue_id') ? Number(fd.get('issue_id')) : null,
      publish_up: fd.get('publish_up') ? new Date(String(fd.get('publish_up'))).toISOString() : null,
      publish_down: fd.get('publish_down') ? new Date(String(fd.get('publish_down'))).toISOString() : null,
      featured: fd.get('featured') === '1' ? 1 : 0,
      allow_comments: fd.get('allow_comments') === '1' ? 1 : 0,
      introtext,
      fulltext,
      images: JSON.stringify({ image_intro: String(fd.get('image_intro') || '').trim(), gallery: galleryList }),
      meta_title: String(fd.get('meta_title') || '').trim(),
      meta_description: String(fd.get('meta_description') || '').trim(),
      meta_keywords: String(fd.get('meta_keywords') || '').trim(),
      og_image: String(fd.get('og_image') || '').trim(),
      noindex: fd.get('noindex') === '1',
      state: overrideState !== undefined ? Number(overrideState) : (Number(config.articleState) || 0)
    };

    const url = config.articleId ? '/api/v1/articles/' + config.articleId : '/api/v1/articles';
    const method = config.articleId ? 'PUT' : 'POST';
    const saved = await window.TaarifaApi.request(url, { method, body: payload });
    if (saved && saved.id) {
      config.articleId = saved.id;
    }
    return saved;
  }

  if (window.TaarifaAiTranslate) {
    window.TaarifaAiTranslate.register({
      entityType: 'article',
      getSourceLang() {
        const el = document.getElementById('articleLangSelect');
        return el ? el.value : '';
      },
      async resolveEntityId() {
        const saved = await saveArticleRecord();
        return saved && saved.id ? saved.id : config.articleId;
      },
      onTranslated() {
        if (config.articleId) {
          window.location.href = '/admin/articles/' + config.articleId + '/edit';
        } else {
          window.location.reload();
        }
      }
    });
  }

  window.TaarifaArticleEditor = { getConfig: () => config, saveArticleRecord };
})();