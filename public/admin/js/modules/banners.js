(() => {
  const t = (key) => (window.TaarifaI18n ? window.TaarifaI18n.t(key) : key);

  const typeSelect = document.getElementById('bannerTypeSelect');
  if (typeSelect) {
    typeSelect.addEventListener('change', () => {
      const isImage = typeSelect.value === 'image';
      document.getElementById('imageFields').style.display = isImage ? 'grid' : 'none';
      document.getElementById('htmlFields').style.display = isImage ? 'none' : 'block';
    });
  }

  async function resolveUploadedImage(fileInput, currentUrl) {
    if (fileInput && fileInput.files && fileInput.files[0]) {
      const uploaded = await window.TaarifaApi.uploadImage(fileInput.files[0]);
      if (uploaded && uploaded.url) return uploaded.url;
    }
    return currentUrl || '';
  }

  const bannerForm = document.getElementById('bannerForm');
  if (bannerForm) {
    bannerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const statusEl = document.getElementById('bannerStatus');
      if (statusEl) {
        statusEl.textContent = '';
        statusEl.className = 'status-msg';
      }

      try {
        const fd = new FormData(bannerForm);
        const imageUrl = await resolveUploadedImage(
          document.getElementById('bannerFileInput'),
          fd.get('image_url')
        );

        const payload = {
          name: fd.get('name'),
          position: fd.get('position'),
          banner_type: fd.get('banner_type'),
          image_url: imageUrl,
          click_url: fd.get('click_url') || '#',
          custom_html: fd.get('custom_html') || '',
          max_width: Number(fd.get('max_width')) || 0,
          max_height: Number(fd.get('max_height')) || 0,
          ordering: Number(fd.get('ordering')) || 0,
          state: 1
        };

        await window.TaarifaApi.post('/api/v1/banners', payload);
        window.location.reload();
      } catch (err) {
        if (statusEl) {
          statusEl.textContent = err.message || t('admin.ban_err_create');
          statusEl.className = 'status-msg is-error';
        }
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.ban_err_create'));
      }
    });
  }

  const editForm = document.getElementById('editBannerForm');
  if (editForm) {
    editForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('ebId').value;

      try {
        const imageUrl = await resolveUploadedImage(
          document.getElementById('ebFile'),
          document.getElementById('ebImgUrl').value
        );

        const payload = {
          name: document.getElementById('ebName').value,
          position: document.getElementById('ebPos').value,
          banner_type: document.getElementById('ebType').value,
          image_url: imageUrl,
          click_url: document.getElementById('ebClickUrl').value || '#',
          custom_html: document.getElementById('ebHtml').value || '',
          max_width: Number(document.getElementById('ebMaxW').value) || 0,
          max_height: Number(document.getElementById('ebMaxH').value) || 0,
          ordering: Number(document.getElementById('ebOrder').value) || 0,
          state: Number(document.getElementById('ebState').value)
        };

        await window.TaarifaApi.put('/api/v1/banners/' + id, payload);
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.ban_err_save'));
      }
    });
  }

  document.addEventListener('click', async (e) => {
    const editBtn = e.target.closest('[data-edit-banner]');
    if (editBtn) {
      const row = editBtn.closest('tr[data-banner]');
      const b = JSON.parse(row.dataset.banner || '{}');
      document.getElementById('ebId').value = b.id;
      document.getElementById('ebState').value = b.state;
      document.getElementById('ebName').value = b.name || '';
      document.getElementById('ebPos').value = b.position === 'top' ? 'center_top' : b.position;
      document.getElementById('ebType').value = b.banner_type || 'image';
      document.getElementById('ebOrder').value = b.ordering || 0;
      document.getElementById('ebMaxW').value = b.max_width || 0;
      document.getElementById('ebMaxH').value = b.max_height || 0;
      document.getElementById('ebImgUrl').value = b.image_url || '';
      document.getElementById('ebClickUrl').value = b.click_url || '#';
      document.getElementById('ebHtml').value = b.custom_html || '';
      document.getElementById('ebFile').value = '';
      window.TaarifaModal.open('editBannerModal');
      return;
    }

    const toggleBtn = e.target.closest('[data-toggle-banner]');
    if (toggleBtn) {
      const id = toggleBtn.dataset.toggleBanner;
      const state = Number(toggleBtn.dataset.nextState);
      try {
        await window.TaarifaApi.patch('/api/v1/banners/' + id, { state });
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.ban_err_status'));
      }
      return;
    }

    const delBtn = e.target.closest('[data-delete-banner]');
    if (delBtn) {
      const id = delBtn.dataset.deleteBanner;
      const ok = await window.TaarifaModal.confirm(t('admin.ban_confirm_delete'), t('admin.ban_delete_title'));
      if (!ok) return;
      try {
        await window.TaarifaApi.del('/api/v1/banners/' + id);
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.ban_err_delete'));
      }
    }
  });
})();
