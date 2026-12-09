import { api } from './api.js';
import {
  AudioMemoRecorder,
  isAudioRecordingSupported,
  isSpeechRecognitionSupported,
  playAlarmChime,
  speakText,
  startRingtone,
  startVoiceEntry,
  stopRingtone,
  stopSpeaking,
} from './audioAlerts.js';
import { FaceMedicineCamera } from './faceRecognition.js';
import {
  escapeHTML,
  formatDate,
  formatTime,
  getCurrentHHMM,
  getTodayISO,
  statusBadgeLabel,
} from './utils.js';

const elements = {
  form: document.getElementById('medicineForm'),
  editingId: document.getElementById('editingId'),
  formTitle: document.getElementById('formTitle'),
  formHeadingIcon: document.getElementById('formHeadingIcon'),
  submitBtn: document.getElementById('submitBtn'),
  cancelEditBtn: document.getElementById('cancelEditBtn'),
  medicineName: document.getElementById('medicineName'),
  dose: document.getElementById('dose'),
  category: document.getElementById('category'),
  time: document.getElementById('time'),
  startDate: document.getElementById('startDate'),
  endDate: document.getElementById('endDate'),
  notes: document.getElementById('notes'),
  formPhotoData: document.getElementById('formPhotoData'),
  formAudioData: document.getElementById('formAudioData'),
  formFaceVerified: document.getElementById('formFaceVerified'),
  formFaceConfidence: document.getElementById('formFaceConfidence'),
  formPhotoPreviewWrap: document.getElementById('formPhotoPreviewWrap'),
  formPhotoPreviewImg: document.getElementById('formPhotoPreviewImg'),
  formPhotoBadge: document.getElementById('formPhotoBadge'),
  clearFormPhotoBtn: document.getElementById('clearFormPhotoBtn'),
  openCameraForFormBtn: document.getElementById('openCameraForFormBtn'),
  recordAudioBtn: document.getElementById('recordAudioBtn'),
  audioRecordTimer: document.getElementById('audioRecordTimer'),
  formAudioPreviewWrap: document.getElementById('formAudioPreviewWrap'),
  formAudioPreview: document.getElementById('formAudioPreview'),
  clearFormAudioBtn: document.getElementById('clearFormAudioBtn'),
  formError: document.getElementById('formError'),
  voiceEntryBtn: document.getElementById('voiceEntryBtn'),
  voiceStatus: document.getElementById('voiceStatus'),
  speakFormBtn: document.getElementById('speakFormBtn'),
  list: document.getElementById('reminderList'),
  search: document.getElementById('searchInput'),
  filter: document.getElementById('filterSelect'),
  dateLabel: document.getElementById('dateLabel'),
  totalCount: document.getElementById('totalCount'),
  todayCount: document.getElementById('todayCount'),
  takenCount: document.getElementById('takenCount'),
  savedCount: document.getElementById('savedCount'),
  adherenceRate: document.getElementById('adherenceRate'),
  serverStatus: document.getElementById('serverStatus'),
  notifyToggleBtn: document.getElementById('notifyToggleBtn'),
  alarmBellBtn: document.getElementById('alarmBellBtn'),
  alarmBadge: document.getElementById('alarmBadge'),
  notificationDrawer: document.getElementById('notificationDrawer'),
  closeDrawerBtn: document.getElementById('closeDrawerBtn'),
  checkNotificationsBtn: document.getElementById('checkNotificationsBtn'),
  testAlarmCallBtn: document.getElementById('testAlarmCallBtn'),
  notificationList: document.getElementById('notificationList'),
  faceProfileBtn: document.getElementById('faceProfileBtn'),
  faceProfileBtnText: document.getElementById('faceProfileBtnText'),
  alertSettingsBtn: document.getElementById('alertSettingsBtn'),
  cameraModal: document.getElementById('cameraModal'),
  closeCameraModalBtn: document.getElementById('closeCameraModalBtn'),
  cancelCameraBtn: document.getElementById('cancelCameraBtn'),
  cameraVideo: document.getElementById('cameraVideo'),
  cameraOverlay: document.getElementById('cameraOverlay'),
  cameraFaceStatus: document.getElementById('cameraFaceStatus'),
  cameraEnrolledInfo: document.getElementById('cameraEnrolledInfo'),
  faceProfileLabel: document.getElementById('faceProfileLabel'),
  enrollFaceBtn: document.getElementById('enrollFaceBtn'),
  deleteFaceBtn: document.getElementById('deleteFaceBtn'),
  capturePhotoBtn: document.getElementById('capturePhotoBtn'),
  alertCallModal: document.getElementById('alertCallModal'),
  alertCallTitle: document.getElementById('alertCallTitle'),
  alertCallBody: document.getElementById('alertCallBody'),
  alertCallPhoto: document.getElementById('alertCallPhoto'),
  alertCallAudio: document.getElementById('alertCallAudio'),
  callAnswerTakeBtn: document.getElementById('callAnswerTakeBtn'),
  callVerifyFaceBtn: document.getElementById('callVerifyFaceBtn'),
  callSnoozeBtn: document.getElementById('callSnoozeBtn'),
  callCaregiverLink: document.getElementById('callCaregiverLink'),
  callDismissBtn: document.getElementById('callDismissBtn'),
  settingsModal: document.getElementById('settingsModal'),
  closeSettingsModalBtn: document.getElementById('closeSettingsModalBtn'),
  settingsForm: document.getElementById('settingsForm'),
  caregiverName: document.getElementById('caregiverName'),
  caregiverPhone: document.getElementById('caregiverPhone'),
  settingAlarmSound: document.getElementById('settingAlarmSound'),
  settingVoiceCall: document.getElementById('settingVoiceCall'),
  settingRequireFace: document.getElementById('settingRequireFace'),
  triggerManualCallBtn: document.getElementById('triggerManualCallBtn'),
  photoViewerModal: document.getElementById('photoViewerModal'),
  closePhotoViewerBtn: document.getElementById('closePhotoViewerBtn'),
  photoViewerImg: document.getElementById('photoViewerImg'),
  photoViewerMeta: document.getElementById('photoViewerMeta'),
  toast: document.getElementById('toast'),
};

