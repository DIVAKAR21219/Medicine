async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const message = (data && data.error) || `Request failed (${response.status})`;
    throw new Error(message);
  }
  return data;
}

export const api = {
  health() {
    return request('/api/health');
  },
  listReminders({ filter = 'all', q = '', date } = {}) {
    const params = new URLSearchParams();
    if (filter) params.set('filter', filter);
    if (q) params.set('q', q);
    if (date) params.set('date', date);
    return request(`/api/reminders?${params.toString()}`);
  },
  createReminder(payload) {
    return request('/api/reminders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateReminder(id, payload) {
    return request(`/api/reminders/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deleteReminder(id) {
    return request(`/api/reminders/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
  logDose(id, { status, date, photoData = '', faceVerified = false, faceConfidence = 0 }) {
    return request(`/api/reminders/${encodeURIComponent(id)}/log`, {
      method: 'POST',
      body: JSON.stringify({ status, date, photoData, faceVerified, faceConfidence }),
    });
  },
  getFaceProfile() {
    return request('/api/face-profile');
  },
  saveFaceProfile(payload) {
    return request('/api/face-profile', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  deleteFaceProfile() {
    return request('/api/face-profile', {
      method: 'DELETE',
    });
  },
  getSettings() {
    return request('/api/settings');
  },
  updateSettings(payload) {
    return request('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
};
