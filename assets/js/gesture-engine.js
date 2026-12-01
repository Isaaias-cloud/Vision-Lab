/**
 * Motor de gestos CV-06.2.1: interpretación pura y determinista de landmarks.
 * La clasificación usa lateralidad anatómica de MediaPipe; el espejo solo
 * afecta la presentación. No depende de DOM, cámara, red ni autenticación.
 */

import { GESTURE_DEFAULTS, PROJECT_CONFIG } from './config.js';
import {
  validateLandmarks,
  isFingerExtended,
  isFingerCurled,
  isFist,
  isOpenHand,
  palmNormal,
  dot3d,
  sub2d,
  handednessLabel,
  isFiniteNumber,
} from './geometry.js';

export const GESTURE_CODES = Object.freeze({
  STOP: 0,
  AVANZAR: 1,
  GIRAR_IZQUIERDA: 2,
  RETROCEDER: 3,
  GIRAR_DERECHA: 4,
  ACTIVAR_RUIDO: 5,
  VELOCIDAD: 6,
  LUZ: 8,
  GIRAR_PALA_IZQUIERDA: 9,
  GIRAR_PALA_DERECHA: 10,
  APAGAR: 11,
  MIRAR_ARRIBA: 12,
  MIRAR_ABAJO: 13,
});

const CODE_NAMES = Object.freeze({
  0: 'DETENER', 1: 'AVANZAR', 2: 'GIRAR_IZQUIERDA', 3: 'RETROCEDER',
  4: 'GIRAR_DERECHA', 5: 'ACTIVAR_RUIDO', 6: 'VELOCIDAD', 8: 'LUZ',
  9: 'GIRAR_PALA_IZQUIERDA', 10: 'GIRAR_PALA_DERECHA', 11: 'APAGAR',
  12: 'MIRAR_ARRIBA', 13: 'MIRAR_ABAJO',
});

function blockedCode(code) {
  // El 11 está excluido del canal remoto, pero es válido en la simulación local.
  return code !== null && PROJECT_CONFIG.reservedCodes.includes(code);
}

function resultCode(code, reason, heuristicScore = 0) {
  if (code === null) return { code: null, name: null, reason, heuristicScore };
  if (blockedCode(code)) return { code: null, name: null, reason: `Código bloqueado (${code})`, heuristicScore: 0 };
  return { code, name: CODE_NAMES[code] ?? null, reason, heuristicScore };
}

function safeParams(calibration) {
  return { ...GESTURE_DEFAULTS, ...(calibration?.params ?? {}) };
}

function fingerState(landmarks, params) {
  return {
    thumb: isFingerExtended(landmarks, 'thumb', params.fingerExtensionRatio),
    index: isFingerExtended(landmarks, 'index', params.fingerExtensionRatio),
    middle: isFingerExtended(landmarks, 'middle', params.fingerExtensionRatio),
    ring: isFingerExtended(landmarks, 'ring', params.fingerExtensionRatio),
    pinky: isFingerExtended(landmarks, 'pinky', params.fingerExtensionRatio),
  };
}

function handEntry(raw, params) {
  const handedness = handednessLabel(raw?.handedness);
  const landmarks = raw?.landmarks ?? null;
  const valid = Boolean(validateLandmarks(landmarks));
  const ext = valid ? fingerState(landmarks, params) : null;
  return {
    handedness,
    handednessScore: isFiniteNumber(raw?.score) ? raw.score : null,
    landmarks,
    worldLandmarks: raw?.worldLandmarks ?? null,
    valid,
    ext,
    fist: valid && isFist(landmarks, params.fingerCurlRatio),
  };
}

function palmOrientation(hand, calibration) {
  if (!hand.valid) return 'AMBIGUA';
  const normal = palmNormal(hand.worldLandmarks ?? hand.landmarks);
  if (!normal) return 'AMBIGUA';
  const reference = calibration?.neutral?.[hand.handedness]?.palmNormal;
  const cameraSimilarity = reference ? dot3d(normal, reference) : normal.z;
  // La referencia neutral se captura con la palma hacia la cámara.
  if (cameraSimilarity >= 0.62 && normal.z >= -0.2) return 'CAMARA';
  // Convención MediaPipe: Y crece hacia abajo; la normal se interpreta
  // respecto al mundo para distinguir techo/suelo, no respecto al espejo.
  if (normal.y <= -0.55) return 'ARRIBA';
  if (normal.y >= 0.55) return 'ABAJO';
  return 'LATERAL';
}

