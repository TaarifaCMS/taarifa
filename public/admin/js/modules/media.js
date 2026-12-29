(() => {
  const t = (key, params) => (window.TaarifaI18n ? window.TaarifaI18n.t(key, params) : key);

  const dropZone = document.getElementById('dropZone');
  const multiInput = document.getElementById('mediaMultiInput');

  async function uploadMediaFiles(fileList) {
    if (!fileList || fileList.length === 0) return;
    const progress = document.getElementById('uploadProgress');
    let uploaded = 0;

    for (const file of fileList) {
      if (progress) {
        progress.textContent = t('admin.media_uploading_progress', {
          current: uploaded + 1,
          total: fileList.length,
          name: file.name
        });
      }
      try {
        await window.TaarifaApi.uploadMedia(file);
        uploaded++;
      } catch (err) {
        if (window.TaarifaToast) {
          window.TaarifaToast.error(t('admin.media_err_upload', { name: file.name, message: err.message }));
        }
      }
    }

    if (progress) {
      progress.textContent = t('admin.media_uploaded_count', { count: uploaded });
    }
    if (uploaded > 0) {
      if (window.TaarifaToast) window.TaarifaToast.success(t('admin.media_uploaded_count', { count: uploaded }));
      setTimeout(() => window.location.reload(), 450);
    }
  }

  if (multiInput) {
    multiInput.addEventListener('change', () => uploadMediaFiles(multiInput.files));
  }

  if (dropZone) {
    dropZone.addEventListener('click', () => {
      if (multiInput) multiInput.click();
    });

    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('is-dragover');
    });

    dropZone.addEventListener('dragleave', () => {
      dropZone.classList.remove('is-dragover');
    });

    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('is-dragover');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        uploadMediaFiles(e.dataTransfer.files);
      }
    });
  }

  function copyWithFeedback(text, btn) {
    navigator.clipboard.writeText(text).then(() => {
      const orig = btn.textContent;
      btn.textContent = t('common.done');
      btn.classList.add('ta-btn-success');
      if (window.TaarifaToast) window.TaarifaToast.success(t('admin.media_copied_clipboard'));
      setTimeout(() => {
        btn.textContent = orig;
        btn.classList.remove('ta-btn-success');
      }, 1400);
    });
  }

  document.addEventListener('click', async (e) => {
    const tab = e.target.closest('[data-media-cat]');
    if (tab) {
      const cat = tab.dataset.mediaCat;
      document.querySelectorAll('[data-media-cat]').forEach(b => b.classList.remove('active'));
      tab.classList.add('active');

      document.querySelectorAll('.media-item-card').forEach(card => {
        card.style.display = (cat === 'all' || card.dataset.category === cat) ? 'flex' : 'none';
      });
      return;
    }

    const copyUrlBtn = e.target.closest('[data-copy-url]');
    if (copyUrlBtn) {
      copyWithFeedback(copyUrlBtn.dataset.copyUrl, copyUrlBtn);
      return;
    }

    const copyEmbedBtn = e.target.closest('[data-copy-embed]');
    if (copyEmbedBtn) {
      const cat = copyEmbedBtn.dataset.copyEmbed;
      const url = copyEmbedBtn.dataset.embedUrl;
      const code = cat === 'videos'
        ? `<video src="${url}" controls style="max-width:100%; border-radius:8px;"></video>`
        : `<audio src="${url}" controls style="width:100%;"></audio>`;
      copyWithFeedback(code, copyEmbedBtn);
      return;
    }

    const delBtn = e.target.closest('[data-delete-media]');
    if (delBtn) {
      const filename = delBtn.dataset.deleteMedia;
      const storageGroup = delBtn.dataset.storageGroup;
      const ok = await window.TaarifaModal.confirm(
        t('admin.media_confirm_delete', { name: filename }),
        t('admin.media_delete_title')
      );
      if (!ok) return;

      try {
        await window.TaarifaApi.del(
          '/api/v1/media/' + encodeURIComponent(filename) + '?category=' + encodeURIComponent(storageGroup)
        );
        const card = document.getElementById('media-card-' + storageGroup + '-' + filename);
        if (card) card.remove();
        if (window.TaarifaToast) window.TaarifaToast.success(t('admin.media_deleted_toast'));
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.media_err_delete'));
      }
    }
  });
})();