const state = {
  allReminders: [],
  reminders: [],
  faceProfile: { enrolled: false },
  settings: {
    caregiverName: '',
    caregiverPhone: '',
    alarmSound: true,
    voiceCallAlerts: true,
    requireFaceForDose: false,
  },
  alertsEnabled: false,
  notifiedToday: new Set(),
  snoozedUntil: new Map(),
  lastNotifiedDate: getTodayISO(),
  toastTimer: null,
  activeCallReminder: null,
  cameraMode: 'form', // 'form' | 'dose' | 'enroll'
  cameraTargetReminderId: null,
  camera: null,
  activeRecognition: null,
  audioRecorder: null,
};

function showToast(message, isError = false) {
  if (!elements.toast) return;
  clearTimeout(state.toastTimer);
  elements.toast.textContent = message;
  elements.toast.className = isError ? 'toast toast-error' : 'toast';
  elements.toast.hidden = false;
  state.toastTimer = setTimeout(() => {
    elements.toast.hidden = true;
  }, 3400);
}

function showFormError(message) {
  elements.formError.textContent = message;
  elements.formError.hidden = !message;
}

function syncDateConstraints() {
  elements.endDate.min = elements.startDate.value || '';
}

function setServerBadge(online) {
  elements.serverStatus.textContent = online ? 'Server Online' : 'Server Offline';
  elements.serverStatus.className = `status-pill ${online ? 'status-online' : 'status-offline'}`;
}

function setFormPhoto(photoData, faceVerified = false, faceConfidence = 0) {
  elements.formPhotoData.value = photoData || '';
  elements.formFaceVerified.value = String(Boolean(faceVerified));
  elements.formFaceConfidence.value = String(faceConfidence || 0);

  if (photoData) {
    elements.formPhotoPreviewImg.src = photoData;
    elements.formPhotoBadge.textContent = faceVerified
      ? `Face Verified (${faceConfidence}%)`
      : state.faceProfile.enrolled
      ? `Live Photo (${faceConfidence}% match)`
      : 'Live Medicine Photo Attached';
    elements.formPhotoBadge.className = `badge ${faceVerified ? 'badge-face' : 'badge-pending'}`;
    elements.formPhotoPreviewWrap.hidden = false;
  } else {
    elements.formPhotoPreviewImg.src = '';
    elements.formPhotoPreviewWrap.hidden = true;
  }
}

function setFormAudio(audioData) {
  elements.formAudioData.value = audioData || '';
  if (audioData) {
    elements.formAudioPreview.src = audioData;
    elements.formAudioPreviewWrap.hidden = false;
  } else {
    elements.formAudioPreview.pause();
    elements.formAudioPreview.removeAttribute('src');
    elements.formAudioPreview.load();
    elements.formAudioPreviewWrap.hidden = true;
  }
}

function formatTimerMMSS(seconds) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function resetFormMode() {
  if (state.audioRecorder && state.audioRecorder.isRecording()) {
    state.audioRecorder.cancel();
    elements.recordAudioBtn.classList.remove('is-recording');
    elements.recordAudioBtn.textContent = '🎙️ Record Audio';
    elements.audioRecordTimer.hidden = true;
  }
  elements.form.reset();
  elements.editingId.value = '';
  elements.formTitle.textContent = 'Add a reminder';
  elements.formHeadingIcon.textContent = '＋';
  elements.submitBtn.textContent = '＋ Save reminder';
  elements.cancelEditBtn.hidden = true;
  elements.startDate.value = getTodayISO();
  elements.category.value = 'Tablet';
  setFormPhoto('', false, 0);
  setFormAudio('');
  syncDateConstraints();
  showFormError('');
}

function populateFormForEdit(reminder) {
  elements.editingId.value = reminder.id;
  elements.medicineName.value = reminder.name;
  elements.dose.value = reminder.dose || '';
  elements.category.value = reminder.category || 'Tablet';
  elements.time.value = reminder.time;
  elements.startDate.value = reminder.startDate;
  elements.endDate.value = reminder.endDate || '';
  elements.notes.value = reminder.notes || '';
  setFormPhoto(reminder.photoData || '', reminder.faceVerified, reminder.faceConfidence);
  setFormAudio(reminder.audioData || '');
  syncDateConstraints();
  showFormError('');

  elements.formTitle.textContent = 'Edit reminder';
  elements.formHeadingIcon.textContent = '✎';
  elements.submitBtn.textContent = 'Save changes';
  elements.cancelEditBtn.hidden = false;
  elements.medicineName.focus();
}

function renderStats(stats) {
  elements.totalCount.textContent = stats.totalReminders ?? 0;
  elements.todayCount.textContent = stats.dueToday ?? 0;
  elements.takenCount.textContent = stats.takenToday ?? 0;
  elements.savedCount.textContent = stats.savedMedicines ?? 0;
  elements.adherenceRate.textContent = `${stats.adherenceRate ?? 100}%`;
}

