let audioCtx = null;
let ringtoneTimer = null;

function ensureAudioContext() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, startOffset, duration, volume = 0.16, type = 'sine') {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playAlarmChime() {
  playTone(880, 0.0, 0.16, 0.14, 'triangle');
  playTone(1046.5, 0.18, 0.22, 0.16, 'triangle');
  playTone(1318.5, 0.42, 0.28, 0.14, 'sine');
}

export function startRingtone() {
  stopRingtone();
  const ringBurst = () => {
    playTone(740, 0.0, 0.18, 0.15, 'sine');
    playTone(987.77, 0.2, 0.24, 0.16, 'sine');
    playTone(740, 0.55, 0.18, 0.15, 'sine');
    playTone(987.77, 0.75, 0.24, 0.16, 'sine');
  };
  ringBurst();
  ringtoneTimer = setInterval(ringBurst, 2200);
}

export function stopRingtone() {
  if (ringtoneTimer) {
    clearInterval(ringtoneTimer);
    ringtoneTimer = null;
  }
}

export function speakText(text) {
  if (!('speechSynthesis' in window) || !text) return false;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.98;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeaking() {
  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cleanup errors
    }
  }
}

export function isSpeechRecognitionSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

/**
 * Parses spoken text like:
 * "Amoxicillin 500 mg capsule at 8 30 pm after food"
 */
export function parseSpokenMedicine(transcript) {
  const original = String(transcript || '').trim();
  let working = original;

  // 1. Extract category if spoken
  let category = '';
  const categoryMap = [
    ['tablet', 'Tablet'],
    ['tablets', 'Tablet'],
    ['pill', 'Tablet'],
    ['pills', 'Tablet'],
    ['capsule', 'Capsule'],
    ['capsules', 'Capsule'],
    ['syrup', 'Syrup'],
    ['liquid', 'Syrup'],
    ['injection', 'Injection'],
    ['drops', 'Drops'],
    ['drop', 'Drops'],
    ['inhaler', 'Inhaler'],
  ];
  for (const [keyword, mapped] of categoryMap) {
    const regex = new RegExp(`\\b${keyword}\\b`, 'i');
    if (regex.test(working)) {
      category = mapped;
      working = working.replace(regex, ' ');
      break;
    }
  }

  // 2. Extract time (e.g. "at 8:30 pm", "at 8 30 am", "at 9 pm", "14:00", "at 7 o'clock")
  let time = '';
  const timePatterns = [
    /\b(?:at\s+)?(\d{1,2})[:\s](\d{2})\s*(a\.?m\.?|p\.?m\.?)?\b/i,
    /\b(?:at\s+)?(\d{1,2})\s*(?:o'?clock)?\s*(a\.?m\.?|p\.?m\.?)\b/i,
    /\bat\s+(\d{1,2})\b/i,
  ];
  for (const pattern of timePatterns) {
    const match = working.match(pattern);
    if (match) {
      let hours = Number(match[1]);
      const minutes = match[2] && /^\d{2}$/.test(match[2]) ? Number(match[2]) : 0;
      const meridiem = (match[3] || (match[2] && !/^\d{2}$/.test(match[2]) ? match[2] : '') || '').toLowerCase().replace(/\./g, '');
      if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
        if (meridiem === 'pm' && hours < 12) hours += 12;
        if (meridiem === 'am' && hours === 12) hours = 0;
        time = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
        working = working.replace(match[0], ' ');
        break;
      }
    }
  }

  // 3. Extract notes phrases (e.g. "after food", "before meal", "with water", "before sleep")
  let notes = '';
  const notesMatch = working.match(
    /\b((?:after|before|with)\s+(?:food|meal|meals|breakfast|lunch|dinner|water|milk|sleep|bed)|empty\s+stomach|as\s+directed)\b/i
  );
  if (notesMatch) {
    notes = notesMatch[1].trim();
    working = working.replace(notesMatch[0], ' ');
  }

  // 4. Extract dose expression (e.g. "500 mg", "10 ml", "1", "2")
  let dose = '';
  const doseMatch = working.match(/\b(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|units?|puffs?|drops?))\b/i);
  if (doseMatch) {
    dose = doseMatch[1].replace(/\s+/g, ' ').trim();
    working = working.replace(doseMatch[0], ' ');
  }

  // 5. Clean remaining medicine name
  const name = working
    .replace(/\b(add|medicine|reminder|for|take|daily|every\s+day|please)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);

  return {
    transcript: original,
    name: name || original.slice(0, 60),
    dose: dose.slice(0, 50),
    category,
    time,
    notes: notes.slice(0, 180),
  };
}

