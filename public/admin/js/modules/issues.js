(() => {
  const t = (key) => (window.TaarifaI18n ? window.TaarifaI18n.t(key) : key);

  // Создание нового выпуска
  const createForm = document.getElementById('createIssueForm');
  if (createForm) {
    createForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(createForm);
      const payload = {
        number: String(fd.get('number') || '').trim(),
        period_type: String(fd.get('period_type') || 'weekly'),
        title: String(fd.get('title') || '').trim(),
        published_date: String(fd.get('published_date') || ''),
        is_current: fd.get('is_current') === '1'
      };
      try {
        await window.TaarifaApi.post('/api/v1/issues', payload);
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.issues_err_create'));
      }
    });
  }

  // Открытие модалки редактирования и кнопки действий
  document.addEventListener('click', async (e) => {
    const editBtn = e.target.closest('[data-edit-issue]');
    if (editBtn) {
      const row = editBtn.closest('tr');
      const data = JSON.parse(row.dataset.issue || '{}');
      document.getElementById('editIssueId').value = data.id || '';
      document.getElementById('editIssueNumber').value = data.number || '';
      document.getElementById('editIssuePeriodType').value = data.period_type || 'weekly';
      document.getElementById('editIssueTitle').value = data.title || '';
      document.getElementById('editIssueDate').value = data.published_date || '';
      window.TaarifaModal.open('editIssueModal');
      return;
    }

    const currentBtn = e.target.closest('[data-issue-current]');
    if (currentBtn) {
      const id = currentBtn.dataset.issueCurrent;
      try {
        await window.TaarifaApi.post('/api/v1/issues/' + id + '/current');
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.issues_err_current'));
      }
      return;
    }

    const stateBtn = e.target.closest('[data-issue-state]');
    if (stateBtn) {
      const id = stateBtn.dataset.issueState;
      const state = Number(stateBtn.dataset.nextState);
      try {
        await window.TaarifaApi.patch('/api/v1/issues/' + id + '/state', { state });
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.issues_err_state'));
      }
      return;
    }

    const delBtn = e.target.closest('[data-delete-issue]');
    if (delBtn) {
      const ok = await window.TaarifaModal.confirm(t('admin.issues_confirm_delete'));
      if (!ok) return;
      const id = delBtn.dataset.deleteIssue;
      try {
        await window.TaarifaApi.del('/api/v1/issues/' + id);
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.issues_err_delete'));
      }
      return;
    }

    const toggleBtn = e.target.closest('[data-toggle-issue-module]');
    if (toggleBtn) {
      const enabled = toggleBtn.dataset.toggleIssueModule === 'true';
      try {
        await window.TaarifaApi.post('/api/v1/issues/module-toggle', { enabled });
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.issues_err_toggle'));
      }
    }
  });

  // Сохранение изменений выпуска
  const editForm = document.getElementById('editIssueForm');
  if (editForm) {
    editForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('editIssueId').value;
      const payload = {
        number: document.getElementById('editIssueNumber').value.trim(),
        period_type: document.getElementById('editIssuePeriodType').value,
        title: document.getElementById('editIssueTitle').value.trim(),
        published_date: document.getElementById('editIssueDate').value
      };
      try {
        await window.TaarifaApi.put('/api/v1/issues/' + id, payload);
        window.location.reload();
      } catch (err) {
        if (window.TaarifaToast) window.TaarifaToast.error(err.message || t('admin.issues_err_save'));
      }
    });
  }
})();