function renderFaceProfileStatus() {
  const enrolled = Boolean(state.faceProfile && state.faceProfile.enrolled);
  elements.faceProfileBtnText.textContent = enrolled
    ? `Face ID: ${state.faceProfile.label || 'Enrolled'}`
    : 'Face ID: Setup';
  elements.faceProfileBtn.classList.toggle('active', enrolled);
  elements.deleteFaceBtn.hidden = !enrolled;
  elements.cameraEnrolledInfo.textContent = enrolled
    ? `Enrolled profile: ${state.faceProfile.label || 'Primary User'}`
    : 'No face profile enrolled yet. Click "Enroll / Update Face ID" first.';
  if (state.camera) {
    state.camera.setEnrolledProfile(state.faceProfile);
  }
}

function renderSettingsUI() {
  elements.caregiverName.value = state.settings.caregiverName || '';
  elements.caregiverPhone.value = state.settings.caregiverPhone || '';
  elements.settingAlarmSound.checked = Boolean(state.settings.alarmSound);
  elements.settingVoiceCall.checked = Boolean(state.settings.voiceCallAlerts);
  elements.settingRequireFace.checked = Boolean(state.settings.requireFaceForDose);
}

function getNotificationSummary() {
  const nowHHMM = getCurrentHHMM();
  const dueOrOverdue = [];
  const upcomingSoon = [];
  const takenToday = [];

  for (const r of state.allReminders) {
    if (!r.dueToday) continue;
    if (r.todayStatus === 'taken') {
      takenToday.push(r);
    } else if (r.todayStatus === 'pending') {
      if (r.time <= nowHHMM) {
        dueOrOverdue.push(r);
      } else {
        upcomingSoon.push(r);
      }
    }
  }
  return { dueOrOverdue, upcomingSoon, takenToday };
}

function renderNotifications() {
  const { dueOrOverdue, upcomingSoon, takenToday } = getNotificationSummary();
  const activeCount = dueOrOverdue.length;

  elements.alarmBadge.textContent = String(activeCount);
  elements.alarmBadge.hidden = activeCount === 0;
  elements.alarmBellBtn.classList.toggle('has-alerts', activeCount > 0);

  const items = [];
  for (const r of dueOrOverdue) {
    items.push(`
      <div class="notif-item notif-overdue">
        <div class="notif-top">
          <span class="notif-title">🔔 ${escapeHTML(r.name)} (${escapeHTML(formatTime(r.time))})</span>
          <span class="badge badge-pending">Due / Overdue</span>
        </div>
        <div class="notif-meta">${escapeHTML(r.dose || 'Follow prescribed instructions')}</div>
        <div class="notif-actions">
          <button class="action-btn take-btn" type="button" data-action="take" data-id="${escapeHTML(r.id)}">✓ Mark taken</button>
          <button class="action-btn edit-btn" type="button" data-action="verify-take" data-id="${escapeHTML(r.id)}">📷 Face + Med</button>
          <button class="action-btn call-btn" type="button" data-action="call" data-id="${escapeHTML(r.id)}">📞 Alert Call</button>
          <button class="action-btn speak-btn" type="button" data-action="speak" data-id="${escapeHTML(r.id)}">🔊 Speak</button>
        </div>
      </div>`);
  }

  for (const r of upcomingSoon) {
    items.push(`
      <div class="notif-item notif-due">
        <div class="notif-top">
          <span class="notif-title">⏰ ${escapeHTML(r.name)} (${escapeHTML(formatTime(r.time))})</span>
          <span class="badge badge-upcoming">Later today</span>
        </div>
        <div class="notif-meta">${escapeHTML(r.dose || 'Follow prescribed instructions')}</div>
      </div>`);
  }

  for (const r of takenToday) {
    items.push(`
      <div class="notif-item">
        <div class="notif-top">
          <span class="notif-title">✓ ${escapeHTML(r.name)} (${escapeHTML(formatTime(r.time))})</span>
          <span class="badge badge-taken">Taken today</span>
        </div>
        <div class="notif-meta">${escapeHTML(r.dose || 'Follow prescribed instructions')}</div>
      </div>`);
  }

  if (!items.length) {
    elements.notificationList.innerHTML = `
      <div class="empty-state">
        <span aria-hidden="true">🔔</span>
        <h3>No notifications due</h3>
        <p>All caught up! Add a reminder or check back near a scheduled dose time.</p>
      </div>`;
  } else {
    elements.notificationList.innerHTML = items.join('');
  }
}

