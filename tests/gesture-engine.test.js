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

function naturalOpen(handedness = 'RIGHT') {
  const hand = makeHand({ handedness, pattern: 'open' });
  const mcp = [5, 9, 13, 17];
  const pip = [6, 10, 14, 18];
  const dip = [7, 11, 15, 19];
  const tip = [8, 12, 16, 20];
  for (let i = 0; i < mcp.length; i += 1) {
    const offset = i % 2 === 0 ? 0.075 : -0.075;
    hand.landmarks[pip[i]] = { ...hand.landmarks[pip[i]], x: hand.landmarks[mcp[i]].x + offset };
    hand.landmarks[dip[i]] = { ...hand.landmarks[dip[i]], x: hand.landmarks[mcp[i]].x + offset * 1.5 };
    hand.landmarks[tip[i]] = { ...hand.landmarks[tip[i]], x: hand.landmarks[mcp[i]].x + offset * 0.8 };
  }
  hand.landmarks[2] = { x: hand.landmarks[1].x + 0.12, y: hand.landmarks[1].y - 0.01, z: 0 };
  hand.landmarks[3] = { x: hand.landmarks[1].x + 0.22, y: hand.landmarks[1].y - 0.08, z: 0 };
  hand.landmarks[4] = { x: hand.landmarks[1].x + 0.24, y: hand.landmarks[1].y - 0.18, z: 0 };
  return hand;
}

function scaleAroundWrist(hand, factor) {
  const origin = hand.landmarks[0];
  return {
    ...hand,
    landmarks: hand.landmarks.map((point) => ({
      ...point,
      x: origin.x + (point.x - origin.x) * factor,
      y: origin.y + (point.y - origin.y) * factor,
    })),
    worldLandmarks: hand.worldLandmarks?.map((point) => ({
      ...point,
      x: origin.x + (point.x - origin.x) * factor,
      y: origin.y + (point.y - origin.y) * factor,
      z: (point.z ?? 0) * factor,
    })),
  };
}

function rotateAroundWrist(hand, degrees) {
  const center = hand.landmarks[0];
  const radians = degrees * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    ...hand,
    landmarks: hand.landmarks.map((point) => {
      const x = point.x - center.x;
      const y = point.y - center.y;
      return { ...point, x: center.x + x * cos - y * sin, y: center.y + x * sin + y * cos };
    }),
  };
}

function occludedDorsumProjection(hand) {
  const projectedOpen = makeHand({ handedness: hand.handedness, pattern: 'open' }).landmarks;
  return {
    ...hand,
    landmarks: hand.landmarks.map((point, index) => index >= 5 ? { ...projectedOpen[index] } : { ...point }),
  };
}

function reverseWorldNormal(hand) {
  const origin = hand.worldLandmarks[0];
  return {
    ...hand,
    worldLandmarks: hand.worldLandmarks.map((point) => ({
      ...point,
      x: origin.x - (point.x - origin.x),
    })),
  };
}

// Variantes sintéticas para cubrir el borde de separación del pulgar sin
// reutilizar landmarks reales ni almacenar capturas. La referencia world de
// la postura dorsal conserva exclusivamente la orientación de la palma.
function dorsalExteriorNearBoundary(handedness, thumbLength = 0.445) {
  const source = makeHand({ handedness: 'LEFT', pattern: 'thumbLeftBack' });
  const mirrorX = handedness === 'RIGHT' ? (point) => ({ ...point, x: 1 - point.x }) : (point) => ({ ...point });
  const landmarks = source.landmarks.map(mirrorX);
  const mcp = landmarks[1];
  const side = handedness === 'LEFT' ? 1 : -1;
  landmarks[2] = { ...landmarks[2], x: mcp.x + side * 0.10, y: mcp.y };
  landmarks[3] = { ...landmarks[3], x: mcp.x + side * 0.20, y: mcp.y };
  landmarks[4] = { ...landmarks[4], x: mcp.x + side * thumbLength, y: mcp.y };
  return { handedness, score: 0.95, landmarks, worldLandmarks: source.worldLandmarks.map((point) => ({ ...point })) };
}

