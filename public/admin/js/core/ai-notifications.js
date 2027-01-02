(() => {
  const STORAGE_KEY = 'ta_ai_last_notified_job_id';
  const t = (k, p) => (window.TaarifaI18n ? window.TaarifaI18n.t(k, p) : k);

  const TYPE_LABELS = {
    article: 'admin.ai_type_article',
    category: 'admin.ai_type_category',
    menu: 'admin.ai_type_menu',
    poll: 'admin.ai_type_poll',
    seo_article: 'admin.ai_type_article',
    seo_category: 'admin.ai_type_category',
    seo_poll: 'admin.ai_type_poll'
  };

  let lastSeenId = Number(localStorage.getItem(STORAGE_KEY) || 0);
  let initialized = false;

  async function pollCompletedJobs() {
    if (!window.TaarifaApi || !window.TaarifaToast) return;
    try {
      const res = await window.TaarifaApi.get(`/api/v1/ai-translator/jobs?since_id=${lastSeenId}&limit=20`);
      const jobs = Array.isArray(res) ? res : (Array.isArray(res?.jobs) ? res.jobs : []);
      if (jobs.length === 0) {
        initialized = true;
        return;
      }

      const maxId = Math.max(...jobs.map(j => Number(j.id) || 0));
      if (!initialized && lastSeenId === 0) {
        lastSeenId = maxId;
        localStorage.setItem(STORAGE_KEY, String(lastSeenId));
        initialized = true;
        return;
      }

      const fresh = jobs
        .filter(j => Number(j.id) > lastSeenId && (j.status === 'completed' || j.status === 'failed'))
        .sort((a, b) => Number(a.id) - Number(b.id));

      for (const job of fresh) {
        const typeLabel = t(TYPE_LABELS[job.entity_type] || job.entity_type);
        const isSeo = String(job.entity_type || '').startsWith('seo_');
        if (job.status === 'completed') {
          const msg = isSeo
            ? t('admin.ai_seo_job_done', { type: typeLabel, title: job.entity_title || `#${job.entity_id}`, lang: job.target_lang || '' })
            : t('admin.ai_toast_done', { type: typeLabel, title: job.entity_title || `#${job.entity_id}`, lang: job.target_lang || '' });
          window.TaarifaToast.success(msg);
        } else if (job.status === 'failed') {
          window.TaarifaToast.error(
            t('admin.ai_toast_fail', {
              type: typeLabel,
              title: job.entity_title || `#${job.entity_id}`,
              lang: job.target_lang || '',
              error: job.error_message || ''
            })
          );
        }
      }

      if (fresh.length > 0) {
        window.dispatchEvent(new CustomEvent('ta:ai-jobs-updated'));
      }

      if (maxId > lastSeenId) {
        lastSeenId = maxId;
        localStorage.setItem(STORAGE_KEY, String(lastSeenId));
      }
      initialized = true;
    } catch (_) {
      // Ignore network errors during background polling
    }
  }

  setInterval(pollCompletedJobs, 4000);
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', pollCompletedJobs);
  } else {
    pollCompletedJobs();
  }
})();
