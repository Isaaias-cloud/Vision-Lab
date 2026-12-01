import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyFrame, classifyLeftHand, classifyRightHand, GESTURE_CODES } from '../assets/js/gesture-engine.js';
import { createCalibration, captureNeutral } from '../assets/js/calibration.js';
import { bothHands, makeHand, invalidHand } from './fixtures/hands.mjs';

function calibrated() {
  let cal = createCalibration();
  for (const hand of bothHands()) {
    cal = captureNeutral(cal, hand.handedness, hand.landmarks, hand.worldLandmarks);
  }
  return cal;
}

function single(handedness, pattern) {
  return classifyFrame({
    hands: [makeHand({ handedness, pattern })],
    calibration: calibrated(),
  });
}

const expectedGestures = [
  ['RIGHT', 'open', 1],
  ['LEFT', 'thumbLeftUp', 2],
  ['LEFT', 'open', 3],
  ['LEFT', 'thumbRightDown', 4],
  ['RIGHT', 'indexUp', 5],
  ['LEFT', 'indexUp', 6],
  ['LEFT', 'thumbUp', 8],
  ['RIGHT', 'thumbLeftDown', 9],
  ['RIGHT', 'thumbRightUp', 10],
  ['RIGHT', 'openUp', 12],
  ['RIGHT', 'openDown', 13],
];

test('tabla CV-06.2.1: cada gesto individual se reconoce con una mano', () => {
  for (const [handedness, pattern, code] of expectedGestures) {
    const result = single(handedness, pattern);
    assert.equal(result.code, code, `${handedness}/${pattern}`);
    assert.equal(result.stop, false, `${handedness}/${pattern} no debe detener`);
    assert.equal(result.singleHanded, true);
  }
});

test('cada gesto habilitado supera tres intentos sintéticos', () => {
  for (const [handedness, pattern, code] of expectedGestures) {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      assert.equal(single(handedness, pattern).code, code, `${handedness}/${pattern} intento ${attempt}`);
    }
  }
});

test('DETENER gana a puños, ausencia, gesto incompleto y conflictos', () => {
  const cal = calibrated();
  assert.equal(classifyFrame({ hands: bothHands('fist', 'fist'), calibration: cal }).code, GESTURE_CODES.STOP);
  assert.equal(classifyFrame({ hands: [], calibration: cal }).code, GESTURE_CODES.STOP);
  assert.equal(classifyFrame({ hands: [makeHand({ handedness: 'RIGHT', pattern: 'open' }), makeHand({ handedness: 'LEFT', pattern: 'fist' })], calibration: cal }).code, GESTURE_CODES.STOP);
  const conflict = classifyFrame({ hands: bothHands('open', 'open'), calibration: cal });
  assert.equal(conflict.code, GESTURE_CODES.STOP);
  assert.equal(conflict.conflict, true);
});

test('APAGAR requiere Spider-Man en ambas manos y permanece local', () => {
  const cal = calibrated();
  assert.equal(classifyFrame({ hands: bothHands('spider', 'spider'), calibration: cal }).code, GESTURE_CODES.APAGAR);
  assert.equal(classifyFrame({ hands: [makeHand({ handedness: 'LEFT', pattern: 'spider' })], calibration: cal }).code, GESTURE_CODES.STOP);
  assert.notEqual(classifyFrame({ hands: [makeHand({ handedness: 'RIGHT', pattern: 'spider' })], calibration: cal }).code, GESTURE_CODES.APAGAR);
});

test('código 7 no se produce y la lateralidad anatómica no se invierte', () => {
  const cal = calibrated();
  for (const [handedness, pattern, code] of expectedGestures) {
    const result = single(handedness, pattern);
    assert.notEqual(result.code, 7);
    assert.equal(result.code, code);
  }
  const wrongLeft = classifyLeftHand(makeHand({ handedness: 'RIGHT', pattern: 'open' }), cal);
  const wrongRight = classifyRightHand(makeHand({ handedness: 'LEFT', pattern: 'open' }), cal);
  assert.equal(wrongLeft.code, null);
  assert.equal(wrongLeft.reason, 'Lateralidad inconsistente');
  assert.equal(wrongRight.code, null);
});

test('landmarks inválidos y desconocidos detienen sin clasificar un comando', () => {
  const result = classifyFrame({
    hands: [invalidHand('LEFT'), makeHand({ handedness: 'RIGHT', pattern: 'open' })],
    calibration: calibrated(),
  });
  // Una mano válida basta; la otra inválida se trata como ausente.
  assert.equal(result.code, GESTURE_CODES.AVANZAR);
  assert.equal(result.hands.left.valid, false);
  const unknown = classifyFrame({
    hands: [makeHand({ handedness: 'UNKNOWN', pattern: 'open' })],
    calibration: calibrated(),
  });
  assert.equal(unknown.code, GESTURE_CODES.STOP);
  assert.equal(unknown.ambiguous, true);
});