function renderList(reminders) {
  if (!reminders.length) {
    const hasFilterOrSearch = elements.search.value.trim() || elements.filter.value !== 'all';
    elements.list.innerHTML = `
      <div class="empty-state">
        <span aria-hidden="true">✚</span>
        <h3>${hasFilterOrSearch ? 'No matching reminders' : 'No reminders yet'}</h3>
        <p>${
          hasFilterOrSearch
            ? 'Try another search term or filter option.'
            : 'Add your first prescribed medicine reminder using the form or Speak Medicine.'
        }</p>
      </div>`;
    return;
  }

  const nowHHMM = getCurrentHHMM();
  elements.list.innerHTML = reminders
    .map((r) => {
      const badge = statusBadgeLabel(r.todayStatus);
      const isTaken = r.todayStatus === 'taken';
      const isAlarmActive = r.dueToday && r.todayStatus === 'pending' && r.time <= nowHHMM;
      const logPhoto = r.todayLog && r.todayLog.photoData ? r.todayLog.photoData : '';
      const activePhoto = logPhoto || r.photoData || '';
      const activeFaceVerified = logPhoto ? Boolean(r.todayLog.faceVerified) : Boolean(r.faceVerified);
      const activeConfidence = logPhoto ? r.todayLog.faceConfidence || 0 : r.faceConfidence || 0;

      const doseAction = r.dueToday
        ? isTaken
          ? `<button class="action-btn undo-btn" type="button" data-action="undo" data-id="${escapeHTML(r.id)}">Undo taken</button>`
          : `<button class="action-btn take-btn" type="button" data-action="take" data-id="${escapeHTML(r.id)}">✓ Mark taken</button>
             <button class="action-btn edit-btn" type="button" data-action="verify-take" data-id="${escapeHTML(r.id)}">📷 Face + Med</button>`
        : '';

      return `
        <article class="reminder ${isTaken ? 'is-taken' : ''}">
          <div class="reminder-info">
            <div class="reminder-title-row">
              <span class="med-name">${escapeHTML(r.name)}</span>
              <span class="badge badge-cat">${escapeHTML(r.category || 'Tablet')}</span>
              <span class="badge ${badge.cls}">${escapeHTML(badge.text)}</span>
              ${
                activeFaceVerified
                  ? `<span class="badge badge-face">Face Verified ${activeConfidence}%</span>`
                  : ''
              }
              ${r.audioData ? '<span class="badge badge-cat">🎙️ Voice Note</span>' : ''}
            </div>
            <div class="med-meta">
              ${escapeHTML(r.dose || 'Follow prescribed instructions')} · ${escapeHTML(formatDate(r.startDate))}${
                r.endDate ? ` – ${escapeHTML(formatDate(r.endDate))}` : ''
              }
            </div>
            ${r.notes ? `<div class="med-notes">${escapeHTML(r.notes)}</div>` : ''}
            ${
              r.audioData
                ? `<div class="reminder-audio-wrap">
                    <audio controls preload="metadata" src="${r.audioData}"></audio>
                  </div>`
                : ''
            }
            ${
              activePhoto
                ? `<div class="reminder-thumb-row">
                    <button class="reminder-thumb-btn" type="button" data-action="view-photo" data-id="${escapeHTML(r.id)}" title="View captured live face and medicine photo">
                      <img src="${activePhoto}" alt="Captured live photo for ${escapeHTML(r.name)}">
                    </button>
                    <span class="notif-meta">${logPhoto ? 'Dose verified live photo' : 'Saved medicine & face photo'}</span>
                  </div>`
                : ''
            }
            <div class="reminder-actions">
              ${doseAction}
              <button class="action-btn call-btn" type="button" data-action="call" data-id="${escapeHTML(r.id)}">📞 Alert Call</button>
              <button class="action-btn speak-btn" type="button" data-action="speak" data-id="${escapeHTML(r.id)}">🔊 Speak</button>
              <button class="action-btn edit-btn" type="button" data-action="edit" data-id="${escapeHTML(r.id)}">Edit</button>
              <button class="action-btn delete-btn" type="button" data-action="delete" data-id="${escapeHTML(r.id)}">Remove</button>
            </div>
          </div>
          <div class="med-time-col">
            <div class="med-time">${escapeHTML(formatTime(r.time))}</div>
            ${isAlarmActive ? '<span class="due-alarm-chip">🔔 Alarm Due</span>' : ''}
          </div>
        </article>`;
    })
    .join('');
}

async function refreshData() {
  const now = new Date();
  const todayISO = getTodayISO(now);
  elements.dateLabel.textContent = now.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  try {
    const [filteredData, allData] = await Promise.all([
      api.listReminders({
        filter: elements.filter.value,
        q: elements.search.value.trim(),
        date: todayISO,
      }),
      api.listReminders({ filter: 'all', q: '', date: todayISO }),
    ]);
    state.reminders = filteredData.reminders || [];
    state.allReminders = allData.reminders || [];
    renderStats(filteredData.stats || {});
    renderList(state.reminders);
    renderNotifications();
    setServerBadge(true);
  } catch (err) {
    setServerBadge(false);
    elements.list.innerHTML = `
      <div class="empty-state">
        <span aria-hidden="true">!</span>
        <h3>Unable to reach server</h3>
        <p>${escapeHTML(err.message)}</p>
      </div>`;
  }
}

async function handleSubmit(e) {
  e.preventDefault();
  showFormError('');

  const payload = {
    name: elements.medicineName.value.trim(),
    dose: elements.dose.value.trim(),
    category: elements.category.value,
    time: elements.time.value,
    startDate: elements.startDate.value,
    endDate: elements.endDate.value,
    notes: elements.notes.value.trim(),
    photoData: elements.formPhotoData.value,
    audioData: elements.formAudioData.value,
    faceVerified: elements.formFaceVerified.value === 'true',
    faceConfidence: Number(elements.formFaceConfidence.value || 0),
  };

  if (!payload.name) {
    showFormError('Please enter a medicine name.');
    elements.medicineName.focus();
    return;
  }
  if (!payload.time) {
    showFormError('Please select a reminder time.');
    elements.time.focus();
    return;
  }
  if (!payload.startDate) {
    showFormError('Please select a start date.');
    elements.startDate.focus();
    return;
  }
  if (payload.endDate && payload.endDate < payload.startDate) {
    showFormError('End date must be on or after the start date.');
    elements.endDate.focus();
    return;
  }

  const editingId = elements.editingId.value;
  elements.submitBtn.disabled = true;
  try {
    if (editingId) {
      await api.updateReminder(editingId, payload);
      showToast('Reminder updated.');
    } else {
      await api.createReminder(payload);
      showToast('Reminder saved.');
    }
    resetFormMode();
    await refreshData();
  } catch (err) {
    showFormError(err.message);
  } finally {
    elements.submitBtn.disabled = false;
  }
}

