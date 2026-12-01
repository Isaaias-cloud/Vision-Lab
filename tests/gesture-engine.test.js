import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyFrame, classifyLeftHand, classifyRightHand, GESTURE_CODES } from '../assets/js/gesture-engine.js';
import { createCalibration, captureNeutral } from '../assets/js/calibration.js';
import { bothHands, makeHand, invalidHand } from './fixtures/hands.mjs';

function calibrated() {
  let cal = createCalibration();
  cal = captureNeutral(cal, 'LEFT', makeHand({ handedness: 'LEFT' }).landmarks);
  cal = captureNeutral(cal, 'RIGHT', makeHand({ handedness: 'RIGHT' }).landmarks);
  return cal;
}

function frame(leftPattern, rightPattern = 'fist') {
  return classifyFrame({ hands: bothHands(leftPattern, rightPattern), calibration: calibrated() });
}

function mechanism(pattern) {
  return classifyFrame({ hands: bothHands('fist', pattern), calibration: calibrated() });
}

test('desplazamiento: AVANZAR, RETROCEDER, izquierda y derecha', () => {
  assert.equal(frame('palmForward').code, GESTURE_CODES.AVANZAR);
  assert.equal(frame('palmBack').code, GESTURE_CODES.RETROCEDER);
  assert.equal(frame('palmLeft').code, GESTURE_CODES.GIRAR_IZQUIERDA);
  assert.equal(frame('palmRight').code, GESTURE_CODES.GIRAR_DERECHA);
});

test('mecanismos mutuamente excluyentes', () => {
  assert.equal(mechanism('pinch').code, GESTURE_CODES.ACTIVAR_RUIDO);
  assert.equal(mechanism('thumbUp').code, GESTURE_CODES.VELOCIDAD);
  assert.equal(mechanism('open').code, GESTURE_CODES.LUZ);
  assert.equal(mechanism('indexLeft').code, GESTURE_CODES.GIRAR_PALA_IZQUIERDA);
  assert.equal(mechanism('indexRight').code, GESTURE_CODES.GIRAR_PALA_DERECHA);
  assert.equal(mechanism('indexUp').code, GESTURE_CODES.MIRAR_ARRIBA);
  assert.equal(mechanism('indexDown').code, GESTURE_CODES.MIRAR_ABAJO);
});

test('neutral de una mano no genera STOP', () => {
  const result = frame('open', 'fist');
  assert.equal(result.code, null);
  assert.equal(result.stop, false);
  // Puño de mecanismos con la mano de desplazamiento neutra: sin comando y sin STOP.
  const onlyMechanism = classifyFrame({
    hands: bothHands('open', 'fist'), calibration: calibrated(),
  });
  assert.equal(onlyMechanism.code, null);
});

test('DETENER: ambos puños, conflicto, ambigüedad y lateralidad', () => {
  const fists = frame('fist', 'fist');
  assert.equal(fists.code, GESTURE_CODES.STOP);
  assert.equal(fists.bothFists, true);

  const conflict = frame('palmForward', 'open');
  assert.equal(conflict.code, GESTURE_CODES.STOP);
  assert.equal(conflict.conflict, true);

  const hands = bothHands('fist', 'fist');
  hands.push(makeHand({ handedness: 'UNKNOWN' }));
  const ambiguous = classifyFrame({ hands, calibration: calibrated() });
  assert.equal(ambiguous.code, GESTURE_CODES.STOP);
  assert.equal(ambiguous.ambiguous, true);

  // Un gesto de desplazamiento etiquetado como derecha se rechaza en la mano izquierda.
  const wrong = classifyLeftHand(makeHand({ handedness: 'RIGHT', pattern: 'palmForward' }), calibrated());
  assert.equal(wrong.code, null);
  assert.equal(wrong.reason, 'Lateralidad inconsistente');
});

test('landmarks inválidos se rechazan sin STOP repetitivo', () => {
  const result = classifyFrame({
    hands: [invalidHand('LEFT'), makeHand({ handedness: 'RIGHT', pattern: 'fist' })],
    calibration: calibrated(),
  });
  assert.equal(result.code, null);
  assert.equal(result.hands.left.valid, false);
});

test('códigos reservado 7 y excluido 11 nunca se producen', () => {
  const cal = calibrated();
  for (const code of [7, 11]) {
    assert.equal(classifyFrame({ hands: [{ handedness: 'LEFT', landmarks: makeHand().landmarks }], calibration: cal }).code !== code, true);
  }
  const codes = [
    frame('palmForward').code, mechanism('pinch').code, mechanism('indexDown').code,
  ];
  assert.ok(codes.every((code) => code !== 7 && code !== 11));
});

test('clasificación por mano aísla la lateralidad anatómica', () => {
  const cal = calibrated();
  const left = classifyLeftHand(makeHand({ handedness: 'LEFT', pattern: 'palmForward' }), cal);
  const right = classifyRightHand(makeHand({ handedness: 'RIGHT', pattern: 'pinch' }), cal);
  assert.equal(left.code, GESTURE_CODES.AVANZAR);
  assert.equal(right.code, GESTURE_CODES.ACTIVAR_RUIDO);
});
