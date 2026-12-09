const STORAGE_KEY = 'smartMedAndroidStore_v1';

function defaultStore() {
  return {
    reminders: [],
    logs: [],
    faceProfile: { enrolled: false },
    settings: {
      caregiverName: '',
      caregiverPhone: '',
      alarmSound: true,
      voiceCallAlerts: true,
      requireFaceForDose: false,
    },
  };
}

function loadStore() {
  let store = defaultStore();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        store.reminders = Array.isArray(parsed.reminders) ? parsed.reminders : [];
        store.logs = Array.isArray(parsed.logs) ? parsed.logs : [];
        store.faceProfile = parsed.faceProfile || { enrolled: false };
        store.settings = { ...store.settings, ...(parsed.settings || {}) };
      }
    } else if (window.AndroidReminderBridge && typeof window.AndroidReminderBridge.getPersistedReminders === 'function') {
      const nativeRaw = window.AndroidReminderBridge.getPersistedReminders();
      const nativeReminders = JSON.parse(nativeRaw || '[]');
      if (Array.isArray(nativeReminders) && nativeReminders.length > 0) {
        store.reminders = nativeReminders;
      }
    }
  } catch {
    store = defaultStore();
  }
  return store;
}

function saveStore(store) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  if (window.AndroidReminderBridge && typeof window.AndroidReminderBridge.syncReminders === 'function') {
    const schedulePayload = store.reminders.map((r) => ({
      id: r.id,
      name: r.name,
      dose: r.dose || '',
      time: r.time,
      startDate: r.startDate,
      endDate: r.endDate || '',
    }));
    window.AndroidReminderBridge.syncReminders(JSON.stringify(schedulePayload));
  }
}

function todayISO() {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function isDueOnDate(reminder, dateIso) {
  return reminder.startDate <= dateIso && (!reminder.endDate || reminder.endDate >= dateIso);
}

function resolveStatus(reminder, dateIso, dueToday, log) {
  if (dueToday) {
    return log ? log.status : 'pending';
  }
  return reminder.startDate > dateIso ? 'upcoming' : 'ended';
}

function buildStats(store, targetDate) {
  const logsById = new Map();
  for (const log of store.logs) {
    if (log.date === targetDate) {
      logsById.set(log.reminderId, log);
    }
  }

  let dueToday = 0;
  let takenToday = 0;
  const uniqueMedicines = new Set();

  for (const r of store.reminders) {
    if (r.name && r.name.trim()) {
      uniqueMedicines.add(r.name.trim().toLowerCase());
    }
    if (isDueOnDate(r, targetDate)) {
      dueToday++;
      const log = logsById.get(r.id);
      if (log && log.status === 'taken') {
        takenToday++;
      }
    }
  }

  return {
    date: targetDate,
    totalReminders: store.reminders.length,
    dueToday,
    takenToday,
    savedMedicines: uniqueMedicines.size,
    adherenceRate: dueToday === 0 ? 100 : Math.round((takenToday * 100) / dueToday),
  };
}

function validateReminderPayload(payload, existing = null) {
  const name = String(payload?.name || '').trim();
  if (!name) throw new Error('Medicine name is required.');
  if (name.length > 60) throw new Error('Medicine name must be 60 characters or fewer.');

  const time = String(payload?.time || '').trim();
  if (!/^\d{2}:\d{2}$/.test(time)) throw new Error('Reminder time must use HH:mm format.');

  const startDate = String(payload?.startDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) throw new Error('Start date must use yyyy-MM-dd format.');

  const endDate = String(payload?.endDate || '').trim();
  if (endDate && (!/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate)) {
    throw new Error('End date must be on or after the start date.');
  }

  const nowIso = new Date().toISOString();
  return {
    id: existing ? existing.id : generateId(),
    name,
    dose: String(payload?.dose || '').trim().slice(0, 50),
    category: String(payload?.category || 'Tablet').trim() || 'Tablet',
    time,
    startDate,
    endDate,
    notes: String(payload?.notes || '').trim().slice(0, 180),
    photoData: payload?.photoData !== undefined ? String(payload.photoData || '') : existing?.photoData || '',
    audioData: payload?.audioData !== undefined ? String(payload.audioData || '') : existing?.audioData || '',
    faceVerified: Boolean(payload?.faceVerified),
    faceConfidence: Number(payload?.faceConfidence || 0),
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };
}

window.__exportAndroidBackup = () => {
  const store = loadStore();
  const payload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      application: 'Smart Medicine Reminder (Android)',
      ...store,
    },
    null,
    2
  );
  if (window.AndroidReminderBridge && typeof window.AndroidReminderBridge.shareBackupJson === 'function') {
    window.AndroidReminderBridge.shareBackupJson(payload);
  }
};