function speakReminder(reminder) {
  if (!reminder) return;
  const text = `Medicine reminder: ${reminder.name}, ${reminder.category || 'Tablet'}. ${
    reminder.dose || 'Follow prescribed instructions'
  }. Scheduled at ${formatTime(reminder.time)}. ${reminder.notes || ''}`;
  const ok = speakText(text);
  if (!ok) {
    showToast('Text-to-speech is not available in this browser.', true);
  }
}

function openAlertCallModal(reminder) {
  const target =
    reminder ||
    state.allReminders.find((r) => r.dueToday && r.todayStatus === 'pending') ||
    state.allReminders[0] || {
      id: '',
      name: 'Scheduled Medicine',
      dose: 'Follow prescribed instructions',
      time: getCurrentHHMM(),
      photoData: '',
    };

  state.activeCallReminder = target;
  elements.alertCallTitle.textContent = `Medicine Alert: ${target.name}`;
  elements.alertCallBody.textContent = `${target.dose || 'Follow prescribed instructions'} · Scheduled at ${formatTime(
    target.time
  )}`;

  if (target.photoData) {
    elements.alertCallPhoto.src = target.photoData;
    elements.alertCallPhoto.hidden = false;
  } else {
    elements.alertCallPhoto.hidden = true;
  }

  if (target.audioData) {
    elements.alertCallAudio.src = target.audioData;
    elements.alertCallAudio.hidden = false;
  } else {
    elements.alertCallAudio.pause();
    elements.alertCallAudio.removeAttribute('src');
    elements.alertCallAudio.hidden = true;
  }

  elements.callAnswerTakeBtn.hidden = !target.id;
  elements.callVerifyFaceBtn.hidden = !target.id;

  const phone = (state.settings.caregiverPhone || '').trim();
  if (phone) {
    elements.callCaregiverLink.href = `tel:${phone.replace(/\s+/g, '')}`;
    elements.callCaregiverLink.textContent = `📞 Call ${state.settings.caregiverName || 'Caregiver'}`;
    elements.callCaregiverLink.hidden = false;
  } else {
    elements.callCaregiverLink.hidden = true;
  }

  elements.alertCallModal.hidden = false;

  if (state.settings.alarmSound) {
    startRingtone();
  }
  speakText(
    `Hello! This is your Smart Medicine Reminder alert call. Please take ${target.name}, ${
      target.dose || 'as prescribed'
    }.`
  );
}

function closeAlertCallModal() {
  stopRingtone();
  stopSpeaking();
  elements.alertCallAudio.pause();
  elements.alertCallAudio.removeAttribute('src');
  elements.alertCallModal.hidden = true;
  state.activeCallReminder = null;
}

async function openCameraModal({ mode, reminderId = null }) {
  state.cameraMode = mode;
  state.cameraTargetReminderId = reminderId;
  elements.cameraModal.hidden = false;
  elements.capturePhotoBtn.textContent =
    mode === 'dose'
      ? '📸 Verify Face & Mark Dose Taken'
      : mode === 'enroll'
      ? '📸 Capture Sample & Close'
      : '📸 Capture Live Photo with Medicine';

  elements.cameraFaceStatus.textContent = 'Starting camera…';
  elements.cameraFaceStatus.className = 'status-pill status-checking';

  if (!state.camera) {
    state.camera = new FaceMedicineCamera({
      videoEl: elements.cameraVideo,
      overlayCanvas: elements.cameraOverlay,
      onStatus: (inspection) => {
        if (!inspection.faceDetected) {
          elements.cameraFaceStatus.textContent = 'Position your face & medicine in frame';
          elements.cameraFaceStatus.className = 'status-pill status-checking';
        } else if (state.faceProfile.enrolled) {
          elements.cameraFaceStatus.textContent = inspection.verified
            ? `Face Verified (${inspection.confidence}%)`
            : `Face Mismatch (${inspection.confidence}%)`;
          elements.cameraFaceStatus.className = `status-pill ${
            inspection.verified ? 'status-online' : 'status-offline'
          }`;
        } else {
          elements.cameraFaceStatus.textContent = 'Face Detected (Ready to Enroll / Capture)';
          elements.cameraFaceStatus.className = 'status-pill status-online';
        }
      },
    });
  }
  state.camera.setEnrolledProfile(state.faceProfile);

  try {
    await state.camera.start();
    renderFaceProfileStatus();
  } catch (err) {
    elements.cameraFaceStatus.textContent = err.message;
    elements.cameraFaceStatus.className = 'status-pill status-offline';
    showToast(err.message, true);
  }
}

function closeCameraModal() {
  if (state.camera) {
    state.camera.stop();
  }
  elements.cameraModal.hidden = true;
}

async function handleEnrollFace() {
  if (!state.camera) return;
  try {
    const snap = await state.camera.captureSnapshot({ maxWidth: 320, quality: 0.72 });
    if (!snap.faceDetected || !snap.descriptor) {
      showToast('Please center your face in the frame with good lighting before enrolling.', true);
      return;
    }
    const label = elements.faceProfileLabel.value.trim() || 'Primary User';
    const saved = await api.saveFaceProfile({
      label,
      descriptor: snap.descriptor,
      thumbnail: snap.photoData,
    });
    state.faceProfile = saved;
    renderFaceProfileStatus();
    showToast(`Face ID enrolled for ${saved.label}.`);
  } catch (err) {
    showToast(err.message, true);
  }
}

async function handleResetFaceProfile() {
  try {
    state.faceProfile = await api.deleteFaceProfile();
    renderFaceProfileStatus();
    showToast('Face ID profile cleared.');
  } catch (err) {
    showToast(err.message, true);
  }
}