export function startVoiceEntry({ onStart, onResult, onError, onEnd }) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    onError?.('Voice input is not supported in this browser. Please use Chrome or Edge.');
    return null;
  }

  const recognition = new Recognition();
  recognition.lang = 'en-US';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => onStart?.();
  recognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || '';
    onResult?.(parseSpokenMedicine(transcript), transcript);
  };
  recognition.onerror = (event) => {
    const reason =
      event.error === 'not-allowed'
        ? 'Microphone permission was denied.'
        : event.error === 'no-speech'
        ? 'No speech was detected. Please try again.'
        : `Voice input error: ${event.error}`;
    onError?.(reason);
  };
  recognition.onend = () => onEnd?.();

  recognition.start();
  return recognition;
}

export function isAudioRecordingSupported() {
  return Boolean(
    navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function' &&
      typeof window.MediaRecorder === 'function'
  );
}

export class AudioMemoRecorder {
  constructor({ onTick, onComplete, onError, maxSeconds = 60 } = {}) {
    this.onTick = onTick;
    this.onComplete = onComplete;
    this.onError = onError;
    this.maxSeconds = maxSeconds;
    this.stream = null;
    this.recorder = null;
    this.chunks = [];
    this.timer = null;
    this.elapsed = 0;
  }

  isRecording() {
    return Boolean(this.recorder && this.recorder.state === 'recording');
  }

  async start() {
    if (!isAudioRecordingSupported()) {
      throw new Error('Audio recording is not supported in this browser.');
    }
    this.cleanup();
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    const preferredTypes = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
      'audio/ogg',
    ];
    const mimeType = preferredTypes.find(
      (type) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(type)
    );

    this.chunks = [];
    this.elapsed = 0;
    this.recorder = mimeType
      ? new MediaRecorder(this.stream, { mimeType })
      : new MediaRecorder(this.stream);

    this.recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    this.recorder.onerror = () => {
      this.cleanup();
      this.onError?.('Audio recording failed.');
    };

    this.recorder.onstop = () => {
      const recordedType = this.recorder?.mimeType || mimeType || 'audio/webm';
      const blob = new Blob(this.chunks, { type: recordedType });
      this.cleanup();
      if (!blob.size) {
        this.onError?.('No audio was captured. Please try again.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          this.onComplete?.(reader.result, this.elapsed);
        } else {
          this.onError?.('Unable to encode recorded audio.');
        }
      };
      reader.readAsDataURL(blob);
    };

    this.recorder.start(250);
    this.onTick?.(0);
    this.timer = setInterval(() => {
      this.elapsed++;
      this.onTick?.(this.elapsed);
      if (this.elapsed >= this.maxSeconds) {
        this.stop();
      }
    }, 1000);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.recorder && this.recorder.state === 'recording') {
      this.recorder.stop();
    } else {
      this.cleanup();
    }
  }

  cancel() {
    if (this.recorder) {
      this.recorder.ondataavailable = null;
      this.recorder.onstop = null;
      this.recorder.onerror = null;
      if (this.recorder.state === 'recording') {
        try {
          this.recorder.stop();
        } catch {
          // ignore
        }
      }
    }
    this.chunks = [];
    this.cleanup();
  }

  cleanup() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
  }
}
