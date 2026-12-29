(() => {
  async function parseResponse(res) {
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : {};
    } catch (_) {
      data = { message: text };
    }
    if (!res.ok) {
      const msg = (data && (data.message || data.error)) || ('HTTP ' + res.status);
      const err = new Error(msg);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async function request(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    const fetchOpts = { ...options, headers };

    if (fetchOpts.body && !(fetchOpts.body instanceof FormData) && typeof fetchOpts.body === 'object') {
      headers['Content-Type'] = 'application/json';
      fetchOpts.body = JSON.stringify(fetchOpts.body);
    }

    const res = await fetch(url, fetchOpts);
    return parseResponse(res);
  }

  async function uploadFile(url, fieldName, file, extraFields = {}) {
    const fd = new FormData();
    fd.append(fieldName, file);
    for (const [k, v] of Object.entries(extraFields)) {
      fd.append(k, v);
    }
    return request(url, { method: 'POST', body: fd });
  }

  window.TaarifaApi = {
    request,
    get: (url) => request(url, { method: 'GET' }),
    post: (url, body) => request(url, { method: 'POST', body }),
    put: (url, body) => request(url, { method: 'PUT', body }),
    patch: (url, body) => request(url, { method: 'PATCH', body }),
    del: (url) => request(url, { method: 'DELETE' }),
    uploadFormData: (url, formData) => request(url, { method: 'POST', body: formData }),
    uploadImage: (file) => uploadFile('/admin/upload-image', 'image', file),
    uploadMedia: (file) => uploadFile('/admin/upload-media', 'file', file)
  };
})();