async function handleCapturePhoto() {
  if (!state.camera) return;
  try {
    const snap = await state.camera.captureSnapshot();
    if (state.cameraMode === 'dose' && state.cameraTargetReminderId) {
      if (state.settings.requireFaceForDose && state.faceProfile.enrolled && !snap.faceVerified) {
        showToast(
          `Face match was ${snap.faceConfidence}% (needs verification). Please align face and retry.`,
          true
        );
        return;
      }
      await api.logDose(state.cameraTargetReminderId, {
        status: 'taken',
        date: getTodayISO(),
        photoData: snap.photoData,
        faceVerified: snap.faceVerified,
        faceConfidence: snap.faceConfidence,
      });
      closeCameraModal();
      showToast(
        snap.faceVerified
          ? `Dose marked taken with Face Verified (${snap.faceConfidence}%) & live photo.`
          : 'Dose marked taken with live photo.'
      );
      await refreshData();
      return;
    }

    setFormPhoto(snap.photoData, snap.faceVerified, snap.faceConfidence);
    closeCameraModal();
    showToast(
      snap.faceVerified
        ? `Live photo captured (Face Verified ${snap.faceConfidence}%).`
        : 'Live photo with medicine attached to form.'
    );
  } catch (err) {
    showToast(err.message, true);
  }
}

function openPhotoViewer(reminder) {
  const logPhoto = reminder.todayLog && reminder.todayLog.photoData ? reminder.todayLog.photoData : '';
  const src = logPhoto || reminder.photoData;
  if (!src) return;
  const verified = logPhoto ? reminder.todayLog.faceVerified : reminder.faceVerified;
  const confidence = logPhoto ? reminder.todayLog.faceConfidence : reminder.faceConfidence;

  elements.photoViewerTitle.textContent = `${reminder.name} — Live Verification Photo`;
  elements.photoViewerImg.src = src;
  elements.photoViewerMeta.textContent = verified
    ? `Face Verified (${confidence}% confidence) · ${logPhoto ? 'Dose taken proof' : 'Saved prescription photo'}`
    : logPhoto
    ? 'Live dose photo captured'
    : 'Saved medicine & face photo';
  elements.photoViewerModal.hidden = false;
}

async function handleAction(action, id) {
  const reminder =
    state.allReminders.find((r) => r.id === id) || state.reminders.find((r) => r.id === id);
  const todayISO = getTodayISO();

  try {
    if (action === 'edit' && reminder) {
      populateFormForEdit(reminder);
      elements.notificationDrawer.hidden = true;
      return;
    }
    if (action === 'speak' && reminder) {
      speakReminder(reminder);
      return;
    }
    if (action === 'call' && reminder) {
      elements.notificationDrawer.hidden = true;
      openAlertCallModal(reminder);
      return;
    }
    if (action === 'view-photo' && reminder) {
      openPhotoViewer(reminder);
      return;
    }
    if (action === 'verify-take' && reminder) {
      elements.notificationDrawer.hidden = true;
      await openCameraModal({ mode: 'dose', reminderId: id });
      return;
    }
    if (action === 'take') {
      if (state.settings.requireFaceForDose) {
        elements.notificationDrawer.hidden = true;
        await openCameraModal({ mode: 'dose', reminderId: id });
        return;
      }
      await api.logDose(id, { status: 'taken', date: todayISO });
      showToast('Marked as taken for today.');
      await refreshData();
      return;
    }
    if (action === 'undo') {
      await api.logDose(id, { status: 'pending', date: todayISO });
      showToast('Dose status reset to due.');
      await refreshData();
      return;
    }
    if (action === 'delete') {
      await api.deleteReminder(id);
      if (elements.editingId.value === id) {
        resetFormMode();
      }
      showToast('Reminder removed.');
      await refreshData();
    }
  } catch (err) {
    showToast(err.message, true);
  }
}

function handleVoiceEntryClick() {
  if (!isSpeechRecognitionSupported()) {
    showToast('Speech-to-text requires Chrome or Edge on localhost.', true);
    return;
  }
  if (state.activeRecognition) {
    try {
      state.activeRecognition.stop();
    } catch {
      // ignore
    }
    return;
  }

  state.activeRecognition = startVoiceEntry({
    onStart: () => {
      elements.voiceEntryBtn.classList.add('listening');
      elements.voiceEntryBtn.textContent = '⏹ Listening…';
      elements.voiceStatus.textContent =
        'Listening… Speak e.g. "Paracetamol 500 mg tablet at 8:30 pm after food"';
      elements.voiceStatus.hidden = false;
    },
    onResult: (parsed, transcript) => {
      if (parsed.name) elements.medicineName.value = parsed.name;
      if (parsed.dose) elements.dose.value = parsed.dose;
      if (parsed.category) elements.category.value = parsed.category;
      if (parsed.time) elements.time.value = parsed.time;
      if (parsed.notes) elements.notes.value = parsed.notes;

      elements.voiceStatus.textContent = `Heard: "${transcript}"`;
      elements.voiceStatus.hidden = false;
      showToast('Spoken medicine details filled into form.');
    },
    onError: (msg) => {
      elements.voiceStatus.textContent = msg;
      elements.voiceStatus.hidden = false;
      showToast(msg, true);
    },
    onEnd: () => {
      elements.voiceEntryBtn.classList.remove('listening');
      elements.voiceEntryBtn.innerHTML = '<span aria-hidden="true">🎤</span> Speak Medicine';
      state.activeRecognition = null;
    },
  });
}

function toggleNotificationDrawer(forceOpen = null) {
  const shouldOpen = forceOpen !== null ? forceOpen : elements.notificationDrawer.hidden;
  elements.notificationDrawer.hidden = !shouldOpen;
  elements.alarmBellBtn.setAttribute('aria-expanded', String(shouldOpen));
  if (shouldOpen) {
    renderNotifications();
  }
}

