import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

// MediaPipe 21 el noktası indeksleri
const MP_INDEX = {
  wrist: 0,
  thumbTip: 4,
  indexTip: 8,
  middleMcp: 9,
  ringTip: 16,
  pinkyTip: 20,
};

// Çizim için temel el bağlantıları
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17],
];

export class DesktopHandTracker {
  constructor(videoEl, overlayCanvasEl, onError) {
    this.videoEl = videoEl;
    this.canvasEl = overlayCanvasEl;
    this.ctx = overlayCanvasEl.getContext('2d');
    this.onError = onError || (() => {});

    this.handLandmarker = null;
    this.stream = null;
    this.isRunning = false;
    this._lastVideoTime = -1;
  }

  async _ensureModel() {
    if (this.handLandmarker) return;

    const vision = await FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm'
    );

    this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  }

  async start() {
    if (this.isRunning) return true;

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Bu tarayıcı kamera erişimini (getUserMedia) desteklemiyor.');
      }

      // Önce kullanıcı izniyle kamerayı aç
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' },
        audio: false,
      });

      this.videoEl.srcObject = this.stream;
      await this.videoEl.play();

      await this._ensureModel();

      this.canvasEl.width = this.videoEl.videoWidth || 640;
      this.canvasEl.height = this.videoEl.videoHeight || 480;
      this.isRunning = true;
      this._lastVideoTime = -1;
      return true;
    } catch (err) {
      this.stop();
      const msg = err?.name === 'NotAllowedError'
        ? 'Kamera izni reddedildi. Masaüstü el takibi için tarayıcıdan kamera izni verin.'
        : `Kamera başlatılamadı: ${err.message || err}`;
      this.onError(msg);
      return false;
    }
  }

  stop() {
    this.isRunning = false;
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    this.videoEl.srcObject = null;
    if (this.ctx) {
      this.ctx.clearRect(0, 0, this.canvasEl.width, this.canvasEl.height);
    }
  }

  _extractLandmarks(mpLandmarks) {
    return {
      wrist: mpLandmarks[MP_INDEX.wrist],
      middleMcp: mpLandmarks[MP_INDEX.middleMcp],
      thumbTip: mpLandmarks[MP_INDEX.thumbTip],
      indexTip: mpLandmarks[MP_INDEX.indexTip],
      ringTip: mpLandmarks[MP_INDEX.ringTip],
      pinkyTip: mpLandmarks[MP_INDEX.pinkyTip],
    };
  }

  _drawLandmarks(allHands) {
    const w = this.canvasEl.width;
    const h = this.canvasEl.height;
    this.ctx.clearRect(0, 0, w, h);

    for (const hand of allHands) {
      this.ctx.strokeStyle = '#38bdf8';
      this.ctx.lineWidth = 2;
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = hand[a];
        const pb = hand[b];
        this.ctx.beginPath();
        this.ctx.moveTo(pa.x * w, pa.y * h);
        this.ctx.lineTo(pb.x * w, pb.y * h);
        this.ctx.stroke();
      }

      for (let i = 0; i < hand.length; i++) {
        const p = hand[i];
        const isTip = i === 4 || i === 8 || i === 16 || i === 20;
        this.ctx.fillStyle = isTip ? '#f59e0b' : '#ffffff';
        this.ctx.beginPath();
        this.ctx.arc(p.x * w, p.y * h, isTip ? 5 : 3, 0, Math.PI * 2);
        this.ctx.fill();
      }
    }
  }

  /**
   * @param {number} timestampMs
   * @returns {{ left: object|null, right: object|null, trackedCount: number }}
   */
  detect(timestampMs) {
    const empty = { left: null, right: null, trackedCount: 0 };
    if (!this.isRunning || !this.handLandmarker || this.videoEl.readyState < 2) {
      return empty;
    }

    if (this.videoEl.currentTime === this._lastVideoTime) {
      return this._lastResult || empty;
    }
    this._lastVideoTime = this.videoEl.currentTime;

    const detection = this.handLandmarker.detectForVideo(this.videoEl, timestampMs);
    const out = { left: null, right: null, trackedCount: 0 };

    if (detection.landmarks && detection.landmarks.length > 0) {
      this._drawLandmarks(detection.landmarks);

      detection.landmarks.forEach((lm, idx) => {
        const category = detection.handednesses?.[idx]?.[0]?.categoryName?.toLowerCase();
        const key = category === 'left' ? 'left' : 'right';
        out[key] = this._extractLandmarks(lm);
        out.trackedCount += 1;
      });
    } else {
      this.ctx.clearRect(0, 0, this.canvasEl.width, this.canvasEl.height);
    }

    this._lastResult = out;
    return out;
  }
}