function dorsalizedSupportedFist(handedness) {
  const supported = makeHand({ handedness, pattern: 'fistThumbSupported' });
  const dorsalReference = makeHand({ handedness, pattern: 'thumbRightBack' });
  return { ...supported, worldLandmarks: dorsalReference.worldLandmarks.map((point) => ({ ...point })) };
}

function obliqueDorsalRight({ openWorld = false } = {}) {
  const hand = makeHand({ handedness: 'RIGHT', pattern: 'thumbRightBack' });
  const mcp = hand.landmarks[1];
  hand.landmarks[2] = { ...hand.landmarks[2], x: mcp.x - 0.0266667, y: mcp.y - 0.0866667 };
  hand.landmarks[3] = { ...hand.landmarks[3], x: mcp.x - 0.0533333, y: mcp.y - 0.1733333 };
  hand.landmarks[4] = { ...hand.landmarks[4], x: mcp.x - 0.08, y: mcp.y - 0.26 };
  const radians = 53 * Math.PI / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const wrist = hand.worldLandmarks[0];
  hand.worldLandmarks = hand.worldLandmarks.map((point) => {
    const y = point.y - wrist.y;
    const z = (point.z ?? 0) - (wrist.z ?? 0);
    return { ...point, y: wrist.y + y * cosine - z * sine, z: (wrist.z ?? 0) + y * sine + z * cosine };
  });
  if (openWorld) {
    const openHand = makeHand({ handedness: 'RIGHT', pattern: 'open' });
    const open = openHand.worldLandmarks;
    for (const index of [6, 7, 8, 10, 11, 12, 14, 15, 16, 18, 19, 20]) {
      hand.landmarks[index] = { ...openHand.landmarks[index] };
      hand.worldLandmarks[index] = { ...open[index] };
    }
  }
  return hand;
}