function displayVector(landmarks, from, to) {
  const vector = sub2d(landmarks[from], landmarks[to]);
  // El video es espejo: invertimos X solo para describir izquierda/derecha
  // del usuario; la lateralidad anatómica no se invierte.
  return { x: -vector.x, y: vector.y };
}

function directionLabel(vector) {
  if (!vector || !Number.isFinite(vector.x) || !Number.isFinite(vector.y)) return null;
  if (Math.abs(vector.x) <= Math.abs(vector.y) * 0.8) return null;
  return vector.x < 0 ? 'USUARIO_IZQUIERDA' : 'USUARIO_DERECHA';
}

function isVerticalUp(vector) {
  return Boolean(vector && vector.y < -Math.abs(vector.x) * 0.8);
}

function isSpider(hand, calibration) {
  return Boolean(hand.valid && hand.ext
    && hand.ext.thumb && hand.ext.index && hand.ext.pinky
    && !hand.ext.middle && !hand.ext.ring
    && palmOrientation(hand, calibration) === 'CAMARA');
}

function invalidResult(hand, reason = 'Landmarks inválidos') {
  return { ...hand, gesture: 'INVALIDA', ...resultCode(null, reason) };
}

function neutralResult(hand, reason = 'Sin gesto válido') {
  return { ...hand, gesture: 'NEUTRAL', ...resultCode(null, reason) };
}

function fourCurled(hand, params) {
  return ['index', 'middle', 'ring', 'pinky'].every((key) => isFingerCurled(
    hand.landmarks, key, params.fingerCurlRatio,
  ));
}

function thumbOnly(hand, params) {
  return Boolean(hand.ext?.thumb && fourCurled(hand, params));
}

function indexOnly(hand) {
  return Boolean(hand.ext?.index && !hand.ext.thumb && !hand.ext.middle && !hand.ext.ring && !hand.ext.pinky);
}

function spiderResult(hand, calibration) {
  if (isSpider(hand, calibration)) return { ...hand, gesture: 'SPIDER_MAN', ...resultCode(null, 'Señal Spider-Man; requiere ambas manos') };
  return null;
}

/** Clasificación de la mano izquierda anatómica. */
export function classifyLeftHand(raw, calibration, previous = null) {
  const params = safeParams(calibration);
  const hand = handEntry(raw, params);
  if (!hand.valid || hand.handedness !== 'LEFT') {
    return invalidResult(hand, hand.valid ? 'Lateralidad inconsistente' : 'Landmarks inválidos');
  }
  const orientation = palmOrientation(hand, calibration);
  const spider = spiderResult(hand, calibration);
  if (spider) return { ...spider, orientation };
  if (hand.fist) return { ...hand, gesture: 'PUNO', orientation, ...resultCode(null, 'Puño completo: DETENER prioritario') };

  if (isOpenHand(hand.landmarks, params.fingerExtensionRatio) && orientation === 'CAMARA') {
    return { ...hand, gesture: 'PALMA_ABIERTA_CAMARA', orientation, ...resultCode(GESTURE_CODES.RETROCEDER, 'Palma izquierda abierta hacia la cámara', 0.9) };
  }

  if (thumbOnly(hand, params)) {
    const direction = displayVector(hand.landmarks, 1, 4);
    const horizontal = directionLabel(direction);
    if (horizontal === 'USUARIO_IZQUIERDA' && orientation === 'ARRIBA') {
      return { ...hand, gesture: 'PULGAR_IZQUIERDA_PALMA_ARRIBA', orientation, ...resultCode(GESTURE_CODES.GIRAR_IZQUIERDA, 'Pulgar user-left + palma hacia arriba', 0.9) };
    }
    if (horizontal === 'USUARIO_DERECHA' && orientation === 'ABAJO') {
      return { ...hand, gesture: 'PULGAR_DERECHA_PALMA_ABAJO', orientation, ...resultCode(GESTURE_CODES.GIRAR_DERECHA, 'Pulgar user-right + palma hacia abajo', 0.9) };
    }
    if (isVerticalUp(direction)) {
      return { ...hand, gesture: 'PULGAR_ARRIBA', orientation, ...resultCode(GESTURE_CODES.LUZ, 'Pulgar izquierdo arriba', 0.85) };
    }
  }

  if (indexOnly(hand)) {
    const direction = displayVector(hand.landmarks, 5, 8);
    if (isVerticalUp(direction)) {
      return { ...hand, gesture: 'INDICE_ARRIBA', orientation, ...resultCode(GESTURE_CODES.VELOCIDAD, 'Índice izquierdo arriba', 0.85) };
    }
  }
  return neutralResult({ ...hand, orientation }, 'Mano izquierda sin patrón válido');
}