export const api = {
  async health() {
    const store = loadStore();
    saveStore(store);
    return { status: 'ok', mode: 'android-local', totalReminders: store.reminders.length };
  },

  async listReminders({ filter = 'all', q = '', date } = {}) {
    const store = loadStore();
    const targetDate = date || todayISO();
    const query = String(q || '').trim().toLowerCase();
    const logsById = new Map();
    for (const log of store.logs) {
      if (log.date === targetDate) {
        logsById.set(log.reminderId, log);
      }
    }

    const mapped = store.reminders
      .map((r) => {
        const dueToday = isDueOnDate(r, targetDate);
        const log = logsById.get(r.id) || null;
        return {
          ...r,
          dueToday,
          todayStatus: resolveStatus(r, targetDate, dueToday, log),
          ...(log ? { todayLog: log } : {}),
        };
      })
      .filter((r) => {
        if (filter === 'today' && !r.dueToday) return false;
        if (filter === 'pending' && !(r.dueToday && r.todayStatus === 'pending')) return false;
        if (filter === 'taken' && !(r.dueToday && r.todayStatus === 'taken')) return false;
        if (filter === 'upcoming' && r.todayStatus !== 'upcoming') return false;
        if (filter === 'ended' && r.todayStatus !== 'ended') return false;
        if (!query) return true;
        return [r.name, r.dose, r.category, r.notes].some((f) =>
          String(f || '').toLowerCase().includes(query)
        );
      })
      .sort(
        (a, b) =>
          a.time.localeCompare(b.time) ||
          a.startDate.localeCompare(b.startDate) ||
          a.name.localeCompare(b.name)
      );

    return {
      reminders: mapped,
      stats: buildStats(store, targetDate),
    };
  },

  async createReminder(payload) {
    const store = loadStore();
    const created = validateReminderPayload(payload);
    store.reminders.push(created);
    saveStore(store);
    return created;
  },

  async updateReminder(id, payload) {
    const store = loadStore();
    const idx = store.reminders.findIndex((r) => r.id === id);
    if (idx < 0) throw new Error('Reminder not found.');
    const updated = validateReminderPayload(payload, store.reminders[idx]);
    store.reminders[idx] = updated;
    saveStore(store);
    return updated;
  },

  async deleteReminder(id) {
    const store = loadStore();
    store.reminders = store.reminders.filter((r) => r.id !== id);
    store.logs = store.logs.filter((l) => l.reminderId !== id);
    saveStore(store);
    return { deleted: true, id };
  },

  async logDose(id, { status = 'taken', date, photoData = '', faceVerified = false, faceConfidence = 0 }) {
    const store = loadStore();
    const targetDate = date || todayISO();
    const exists = store.reminders.some((r) => r.id === id);
    if (!exists) throw new Error('Reminder not found.');

    store.logs = store.logs.filter((l) => !(l.reminderId === id && l.date === targetDate));
    let log = null;
    if (status !== 'pending') {
      log = {
        id: generateId(),
        reminderId: id,
        date: targetDate,
        status,
        photoData: String(photoData || ''),
        faceVerified: Boolean(faceVerified),
        faceConfidence: Number(faceConfidence || 0),
        loggedAt: new Date().toISOString(),
      };
      store.logs.push(log);
    }
    saveStore(store);
    return { reminderId: id, date: targetDate, status, log };
  },

  async getFaceProfile() {
    return loadStore().faceProfile || { enrolled: false };
  },

  async saveFaceProfile(payload) {
    const store = loadStore();
    store.faceProfile = {
      enrolled: true,
      label: String(payload?.label || 'Primary User').trim() || 'Primary User',
      descriptor: Array.isArray(payload?.descriptor) ? payload.descriptor : [],
      thumbnail: String(payload?.thumbnail || ''),
      updatedAt: new Date().toISOString(),
    };
    saveStore(store);
    return store.faceProfile;
  },

  async deleteFaceProfile() {
    const store = loadStore();
    store.faceProfile = { enrolled: false };
    saveStore(store);
    return store.faceProfile;
  },

  async getSettings() {
    return loadStore().settings;
  },

  async updateSettings(payload) {
    const store = loadStore();
    store.settings = {
      ...store.settings,
      caregiverName: String(payload?.caregiverName || '').trim(),
      caregiverPhone: String(payload?.caregiverPhone || '').trim(),
      alarmSound: Boolean(payload?.alarmSound),
      voiceCallAlerts: Boolean(payload?.voiceCallAlerts),
      requireFaceForDose: Boolean(payload?.requireFaceForDose),
    };
    saveStore(store);
    return store.settings;
  },
};