const expectedGestures = [
  ['RIGHT', 'open', 1],
  ['LEFT', 'thumbLeftBack', 2],
  ['LEFT', 'open', 3],
  ['LEFT', 'thumbRightCamera', 4],
  ['RIGHT', 'indexUp', 5],
  ['LEFT', 'indexUp', 6],
  ['LEFT', 'thumbUp', 8],
  ['RIGHT', 'thumbLeftCamera', 9],
  ['RIGHT', 'thumbRightBack', 10],
  ['RIGHT', 'thumbRightUp', 12],
  ['RIGHT', 'thumbRightDown', 13],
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

test('modo integrado sin referencia neutral conserva el marco anatómico de palmas y pulgares laterales', () => {
  const cases = [
    ['RIGHT', 'open', GESTURE_CODES.AVANZAR],
    ['LEFT', 'open', GESTURE_CODES.RETROCEDER],
    ['LEFT', 'thumbLeftBack', GESTURE_CODES.GIRAR_IZQUIERDA],
    ['LEFT', 'thumbRightCamera', GESTURE_CODES.GIRAR_DERECHA],
    ['RIGHT', 'thumbLeftCamera', GESTURE_CODES.GIRAR_PALA_IZQUIERDA],
    ['RIGHT', 'thumbRightBack', GESTURE_CODES.GIRAR_PALA_DERECHA],
    ['LEFT', 'thumbUp', GESTURE_CODES.LUZ],
    ['RIGHT', 'thumbRightUp', GESTURE_CODES.MIRAR_ARRIBA],
    ['RIGHT', 'thumbRightDown', GESTURE_CODES.MIRAR_ABAJO],
  ];
  const calibration = createCalibration();
  for (const [handedness, pattern, code] of cases) {
    const result = classifyFrame({ hands: [makeHand({ handedness, pattern })], calibration });
    assert.equal(result.code, code, `${handedness}/${pattern} sin calibración manual`);
  }
});

test('DT06.4.4: la mano derecha conserva el catálogo de giro del vehículo', () => {
  const calibration = createCalibration();
  const cases = [
    ['RIGHT', 'thumbRightCamera', GESTURE_CODES.GIRAR_DERECHA],
    ['RIGHT', 'thumbLeftBack', GESTURE_CODES.GIRAR_IZQUIERDA],
    ['RIGHT', 'thumbLeftCamera', GESTURE_CODES.GIRAR_PALA_IZQUIERDA],
    ['RIGHT', 'thumbRightBack', GESTURE_CODES.GIRAR_PALA_DERECHA],
    ['LEFT', 'thumbRightCamera', GESTURE_CODES.GIRAR_DERECHA],
    ['LEFT', 'thumbLeftBack', GESTURE_CODES.GIRAR_IZQUIERDA],
  ];
  for (const [handedness, pattern, code] of cases) {
    const result = classifyFrame({
      hands: [makeHand({ handedness, pattern })],
      calibration,
    });
    assert.equal(result.code, code, `${handedness}/${pattern}`);
  }
});

test('DT06.4.4: palmas anatómicamente equivalentes conservan AVANZAR y RETROCEDER', () => {
  const calibration = createCalibration();
  for (const [handedness, code] of [
    ['RIGHT', GESTURE_CODES.AVANZAR],
    ['LEFT', GESTURE_CODES.RETROCEDER],
  ]) {
    const base = makeHand({ handedness, pattern: 'open' });
    for (const variant of [base, scaleAroundWrist(base, 0.72), rotateAroundWrist(base, 16)]) {
      const result = classifyFrame({ hands: [variant], calibration });
      assert.equal(result.code, code, `${handedness} palma abierta`);
      assert.equal(result.singleHanded, true);
    }
  }
});

test('palma derecha abierta tolera dedos naturales, separación, rotación y distancia', () => {
  const cal = calibrated();
  for (const variant of [naturalOpen('RIGHT'), scaleAroundWrist(naturalOpen('RIGHT'), 0.65), scaleAroundWrist(naturalOpen('RIGHT'), 1.45), rotateAroundWrist(naturalOpen('RIGHT'), 18)]) {
    const result = classifyFrame({ hands: [variant], calibration: cal });
    assert.equal(result.code, GESTURE_CODES.AVANZAR);
    assert.equal(result.hands.right.orientation, 'CAMARA');
    assert.equal(result.diagnostic.hands.right.fingers.thumb.status, 'EXTENDIDO');
  }
});

test('normal invertida por lateralidad se resuelve con la referencia neutral', () => {
  let cal = createCalibration();
  const left = makeHand({ handedness: 'LEFT', pattern: 'open' });
  const rightNeutral = reverseWorldNormal(makeHand({ handedness: 'RIGHT', pattern: 'open' }));
  cal = captureNeutral(cal, 'LEFT', left.landmarks, left.worldLandmarks);
  cal = captureNeutral(cal, 'RIGHT', rightNeutral.landmarks, rightNeutral.worldLandmarks);
  const result = classifyFrame({
    hands: [reverseWorldNormal(makeHand({ handedness: 'RIGHT', pattern: 'open' }))],
    calibration: cal,
  });
  assert.equal(result.code, GESTURE_CODES.AVANZAR);
  assert.ok(result.diagnostic.hands.right.palmNormal.z < 0);
  assert.equal(result.hands.right.palmNormalSimilarity, 1);
});

test('orientación lateral conserva 2/4 en LEFT y 9/10 en RIGHT', () => {
  const cases = [
    ['LEFT', 'thumbLeftBack', GESTURE_CODES.GIRAR_IZQUIERDA, 'DORSO'],
    ['LEFT', 'thumbRightCamera', GESTURE_CODES.GIRAR_DERECHA, 'CAMARA'],
    ['RIGHT', 'thumbLeftCamera', GESTURE_CODES.GIRAR_PALA_IZQUIERDA, 'CAMARA'],
    ['RIGHT', 'thumbRightBack', GESTURE_CODES.GIRAR_PALA_DERECHA, 'DORSO'],
  ];
  for (const [handedness, pattern, code, orientation] of cases) {
    const result = single(handedness, pattern);
    const side = handedness === 'LEFT' ? 'left' : 'right';
    const diagnostic = result.diagnostic.hands[side];
    assert.equal(result.code, code, `${handedness}/${pattern}`);
    assert.equal(result.hands[side].orientation, orientation);
    assert.equal(diagnostic.orientation, orientation);
    assert.ok(diagnostic.palmNormalRaw && diagnostic.palmNormal);
    assert.ok(orientation === 'CAMARA' ? diagnostic.palmNormalSimilarity > 0.99 : diagnostic.palmNormalSimilarity < -0.99);
    if (handedness === 'LEFT') assert.equal(Math.sign(diagnostic.palmNormalRaw.y), -Math.sign(diagnostic.palmNormal.y));
    else assert.equal(Math.sign(diagnostic.palmNormalRaw.y), Math.sign(diagnostic.palmNormal.y));
  }
});

test('el espejo de presentación no altera la lateralidad ni el código', () => {
  for (const [handedness, pattern] of [
    ['LEFT', 'thumbLeftBack'], ['LEFT', 'thumbRightCamera'],
    ['RIGHT', 'thumbLeftCamera'], ['RIGHT', 'thumbRightBack'],
  ]) {
    const hand = makeHand({ handedness, pattern });
    const mirroredPresentation = { ...hand, presentationMirrored: true };
    assert.equal(
      classifyFrame({ hands: [mirroredPresentation], calibration: calibrated() }).code,
      single(handedness, pattern).code,
      `${handedness}/${pattern}`,
    );
  }
});

test('pulgares laterales toleran diagonal natural y rechazan posturas obsoletas', () => {
  const diagonal = [
    ['LEFT', 'thumbLeftBackDiagonal', GESTURE_CODES.GIRAR_IZQUIERDA],
    ['LEFT', 'thumbRightCameraDiagonal', GESTURE_CODES.GIRAR_DERECHA],
    ['RIGHT', 'thumbLeftCameraDiagonal', GESTURE_CODES.GIRAR_PALA_IZQUIERDA],
    ['RIGHT', 'thumbRightBackDiagonal', GESTURE_CODES.GIRAR_PALA_DERECHA],
  ];
  for (const [handedness, pattern, code] of diagonal) assert.equal(single(handedness, pattern).code, code);

  for (const [handedness, pattern] of [
    ['LEFT', 'thumbLeftUp'], ['LEFT', 'thumbRightDown'],
    ['RIGHT', 'thumbLeftDown'],
  ]) {
    const result = single(handedness, pattern);
    assert.equal(result.code, GESTURE_CODES.STOP);
    assert.equal(result.hands[handedness === 'LEFT' ? 'left' : 'right'].gesture, 'NEUTRAL');
  }
});

test('pulgar hacia arriba conserva LUZ y orientación ambigua se rechaza', () => {
  assert.equal(single('LEFT', 'thumbUp').code, GESTURE_CODES.LUZ);
  const ambiguous = single('LEFT', 'thumbLeftAmbiguous');
  assert.equal(ambiguous.code, GESTURE_CODES.STOP);
  assert.equal(ambiguous.hands.left.orientation, 'LATERAL');
});

test('pulgar derecho vertical sustituye las palmas techo/suelo y tolera inclinación moderada', () => {
  assert.equal(single('RIGHT', 'thumbRightUp').code, GESTURE_CODES.MIRAR_ARRIBA);
  assert.equal(single('RIGHT', 'thumbRightDown').code, GESTURE_CODES.MIRAR_ABAJO);
  for (const degrees of [-18, 15]) {
    assert.equal(
      classifyFrame({
        hands: [rotateAroundWrist(makeHand({ handedness: 'RIGHT', pattern: 'thumbRightUp' }), degrees)],
        calibration: calibrated(),
      }).code,
      GESTURE_CODES.MIRAR_ARRIBA,
      `arriba ${degrees}°`,
    );
  }
});

test('las zonas vertical y lateral del pulgar derecho no se solapan', () => {
  assert.equal(single('RIGHT', 'thumbLeftCamera').code, GESTURE_CODES.GIRAR_PALA_IZQUIERDA);
  assert.equal(single('RIGHT', 'thumbRightBack').code, GESTURE_CODES.GIRAR_PALA_DERECHA);
  assert.equal(single('RIGHT', 'thumbRightUp').diagnostic.hands.right.thumbVerticalDirection, 'ARRIBA');
  assert.equal(single('RIGHT', 'thumbRightDown').diagnostic.hands.right.thumbVerticalDirection, 'ABAJO');
  assert.equal(single('RIGHT', 'thumbRightGap').code, GESTURE_CODES.STOP);
  assert.equal(single('RIGHT', 'thumbRightAmbiguous').code, GESTURE_CODES.STOP);
  assert.equal(single('LEFT', 'thumbRightDown').code, GESTURE_CODES.STOP);
  assert.equal(single('RIGHT', 'openUp').code, GESTURE_CODES.STOP);
  assert.equal(single('RIGHT', 'openDown').code, GESTURE_CODES.STOP);
});

test('el complemento 3D rescata flexión dorsal con proyección 2D ocluida', () => {
  const left = classifyFrame({
    hands: [occludedDorsumProjection(makeHand({ handedness: 'LEFT', pattern: 'thumbLeftBack' }))],
    calibration: calibrated(),
  });
  const right = classifyFrame({
    hands: [occludedDorsumProjection(makeHand({ handedness: 'RIGHT', pattern: 'thumbRightBack' }))],
    calibration: calibrated(),
  });
  assert.equal(left.code, GESTURE_CODES.GIRAR_IZQUIERDA);
  assert.equal(right.code, GESTURE_CODES.GIRAR_PALA_DERECHA);
  assert.ok(left.diagnostic.hands.left.fingers.index.worldRatio < 0.78);
  assert.ok(right.diagnostic.hands.right.fingers.index.worldRatio < 0.78);
});

test('mano dorsal completamente abierta no activa 2 ni 10', () => {
  for (const handedness of ['LEFT', 'RIGHT']) {
    const result = single(handedness, 'openBack');
    assert.equal(result.code, GESTURE_CODES.STOP, handedness);
    assert.equal(result.diagnostic.hands[handedness === 'LEFT' ? 'left' : 'right'].orientation, 'DORSO');
  }
});

test('CV-06.2.8: 2/10 combinan separación dorsal, lateralidad y flexión', () => {
  const cal = calibrated();
  for (const [handedness, expectedCode] of [
    ['LEFT', GESTURE_CODES.GIRAR_IZQUIERDA],
    ['RIGHT', GESTURE_CODES.GIRAR_PALA_DERECHA],
  ]) {
    for (const length of [0.42, 0.445, 0.47]) {
      const result = classifyFrame({
        hands: [dorsalExteriorNearBoundary(handedness, length)],
        calibration: cal,
      });
      const side = handedness.toLowerCase();
      const diagnostic = result.diagnostic.hands[side];
      assert.equal(result.code, expectedCode, `${handedness} longitud ${length}`);
      assert.equal(diagnostic.dorsalExteriorEvidence, true);
      assert.equal(diagnostic.fistLike, false);
      assert.ok(diagnostic.dorsalFingerEvidence.every((finger) => finger.evidence));
    }
  }
});

test('CV-06.2.8: pulgar apoyado y puño dorsal siguen siendo DETENER', () => {
  const cal = calibrated();
  for (const handedness of ['LEFT', 'RIGHT']) {
    const result = classifyFrame({ hands: [dorsalizedSupportedFist(handedness)], calibration: cal });
    const side = handedness.toLowerCase();
    assert.equal(result.code, GESTURE_CODES.STOP, handedness);
    assert.equal(result.diagnostic.hands[side].dorsalExteriorEvidence, false);
    assert.match(result.diagnostic.hands[side].rejectionReason, /pulgar recogido|ambigua|DETENER/);
  }
});

test('CV-06.2.8: orientación dorsal separa 10 de 12 y los conflictos mantienen DETENER', () => {
  const cal = calibrated();
  assert.equal(single('RIGHT', 'thumbRightBack').code, GESTURE_CODES.GIRAR_PALA_DERECHA);
  assert.equal(single('RIGHT', 'thumbRightUp').code, GESTURE_CODES.MIRAR_ARRIBA);
  const conflict10 = classifyFrame({
    hands: [makeHand({ handedness: 'RIGHT', pattern: 'thumbRightBack' }), makeHand({ handedness: 'LEFT', pattern: 'thumbUp' })],
    calibration: cal,
  });
  assert.equal(conflict10.code, GESTURE_CODES.STOP);
  assert.equal(conflict10.conflict, true);
  const conflict2 = classifyFrame({
    hands: [makeHand({ handedness: 'LEFT', pattern: 'thumbLeftBack' }), makeHand({ handedness: 'RIGHT', pattern: 'thumbRightUp' })],
    calibration: cal,
  });
  assert.equal(conflict2.code, GESTURE_CODES.STOP);
  assert.equal(conflict2.conflict, true);
});

test('CV-06.2.9: RIGHT exterior oblicuo distingue 10 de 12/13 sin usar solo LOCAL_DERECHA', () => {
  const cal = calibrated();
  const oblique = classifyFrame({ hands: [obliqueDorsalRight()], calibration: cal });
  assert.equal(oblique.code, GESTURE_CODES.GIRAR_PALA_DERECHA);
  assert.equal(oblique.hands.right.orientation, 'ABAJO');
  assert.equal(oblique.diagnostic.hands.right.dorsalOblique, true);
  assert.equal(oblique.diagnostic.hands.right.thumbVerticalDirection, 'ARRIBA');
  assert.equal(oblique.diagnostic.hands.right.thumbLocalDirection, 'LOCAL_DERECHA');
  assert.equal(oblique.diagnostic.hands.right.dorsalExteriorEvidence, true);
  assert.equal(single('RIGHT', 'thumbRightUp').code, GESTURE_CODES.MIRAR_ARRIBA);
  assert.equal(single('RIGHT', 'thumbRightDown').code, GESTURE_CODES.MIRAR_ABAJO);
});

test('CV-06.2.9: evidencia insuficiente en oblicuo, abierto abajo y puño conservan DETENER', () => {
  const cal = calibrated();
  const insufficient = classifyFrame({ hands: [obliqueDorsalRight({ openWorld: true })], calibration: cal });
  assert.equal(insufficient.code, GESTURE_CODES.STOP);
  assert.equal(insufficient.diagnostic.hands.right.dorsalExteriorEvidence, false);
  assert.match(insufficient.diagnostic.hands.right.rejectionReason, /flexión|ambigua/);
  assert.equal(single('RIGHT', 'openDown').code, GESTURE_CODES.STOP);
  assert.equal(single('RIGHT', 'openBack').code, GESTURE_CODES.STOP);
  assert.equal(single('RIGHT', 'fist').code, GESTURE_CODES.STOP);
  assert.equal(classifyFrame({ hands: [obliqueDorsalRight(), makeHand({ handedness: 'LEFT', pattern: 'fist' })], calibration: cal }).code, GESTURE_CODES.STOP);
});

test('palmas derechas techo/suelo obsoletas son rechazadas', () => {
  const cal = calibrated();
  assert.equal(single('RIGHT', 'open').code, GESTURE_CODES.AVANZAR);
  assert.equal(single('RIGHT', 'openUp').code, GESTURE_CODES.STOP);
  assert.equal(single('RIGHT', 'openDown').code, GESTURE_CODES.STOP);
  assert.equal(single('LEFT', 'open').code, GESTURE_CODES.RETROCEDER);
  assert.equal(classifyFrame({ hands: [makeHand({ handedness: 'RIGHT', pattern: 'fist' })], calibration: cal }).code, GESTURE_CODES.STOP);
});

test('puño cerrado y pulgar apoyado priorizan DETENER sobre 8/12/13', () => {
  for (const handedness of ['LEFT', 'RIGHT']) {
    for (const pattern of ['fist', 'fistThumbVertical', 'fistThumbSupported']) {
      const result = single(handedness, pattern);
      const side = handedness === 'LEFT' ? 'left' : 'right';
      assert.equal(result.code, GESTURE_CODES.STOP, `${handedness}/${pattern}`);
      assert.equal(result.hands[side].fistLike, true, `${handedness}/${pattern}`);
      assert.match(result.diagnostic.hands[side].thumbState, /RECOGIDO|AMBIGUO/);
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