/** Clasificación de la mano derecha anatómica. */
export function classifyRightHand(raw, calibration, previous = null) {
  const params = safeParams(calibration);
  const hand = handEntry(raw, params);
  if (!hand.valid || hand.handedness !== 'RIGHT') {
    return invalidResult(hand, hand.valid ? 'Lateralidad inconsistente' : 'Landmarks inválidos');
  }
  const orientation = palmOrientation(hand, calibration);
  const spider = spiderResult(hand, calibration);
  if (spider) return { ...spider, orientation };
  if (hand.fist) return { ...hand, gesture: 'PUNO', orientation, ...resultCode(null, 'Puño completo: DETENER prioritario') };

  if (isOpenHand(hand.landmarks, params.fingerExtensionRatio)) {
    if (orientation === 'CAMARA') {
      return { ...hand, gesture: 'PALMA_ABIERTA_CAMARA', orientation, ...resultCode(GESTURE_CODES.AVANZAR, 'Palma derecha abierta hacia la cámara', 0.9) };
    }
    if (orientation === 'ARRIBA') {
      return { ...hand, gesture: 'PALMA_ABIERTA_TECHO', orientation, ...resultCode(GESTURE_CODES.MIRAR_ARRIBA, 'Palma derecha abierta hacia el techo', 0.9) };
    }
    if (orientation === 'ABAJO') {
      return { ...hand, gesture: 'PALMA_ABIERTA_SUELO', orientation, ...resultCode(GESTURE_CODES.MIRAR_ABAJO, 'Palma derecha abierta hacia el suelo', 0.9) };
    }
  }

  if (thumbOnly(hand, params)) {
    const direction = displayVector(hand.landmarks, 1, 4);
    const horizontal = directionLabel(direction);
    if (horizontal === 'USUARIO_IZQUIERDA' && orientation === 'ABAJO') {
      return { ...hand, gesture: 'PULGAR_IZQUIERDA_PALMA_ABAJO', orientation, ...resultCode(GESTURE_CODES.GIRAR_PALA_IZQUIERDA, 'Pulgar user-left + palma hacia abajo', 0.9) };
    }
    if (horizontal === 'USUARIO_DERECHA' && orientation === 'ARRIBA') {
      return { ...hand, gesture: 'PULGAR_DERECHA_PALMA_ARRIBA', orientation, ...resultCode(GESTURE_CODES.GIRAR_PALA_DERECHA, 'Pulgar user-right + palma hacia arriba', 0.9) };
    }
  }

  if (indexOnly(hand)) {
    const direction = displayVector(hand.landmarks, 5, 8);
    if (isVerticalUp(direction)) {
      return { ...hand, gesture: 'INDICE_ARRIBA', orientation, ...resultCode(GESTURE_CODES.ACTIVAR_RUIDO, 'Índice derecho arriba', 0.85) };
    }
  }
  return neutralResult({ ...hand, orientation }, 'Mano derecha sin patrón válido');
}

function absent(handedness, reason) {
  return {
    gesture: 'AUSENTE', valid: false, handedness, code: null, name: null,
    reason, heuristicScore: 0, fist: false, ext: null,
  };
}

