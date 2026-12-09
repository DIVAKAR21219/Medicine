/**
 * Browser-native Live Camera, Face Detection, Facial Signature Enrollment &
 * Cosine-Similarity Face Recognition for Medicine Photo Verification.
 */

const ANALYSIS_WIDTH = 160;
const ANALYSIS_HEIGHT = 120;
const GRID_SIZE = 8;
const MATCH_THRESHOLD = 78;

export class FaceMedicineCamera {
  constructor({ videoEl, overlayCanvas, onStatus }) {
    this.videoEl = videoEl;
    this.overlayCanvas = overlayCanvas;
    this.onStatus = onStatus;
    this.stream = null;
    this.loopTimer = null;
    this.analysisCanvas = document.createElement('canvas');
    this.analysisCanvas.width = ANALYSIS_WIDTH;
    this.analysisCanvas.height = ANALYSIS_HEIGHT;
    this.analysisCtx = this.analysisCanvas.getContext('2d', { willReadFrequently: true });
    this.faceDetector =
      typeof window.FaceDetector === 'function'
        ? new window.FaceDetector({ fastMode: true, maxDetectedFaces: 1 })
        : null;
    this.enrolledProfile = null;
    this.lastInspection = {
      faceDetected: false,
      confidence: 0,
      verified: false,
      descriptor: null,
      box: null,
    };
  }

  setEnrolledProfile(profile) {
    this.enrolledProfile =
      profile && profile.enrolled && Array.isArray(profile.descriptor) && profile.descriptor.length
        ? profile
        : null;
  }

  async start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera access is not supported in this browser.');
    }
    this.stop();
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    this.videoEl.srcObject = this.stream;
    await this.videoEl.play();
    this.startLoop();
  }

  stop() {
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
  }

  startLoop() {
    this.loopTimer = setInterval(() => {
      this.inspectCurrentFrame().catch(() => {});
    }, 200);
  }

  async inspectCurrentFrame() {
    if (!this.videoEl || this.videoEl.readyState < 2) {
      return this.lastInspection;
    }

    this.analysisCtx.drawImage(this.videoEl, 0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);
    const frame = this.analysisCtx.getImageData(0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);

    // Default face guide box (upper-center of camera frame)
    let box = {
      x: Math.round(ANALYSIS_WIDTH * 0.25),
      y: Math.round(ANALYSIS_HEIGHT * 0.12),
      width: Math.round(ANALYSIS_WIDTH * 0.5),
      height: Math.round(ANALYSIS_HEIGHT * 0.62),
      fromNativeDetector: false,
    };

    if (this.faceDetector) {
      try {
        const faces = await this.faceDetector.detect(this.analysisCanvas);
        if (faces && faces.length > 0) {
          const b = faces[0].boundingBox;
          box = {
            x: Math.max(0, Math.round(b.x)),
            y: Math.max(0, Math.round(b.y)),
            width: Math.max(20, Math.round(b.width)),
            height: Math.max(20, Math.round(b.height)),
            fromNativeDetector: true,
          };
        }
      } catch {
        // Fall back to guided region analysis
      }
    }

    const analysis = analyzeFaceRegion(frame, box);
    const faceDetected = box.fromNativeDetector || analysis.hasFaceLikePresence;

    let confidence = 0;
    let verified = false;

    if (faceDetected && this.enrolledProfile) {
      const sim = cosineSimilarity(analysis.descriptor, this.enrolledProfile.descriptor);
      // Map cosine similarity [0.45..0.98] -> [0..100]
      confidence = Math.max(0, Math.min(100, Math.round(((sim - 0.42) / 0.54) * 100)));
      verified = confidence >= MATCH_THRESHOLD;
    }

    this.lastInspection = {
      faceDetected,
      confidence,
      verified,
      descriptor: analysis.descriptor,
      box,
    };

    this.drawOverlay(this.lastInspection);
    this.onStatus?.(this.lastInspection);
    return this.lastInspection;
  }

  drawOverlay(inspection) {
    const canvas = this.overlayCanvas;
    if (!canvas || !this.videoEl.videoWidth) return;
    if (canvas.width !== this.videoEl.videoWidth || canvas.height !== this.videoEl.videoHeight) {
      canvas.width = this.videoEl.videoWidth;
      canvas.height = this.videoEl.videoHeight;
    }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const scaleX = canvas.width / ANALYSIS_WIDTH;
    const scaleY = canvas.height / ANALYSIS_HEIGHT;
    const bx = inspection.box.x * scaleX;
    const by = inspection.box.y * scaleY;
    const bw = inspection.box.width * scaleX;
    const bh = inspection.box.height * scaleY;

    // Face guide frame
    const color = !inspection.faceDetected
      ? '#f59f00'
      : this.enrolledProfile
      ? inspection.verified
        ? '#12b886'
        : '#fa5252'
      : '#0c9b8e';

    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(bx, by, bw, bh);
    ctx.setLineDash([]);

    ctx.fillStyle = color;
    ctx.font = '600 13px sans-serif';
    const label = !inspection.faceDetected
      ? 'Align face inside frame'
      : this.enrolledProfile
      ? inspection.verified
        ? `Face Matched (${inspection.confidence}%)`
        : `Face Mismatch (${inspection.confidence}%)`
      : 'Face Detected (Ready to Enroll / Capture)';
    ctx.fillText(label, bx + 6, Math.max(18, by - 8));

    // Medicine hold guide in lower corner
    const medW = Math.round(canvas.width * 0.3);
    const medH = Math.round(canvas.height * 0.24);
    const medX = canvas.width - medW - 14;
    const medY = canvas.height - medH - 14;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.strokeRect(medX, medY, medW, medH);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(23, 43, 77, 0.78)';
    ctx.fillRect(medX, medY - 22, medW, 22);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 11px sans-serif';
    ctx.fillText('Hold medicine here', medX + 8, medY - 7);
  }

  async captureSnapshot({ maxWidth = 560, quality = 0.78 } = {}) {
    if (!this.videoEl || this.videoEl.readyState < 2) {
      throw new Error('Camera feed is not ready yet.');
    }
    const inspection = await this.inspectCurrentFrame();
    const srcW = this.videoEl.videoWidth || 640;
    const srcH = this.videoEl.videoHeight || 480;
    const scale = Math.min(1, maxWidth / srcW);
    const outW = Math.round(srcW * scale);
    const outH = Math.round(srcH * scale);

    const snapCanvas = document.createElement('canvas');
    snapCanvas.width = outW;
    snapCanvas.height = outH;
    const ctx = snapCanvas.getContext('2d');
    ctx.drawImage(this.videoEl, 0, 0, outW, outH);

    // Stamp verification metadata cleanly in bottom-left corner
    const stamp = inspection.verified
      ? `Face Verified ${inspection.confidence}% · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
      : `Live Capture · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    ctx.fillStyle = 'rgba(23, 43, 77, 0.72)';
    ctx.fillRect(10, outH - 28, Math.min(outW - 20, 230), 20);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 11px sans-serif';
    ctx.fillText(stamp, 16, outH - 14);

    const dataUrl = snapCanvas.toDataURL('image/jpeg', quality);
    return {
      photoData: dataUrl,
      faceDetected: inspection.faceDetected,
      faceVerified: inspection.verified,
      faceConfidence: inspection.confidence,
      descriptor: inspection.descriptor,
    };
  }
}