function checkNotificationsNow() {
  const { dueOrOverdue, upcomingSoon } = getNotificationSummary();
  renderNotifications();
  if (dueOrOverdue.length > 0) {
    if (state.settings.alarmSound) {
      playAlarmChime();
    }
    if (window.AndroidReminderBridge && typeof window.AndroidReminderBridge.showNotificationNow === 'function') {
      const first = dueOrOverdue[0];
      window.AndroidReminderBridge.showNotificationNow(
        `Medicine Due: ${first.name}`,
        `${dueOrOverdue.length} reminder(s) due or overdue (${first.dose || 'Follow prescribed instructions'}).`
      );
    }
    showToast(`${dueOrOverdue.length} reminder(s) due or overdue right now!`);
  } else if (upcomingSoon.length > 0) {
    showToast(`No immediate alarms. ${upcomingSoon.length} reminder(s) scheduled later today.`);
  } else {
    showToast('All caught up! No pending medicine alarms for today.');
  }
}

async function toggleNotifications() {
  if (window.AndroidReminderBridge) {
    state.alertsEnabled = !state.alertsEnabled;
    elements.notifyToggleBtn.textContent = state.alertsEnabled ? 'Alerts: On' : 'Alerts: Off';
    elements.notifyToggleBtn.classList.toggle('active', state.alertsEnabled);
    if (state.alertsEnabled) {
      playAlarmChime();
      window.AndroidReminderBridge.showNotificationNow(
        'Smart Medicine Reminder',
        'Android local notifications are active for your scheduled medicines.'
      );
      showToast('Android local notifications & alarm chimes enabled.');
    } else {
      showToast('In-app alarm alerts muted (scheduled alarms remain active).');
    }
    return;
  }

  if (!('Notification' in window)) {
    showToast('Browser notifications are not supported here.', true);
    return;
  }
  if (!state.alertsEnabled) {
    const permission =
      Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();
    if (permission !== 'granted') {
      showToast('Notification permission was not granted.', true);
      return;
    }
    state.alertsEnabled = true;
    elements.notifyToggleBtn.textContent = 'Alerts: On';
    elements.notifyToggleBtn.classList.add('active');
    playAlarmChime();
    showToast('Browser alerts & alarm chimes enabled.');
  } else {
    state.alertsEnabled = false;
    elements.notifyToggleBtn.textContent = 'Alerts: Off';
    elements.notifyToggleBtn.classList.remove('active');
    showToast('Browser alerts disabled.');
  }
}

function checkDueSchedules() {
  const today = getTodayISO();
  if (state.lastNotifiedDate !== today) {
    state.notifiedToday.clear();
    state.snoozedUntil.clear();
    state.lastNotifiedDate = today;
  }

  renderNotifications();
  const nowHHMM = getCurrentHHMM();
  const nowMs = Date.now();

  for (const r of state.allReminders) {
    if (!r.dueToday || r.todayStatus !== 'pending') continue;
    const snoozeTarget = state.snoozedUntil.get(r.id) || 0;
    if (snoozeTarget > nowMs) continue;

    const isSnoozedDue = snoozeTarget > 0 && snoozeTarget <= nowMs;
    if ((r.time === nowHHMM && !state.notifiedToday.has(r.id)) || isSnoozedDue) {
      state.notifiedToday.add(r.id);
      state.snoozedUntil.delete(r.id);

      if (state.settings.alarmSound) {
        playAlarmChime();
      }
      if (window.AndroidReminderBridge && typeof window.AndroidReminderBridge.showNotificationNow === 'function') {
        window.AndroidReminderBridge.showNotificationNow(
          `Medicine Reminder: ${r.name}`,
          `${r.dose || 'Follow prescribed instructions'} · Scheduled at ${formatTime(r.time)}`
        );
      } else if (state.alertsEnabled && 'Notification' in window && Notification.permission === 'granted') {
        new Notification(`Medicine Reminder: ${r.name}`, {
          body: `${r.dose || 'Follow prescribed instructions'} · Scheduled at ${formatTime(r.time)}`,
        });
      }
      if (state.settings.voiceCallAlerts && elements.alertCallModal.hidden) {
        openAlertCallModal(r);
      }
    }
  }
}

async function handleSaveSettings(e) {
  e.preventDefault();
  try {
    const saved = await api.updateSettings({
      caregiverName: elements.caregiverName.value.trim(),
      caregiverPhone: elements.caregiverPhone.value.trim(),
      alarmSound: elements.settingAlarmSound.checked,
      voiceCallAlerts: elements.settingVoiceCall.checked,
      requireFaceForDose: elements.settingRequireFace.checked,
    });
    state.settings = saved;
    elements.settingsModal.hidden = true;
    showToast('Alarm & calling settings saved.');
  } catch (err) {
    showToast(err.message, true);
  }
}