function stopResult(reason, flags = {}) {
  return {
    code: GESTURE_CODES.STOP,
    name: CODE_NAMES[GESTURE_CODES.STOP],
    reason,
    stop: true,
    interpretation: flags.interpretation ?? 'STOP',
  };
}

/** Arbitraje combinado. Un gesto individual válido no exige dos manos. */
export function classifyFrame({ hands = [], calibration = null, previous = null } = {}) {
  const leftRaw = hands.find((h) => handednessLabel(h?.handedness) === 'LEFT') ?? null;
  const rightRaw = hands.find((h) => handednessLabel(h?.handedness) === 'RIGHT') ?? null;
  const unknown = hands.filter((h) => handednessLabel(h?.handedness) === 'UNKNOWN');
  const left = leftRaw ? classifyLeftHand(leftRaw, calibration, previous?.left) : absent('LEFT', 'Mano izquierda ausente');
  const right = rightRaw ? classifyRightHand(rightRaw, calibration, previous?.right) : absent('RIGHT', 'Mano derecha ausente');
  const missingHands = [
    ...(!left.valid ? ['LEFT'] : []),
    ...(!right.valid ? ['RIGHT'] : []),
  ];
  const bothFists = Boolean(left.fist && right.fist);
  const anyFist = Boolean(left.fist || right.fist);
  const spiderLeft = left.gesture === 'SPIDER_MAN';
  const spiderRight = right.gesture === 'SPIDER_MAN';
  const spiderBoth = spiderLeft && spiderRight;
  const ambiguous = left.gesture === 'AMBIGUO' || right.gesture === 'AMBIGUO' || unknown.length > 0;
  const commandHands = [left, right].filter((hand) => hand.valid && hand.code !== null && hand.code !== 0);
  const conflict = commandHands.length > 1 || (left.gesture === 'PALMA_ABIERTA_CAMARA' && right.gesture === 'PALMA_ABIERTA_CAMARA');

  let result = null;
  if (anyFist) {
    result = stopResult(bothFists ? 'Ambos puños cerrados: DETENER prioritario' : 'Puño completo junto a otro gesto: DETENER prioritario', { interpretation: 'STOP' });
  } else if (ambiguous) {
    result = stopResult('Clasificación ambigua o lateralidad desconocida: DETENER', { interpretation: 'AMBIGUO' });
  } else if (spiderBoth) {
    result = {
      code: GESTURE_CODES.APAGAR,
      name: CODE_NAMES[GESTURE_CODES.APAGAR],
      reason: 'Spider-Man en ambas manos: APAGAR solo en simulación local',
      stop: false,
      interpretation: 'APAGAR_LOCAL',
    };
  } else if (spiderLeft || spiderRight) {
    result = stopResult('Spider-Man requiere ambas manos: DETENER', { interpretation: 'STOP' });
  } else if (conflict) {
    result = stopResult('Dos gestos incompatibles simultáneos: DETENER', { interpretation: 'CONFLICTO' });
  } else if (commandHands.length === 1) {
    const commandHand = commandHands[0];
    result = {
      code: commandHand.code,
      name: commandHand.name,
      reason: `${commandHand.gesture} (${commandHand.handedness === 'LEFT' ? 'izquierda' : 'derecha'})`,
      stop: false,
      interpretation: commandHand.handedness === 'LEFT' ? 'MOVIMIENTO' : 'MECANISMO',
    };
  } else {
    result = stopResult('No hay gesto válido: DETENER', { interpretation: 'STOP' });
  }

  if (blockedCode(result.code)) result = stopResult('Código reservado: DETENER', { interpretation: 'STOP' });
  const heuristicScore = Math.max(left.heuristicScore ?? 0, right.heuristicScore ?? 0);
  return {
    ...result,
    ambiguous,
    bothFists,
    conflict,
    missingHands,
    singleHanded: Boolean(Number(left.valid) + Number(right.valid) === 1),
    heuristicScore,
    hands: { left, right },
    nextPrevious: {
      left: { tilt: 0, depthActive: false },
      right: { pinch: false },
    },
  };
}
