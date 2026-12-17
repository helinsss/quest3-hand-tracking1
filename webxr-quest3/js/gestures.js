/**
 * Ortak El Jest Algılama Motoru
 * Hem WebXR native hand tracking hem de MediaPipe Hand Landmarker ile çalışır.
 */

export const GESTURE = Object.freeze({
  STOP: 'STOP',
  WALK_FORWARD: 'WALK_FORWARD',
  TURN_RIGHT: 'TURN_RIGHT',
  TURN_LEFT: 'TURN_LEFT',
});

// Öncelik sırası: aynı anda birden fazla pinch algılanırsa ilk sıradaki seçilir
const GESTURE_PRIORITY = [
  GESTURE.WALK_FORWARD,
  GESTURE.TURN_RIGHT,
  GESTURE.TURN_LEFT,
];

// El büyüklüğüne (wrist -> middleMcp) göre normalize edilmiş hysteresis eşikleri
export const DEFAULT_THRESHOLDS = Object.freeze({
  [GESTURE.WALK_FORWARD]: { press: 0.36, release: 0.48 },
  [GESTURE.TURN_RIGHT]:   { press: 0.38, release: 0.50 },
  [GESTURE.TURN_LEFT]:    { press: 0.38, release: 0.50 },
});

/**
 * İki 3D nokta arasındaki Öklid mesafesini hesaplar.
 */
export function distance3D(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = (a.z ?? 0) - (b.z ?? 0);
  return Math.hypot(dx, dy, dz);
}

/**
 * El referans uzunluğunu (bilek -> orta parmak kökü) hesaplar.
 */
export function getHandScale(landmarks) {
  if (!landmarks || !landmarks.wrist || !landmarks.middleMcp) return 0;
  return distance3D(landmarks.wrist, landmarks.middleMcp);
}

/**
 * Tek bir elin normalize edilmiş pinch mesafelerini hesaplar.
 */
export function computePinchRatios(landmarks) {
  const scale = getHandScale(landmarks);
  if (scale <= 1e-6) return null;

  const { thumbTip, indexTip, ringTip, pinkyTip } = landmarks;
  if (!thumbTip || !indexTip || !ringTip || !pinkyTip) return null;

  return {
    [GESTURE.WALK_FORWARD]: distance3D(thumbTip, indexTip) / scale,
    [GESTURE.TURN_RIGHT]:   distance3D(thumbTip, pinkyTip) / scale,
    [GESTURE.TURN_LEFT]:    distance3D(thumbTip, ringTip) / scale,
  };
}

/**
 * İki elin takibini destekleyen, hysteresis ve öncelikli gesture detector.
 */
export class GestureDetector {
  constructor(thresholds = DEFAULT_THRESHOLDS) {
    this.thresholds = thresholds;
    this.stateByHand = {
      left: { activeGesture: GESTURE.STOP },
      right: { activeGesture: GESTURE.STOP },
    };
    this.lastResult = {
      gesture: GESTURE.STOP,
      activeHand: null,
      ratios: null,
    };
  }

  /**
   * Tek bir el için hysteresis kurallarına göre aktif jesti belirler.
   */
  _evaluateSingleHand(handKey, landmarks) {
    const handState = this.stateByHand[handKey] ?? (this.stateByHand[handKey] = { activeGesture: GESTURE.STOP });
    if (!landmarks) {
      handState.activeGesture = GESTURE.STOP;
      return { gesture: GESTURE.STOP, ratios: null };
    }

    const ratios = computePinchRatios(landmarks);
    if (!ratios) {
      handState.activeGesture = GESTURE.STOP;
      return { gesture: GESTURE.STOP, ratios: null };
    }

    const current = handState.activeGesture;

    // Eğer mevcut bir jest aktifse, sadece release eşiğini geçerse bırakılır
    if (current !== GESTURE.STOP) {
      const releaseThreshold = this.thresholds[current].release;
      if (ratios[current] < releaseThreshold) {
        return { gesture: current, ratios };
      }
      handState.activeGesture = GESTURE.STOP;
    }

    // Yeni jest kontrolü (öncelik sırasına göre)
    for (const g of GESTURE_PRIORITY) {
      if (ratios[g] <= this.thresholds[g].press) {
        handState.activeGesture = g;
        return { gesture: g, ratios };
      }
    }

    return { gesture: GESTURE.STOP, ratios };
  }

  /**
   * @param {{ left?: object|null, right?: object|null }} hands
   * @returns {{ gesture: string, activeHand: string|null, ratios: object|null }}
   */
  update(hands) {
    if (!hands || (!hands.left && !hands.right)) {
      this.reset();
      return this.lastResult;
    }

    const rightEval = this._evaluateSingleHand('right', hands.right || null);
    const leftEval = this._evaluateSingleHand('left', hands.left || null);

    // Sağ ve sol elden öncelikli olan jesti seç
    let chosen = { gesture: GESTURE.STOP, activeHand: null, ratios: null };

    for (const g of GESTURE_PRIORITY) {
      if (rightEval.gesture === g) {
        chosen = { gesture: g, activeHand: 'right', ratios: rightEval.ratios };
        break;
      }
      if (leftEval.gesture === g) {
        chosen = { gesture: g, activeHand: 'left', ratios: leftEval.ratios };
        break;
      }
    }

    this.lastResult = chosen;
    return chosen;
  }

  reset() {
    this.stateByHand.left.activeGesture = GESTURE.STOP;
    this.stateByHand.right.activeGesture = GESTURE.STOP;
    this.lastResult = {
      gesture: GESTURE.STOP,
      activeHand: null,
      ratios: null,
    };
  }
}