function analyzeFaceRegion(imageData, box) {
  const { data, width, height } = imageData;
  const x0 = Math.max(0, Math.min(width - 2, box.x));
  const y0 = Math.max(0, Math.min(height - 2, box.y));
  const x1 = Math.max(x0 + 2, Math.min(width, box.x + box.width));
  const y1 = Math.max(y0 + 2, Math.min(height, box.y + box.height));
  const bw = x1 - x0;
  const bh = y1 - y0;

  const gridSums = new Float64Array(GRID_SIZE * GRID_SIZE);
  const gridCounts = new Uint32Array(GRID_SIZE * GRID_SIZE);
  const edgeSums = new Float64Array(16);
  const edgeCounts = new Uint32Array(16);

  let skinPixels = 0;
  let totalPixels = 0;
  let lumaSum = 0;
  let lumaSqSum = 0;

  for (let y = y0; y < y1; y++) {
    const gy = Math.min(GRID_SIZE - 1, Math.floor(((y - y0) / bh) * GRID_SIZE));
    const ey = Math.min(3, Math.floor(((y - y0) / bh) * 4));
    for (let x = x0; x < x1; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;

      totalPixels++;
      lumaSum += luma;
      lumaSqSum += luma * luma;

      // Inclusive skin-tone heuristic across lighting conditions
      if (
        r > 55 &&
        g > 35 &&
        b > 20 &&
        r > g &&
        r > b &&
        Math.abs(r - g) > 10 &&
        Math.max(r, g, b) - Math.min(r, g, b) > 12
      ) {
        skinPixels++;
      }

      const gx = Math.min(GRID_SIZE - 1, Math.floor(((x - x0) / bw) * GRID_SIZE));
      const gIndex = gy * GRID_SIZE + gx;
      gridSums[gIndex] += luma;
      gridCounts[gIndex]++;

      if (x + 1 < width && y + 1 < height) {
        const idxR = (y * width + (x + 1)) * 4;
        const idxD = ((y + 1) * width + x) * 4;
        const lumaR = 0.299 * data[idxR] + 0.587 * data[idxR + 1] + 0.114 * data[idxR + 2];
        const lumaD = 0.299 * data[idxD] + 0.587 * data[idxD + 1] + 0.114 * data[idxD + 2];
        const grad = Math.abs(luma - lumaR) + Math.abs(luma - lumaD);
        const ex = Math.min(3, Math.floor(((x - x0) / bw) * 4));
        const eIndex = ey * 4 + ex;
        edgeSums[eIndex] += grad;
        edgeCounts[eIndex]++;
      }
    }
  }

  const meanLuma = totalPixels ? lumaSum / totalPixels : 0;
  const variance = totalPixels ? Math.max(0, lumaSqSum / totalPixels - meanLuma * meanLuma) : 0;
  const stdDev = Math.sqrt(variance);
  const skinRatio = totalPixels ? skinPixels / totalPixels : 0;

  // Must have realistic contrast + lighting + skin presence (prevents blank wall / covered lens)
  const hasFaceLikePresence = meanLuma > 25 && meanLuma < 240 && stdDev > 12 && skinRatio > 0.12;

  const rawFeatures = [];
  for (let i = 0; i < gridSums.length; i++) {
    const avg = gridCounts[i] ? gridSums[i] / gridCounts[i] : meanLuma;
    rawFeatures.push((avg - meanLuma) / Math.max(stdDev, 10));
  }
  for (let i = 0; i < edgeSums.length; i++) {
    const avgEdge = edgeCounts[i] ? edgeSums[i] / edgeCounts[i] : 0;
    rawFeatures.push(avgEdge / 64);
  }

  const descriptor = normalizeVector(rawFeatures);
  return { descriptor, hasFaceLikePresence, skinRatio, stdDev };
}

function normalizeVector(vec) {
  let normSq = 0;
  for (const v of vec) {
    normSq += v * v;
  }
  const norm = Math.sqrt(normSq) || 1;
  return vec.map((v) => Number((v / norm).toFixed(5)));
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) {
    return 0;
  }
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom ? dot / denom : 0;
}