async function init() {
  resetFormMode();

  elements.startDate.addEventListener('change', syncDateConstraints);
  elements.form.addEventListener('input', () => showFormError(''));
  elements.form.addEventListener('submit', handleSubmit);
  elements.cancelEditBtn.addEventListener('click', resetFormMode);

  elements.list.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (btn) handleAction(btn.dataset.action, btn.dataset.id);
  });
  elements.notificationList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (btn) handleAction(btn.dataset.action, btn.dataset.id);
  });

  elements.search.addEventListener('input', refreshData);
  elements.filter.addEventListener('change', refreshData);
  elements.notifyToggleBtn.addEventListener('click', toggleNotifications);

  // Voice Entry & Read Aloud
  elements.voiceEntryBtn.addEventListener('click', handleVoiceEntryClick);
  elements.speakFormBtn.addEventListener('click', () => {
    const name = elements.medicineName.value.trim();
    if (!name) {
      showToast('Enter or speak a medicine name first.', true);
      return;
    }
    speakText(
      `${name}, ${elements.category.value}. ${elements.dose.value.trim() || 'Follow prescribed instructions'}. ${
        elements.time.value ? `At ${formatTime(elements.time.value)}` : ''
      }`
    );
  });

  // Notification Bell Drawer
  elements.alarmBellBtn.addEventListener('click', () => toggleNotificationDrawer());
  elements.closeDrawerBtn.addEventListener('click', () => toggleNotificationDrawer(false));
  elements.checkNotificationsBtn.addEventListener('click', checkNotificationsNow);
  elements.testAlarmCallBtn.addEventListener('click', () => {
    toggleNotificationDrawer(false);
    openAlertCallModal(null);
  });

  // Camera & Face ID Modal
  elements.faceProfileBtn.addEventListener('click', () => openCameraModal({ mode: 'enroll' }));
  elements.openCameraForFormBtn.addEventListener('click', () => openCameraModal({ mode: 'form' }));
  elements.clearFormPhotoBtn.addEventListener('click', () => setFormPhoto('', false, 0));

  // Record Audio Note
  elements.recordAudioBtn.addEventListener('click', async () => {
    if (!isAudioRecordingSupported()) {
      showToast('Audio recording is not supported in this browser.', true);
      return;
    }
    if (state.audioRecorder && state.audioRecorder.isRecording()) {
      state.audioRecorder.stop();
      return;
    }
    state.audioRecorder = new AudioMemoRecorder({
      onTick: (seconds) => {
        elements.audioRecordTimer.textContent = formatTimerMMSS(seconds);
        elements.audioRecordTimer.hidden = false;
      },
      onComplete: (audioData, seconds) => {
        elements.recordAudioBtn.classList.remove('is-recording');
        elements.recordAudioBtn.textContent = '🎙️ Record Audio';
        elements.audioRecordTimer.hidden = true;
        setFormAudio(audioData);
        showToast(`Recorded ${formatTimerMMSS(seconds)} audio note.`);
      },
      onError: (msg) => {
        elements.recordAudioBtn.classList.remove('is-recording');
        elements.recordAudioBtn.textContent = '🎙️ Record Audio';
        elements.audioRecordTimer.hidden = true;
        showToast(msg, true);
      },
    });
    try {
      elements.recordAudioBtn.classList.add('is-recording');
      elements.recordAudioBtn.textContent = '⏹ Stop Recording';
      await state.audioRecorder.start();
    } catch (err) {
      elements.recordAudioBtn.classList.remove('is-recording');
      elements.recordAudioBtn.textContent = '🎙️ Record Audio';
      elements.audioRecordTimer.hidden = true;
      showToast(err.message || 'Microphone permission denied.', true);
    }
  });
  elements.clearFormAudioBtn.addEventListener('click', () => {
    setFormAudio('');
    showToast('Recorded audio removed.');
  });
  elements.closeCameraModalBtn.addEventListener('click', closeCameraModal);
  elements.cancelCameraBtn.addEventListener('click', closeCameraModal);
  elements.enrollFaceBtn.addEventListener('click', handleEnrollFace);
  elements.deleteFaceBtn.addEventListener('click', handleResetFaceProfile);
  elements.capturePhotoBtn.addEventListener('click', handleCapturePhoto);

  // Alert Call Modal
  elements.callAnswerTakeBtn.addEventListener('click', async () => {
    const target = state.activeCallReminder;
    closeAlertCallModal();
    if (target && target.id) {
      await handleAction('take', target.id);
    }
  });
  elements.callVerifyFaceBtn.addEventListener('click', async () => {
    const target = state.activeCallReminder;
    closeAlertCallModal();
    if (target && target.id) {
      await openCameraModal({ mode: 'dose', reminderId: target.id });
    }
  });
  elements.callSnoozeBtn.addEventListener('click', () => {
    const target = state.activeCallReminder;
    if (target && target.id) {
      state.snoozedUntil.set(target.id, Date.now() + 5 * 60 * 1000);
    }
    closeAlertCallModal();
    showToast('Alert call snoozed for 5 minutes.');
  });
  elements.callDismissBtn.addEventListener('click', closeAlertCallModal);

  // Settings Modal
  elements.alertSettingsBtn.addEventListener('click', () => {
    renderSettingsUI();
    elements.settingsModal.hidden = false;
  });
  elements.closeSettingsModalBtn.addEventListener('click', () => {
    elements.settingsModal.hidden = true;
  });
  elements.settingsForm.addEventListener('submit', handleSaveSettings);
  elements.triggerManualCallBtn.addEventListener('click', () => {
    elements.settingsModal.hidden = true;
    openAlertCallModal(null);
  });

  // Photo Viewer Modal
  elements.closePhotoViewerBtn.addEventListener('click', () => {
    elements.photoViewerModal.hidden = true;
  });

  // Load initial data from backend
  try {
    const [, faceProfile, settings] = await Promise.all([
      api.health(),
      api.getFaceProfile(),
      api.getSettings(),
    ]);
    state.faceProfile = faceProfile || { enrolled: false };
    state.settings = settings || state.settings;
    renderFaceProfileStatus();
    renderSettingsUI();
    setServerBadge(true);
  } catch {
    setServerBadge(false);
  }

  await refreshData();
  setInterval(checkDueSchedules, 20_000);
}

init();
