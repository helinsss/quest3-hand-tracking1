import assert from 'node:assert/strict';
import test from 'node:test';
import { GestureDetector, GESTURE } from '../js/gestures.js';

function makeHand({ thumbIndex = 0.8, thumbRing = 0.8, thumbPinky = 0.8 } = {}) {
  return {
    wrist: { x: 0, y: 0, z: 0 },
    middleMcp: { x: 0, y: 1, z: 0 }, // El ölçeği = 1.0
    thumbTip: { x: 0, y: 0.5, z: 0 },
    indexTip: { x: thumbIndex, y: 0.5, z: 0 },
    ringTip: { x: thumbRing, y: 0.5, z: 0 },
    pinkyTip: { x: thumbPinky, y: 0.5, z: 0 },
  };
}

test('Başparmak + işaret parmağı pinch -> WALK_FORWARD', () => {
  const detector = new GestureDetector();
  const res = detector.update({ right: makeHand({ thumbIndex: 0.25 }) });
  assert.equal(res.gesture, GESTURE.WALK_FORWARD);
  assert.equal(res.activeHand, 'right');
});

test('Başparmak + serçe parmak pinch -> TURN_RIGHT', () => {
  const detector = new GestureDetector();
  const res = detector.update({ left: makeHand({ thumbPinky: 0.25 }) });
  assert.equal(res.gesture, GESTURE.TURN_RIGHT);
  assert.equal(res.activeHand, 'left');
});

test('Başparmak + yüzük parmağı pinch -> TURN_LEFT', () => {
  const detector = new GestureDetector();
  const res = detector.update({ right: makeHand({ thumbRing: 0.25 }) });
  assert.equal(res.gesture, GESTURE.TURN_LEFT);
});

test('Hysteresis: eşik aralığında aktif jest korunur, bırakılınca durur', () => {
  const detector = new GestureDetector();
  assert.equal(detector.update({ right: makeHand({ thumbIndex: 0.30 }) }).gesture, GESTURE.WALK_FORWARD);
  // press (0.36) < 0.42 < release (0.48) => hâlâ aktif kalmalı
  assert.equal(detector.update({ right: makeHand({ thumbIndex: 0.42 }) }).gesture, GESTURE.WALK_FORWARD);
  // release eşiği üstü => durmalı
  assert.equal(detector.update({ right: makeHand({ thumbIndex: 0.55 }) }).gesture, GESTURE.STOP);
});

test('El takibi kaybolduğunda hareket STOP olur', () => {
  const detector = new GestureDetector();
  detector.update({ right: makeHand({ thumbIndex: 0.2 }) });
  const res = detector.update({ left: null, right: null });
  assert.equal(res.gesture, GESTURE.STOP);
  assert.equal(res.activeHand, null);
});
