/**
 * Motor de gestos: interpretación pura y determinista de landmarks.
 * No depende del DOM, cámara, MediaPipe, Fetch, WebSocket ni autenticación.
 * Salida: intención de movimiento independiente de la red.
 */

import { GESTURE_DEFAULTS, PROJECT_CONFIG } from './config.js';
import {
  validateLandmarks,
  palmSize,
  pinchRatio,
  depthSignal,
  fingerExtensionRatio,
  isFingerExtended,
  isFingerCurled,
  isFist,
  isOpenHand,

  isThumbUp,
  indexDirectionDegrees,
  handednessLabel,
  isFiniteNumber,
  normalizeAngleDegrees,
} from './geometry.js';
import { angleOffset, tiltDirection, pinchState } from './calibration.js';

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
  MIRAR_ARRIBA: 12,
  MIRAR_ABAJO: 13,
});

const CODE_NAMES = Object.freeze({
  0: 'DETENER', 1: 'AVANZAR', 2: 'GIRAR_IZQUIERDA', 3: 'RETROCEDER',
  4: 'GIRAR_DERECHA', 5: 'ACTIVAR_RUIDO', 6: 'VELOCIDAD', 8: 'LUZ',
  9: 'GIRAR_PALA_IZQUIERDA', 10: 'GIRAR_PALA_DERECHA',
  12: 'MIRAR_ARRIBA', 13: 'MIRAR_ABAJO',
});

function blockedCode(code) {
  return code !== null && (PROJECT_CONFIG.reservedCodes.includes(code) || PROJECT_CONFIG.excludedCodes.includes(code));
}

function resultCode(code, reason, heuristicScore = 0) {
  if (code === null) return { code: null, name: null, reason, heuristicScore };
  if (blockedCode(code)) return { code: null, name: null, reason: `Código bloqueado (${code})`, heuristicScore: 0 };
  return { code, name: CODE_NAMES[code] ?? null, reason, heuristicScore };
}

function safeParams(calibration) {
  return { ...GESTURE_DEFAULTS, ...(calibration?.params ?? {}) };
}

function handEntry(raw) {
  const handedness = handednessLabel(raw?.handedness);
  const landmarks = raw?.landmarks ?? null;
  const valid = Boolean(validateLandmarks(landmarks));
  return {
    handedness,
    handednessScore: isFiniteNumber(raw?.score) ? raw.score : null,
    landmarks,
    worldLandmarks: raw?.worldLandmarks ?? null,
    valid,
    fist: valid && isFist(landmarks, GESTURE_DEFAULTS.fingerCurlRatio),
  };
}

/** Clasificación de la mano izquierda anatómica: desplazamiento. */
export function classifyLeftHand(raw, calibration, previous = null) {
  const hand = handEntry(raw);
  if (!hand.valid || hand.handedness !== 'LEFT') {
    return { ...hand, gesture: 'INVALIDA', ...resultCode(null, hand.valid ? 'Lateralidad inconsistente' : 'Landmarks inválidos') };
  }
  const params = safeParams(calibration);
  const size = palmSize(hand.landmarks);
  const neutralPalmSize = calibration?.neutral?.LEFT?.palmSize ?? size;
  const depth = depthSignal(
    hand.landmarks,
    neutralPalmSize,
    {
      worldWeight: params.depthWorldWeight,
      scaleWeight: params.depthScaleWeight,
      worldLandmarks: hand.worldLandmarks,
    },
  );
  const offset = angleOffset(calibration, 'LEFT', hand.landmarks);
  const tilt = tiltDirection(offset ?? 0, params, previous?.tilt ?? 0);

  const depthActive = Math.abs(depth.value) >= (previous?.depthActive ? params.depthExit : params.depthEnter);
  const lateralActive = tilt !== 0;
  const lateralStrength = Math.min(1, Math.abs(offset ?? 0) / 45);

  if (depthActive && lateralActive && Math.abs(Math.abs(depth.value) - lateralStrength) < 0.18) {
    return {
      ...hand, gesture: 'AMBIGUO', tilt, depth: depth.value,
      ...resultCode(null, 'Inclinación y profundidad ambiguity; se requiere DETENER'),
      heuristicScore: 0,
    };
  }
  if (depthActive) {
    const code = depth.value > 0 ? GESTURE_CODES.AVANZAR : GESTURE_CODES.RETROCEDER;
    const heuristicScore = Math.min(1, Math.abs(depth.value)) * depth.confidence;
    const gesture = code === GESTURE_CODES.AVANZAR ? 'PALMA_ADELANTE' : 'PALMA_ATRAS';
    return { ...hand, gesture, tilt, depth: depth.value, ...resultCode(code, gesture, heuristicScore) };
  }
  if (lateralActive) {
    const code = tilt < 0 ? GESTURE_CODES.GIRAR_IZQUIERDA : GESTURE_CODES.GIRAR_DERECHA;
    const gesture = code === GESTURE_CODES.GIRAR_IZQUIERDA ? 'PALMA_IZQUIERDA' : 'PALMA_DERECHA';
    return {
      ...hand, gesture, tilt, depth: depth.value,
      ...resultCode(code, gesture, Math.min(1, lateralStrength) * 0.75),
    };
  }
  return {
    ...hand, gesture: 'NEUTRAL', tilt, depth: depth.value,
    ...resultCode(null, 'Palma neutra', 0),
  };
}

function indexDirectionCode(landmarks, calibration) {
  const raw = indexDirectionDegrees(landmarks);
  if (!isFiniteNumber(raw)) return null;
  const reference = calibration?.neutral?.RIGHT?.indexAngleDeg ?? -90;
  const delta = normalizeAngleDegrees(raw - reference);
  const magnitude = Math.abs(delta);
  if (magnitude <= 35) return GESTURE_CODES.MIRAR_ARRIBA;
  if (magnitude >= 145) return GESTURE_CODES.MIRAR_ABAJO;
  return delta < 0 ? GESTURE_CODES.GIRAR_PALA_IZQUIERDA : GESTURE_CODES.GIRAR_PALA_DERECHA;
}

/** Clasificación de la mano derecha anatómica: mecanismos (mutuamente excluyentes). */
export function classifyRightHand(raw, calibration, previous = null) {
  const hand = handEntry(raw);
  if (!hand.valid || hand.handedness !== 'RIGHT') {
    return { ...hand, gesture: 'INVALIDA', ...resultCode(null, hand.valid ? 'Lateralidad inconsistente' : 'Landmarks inválidos') };
  }
  const params = safeParams(calibration);
  const ratio = pinchRatio(hand.landmarks);
  const pinch = pinchState(ratio, params, Boolean(previous?.pinch));
  const ext = {
    thumb: isFingerExtended(hand.landmarks, 'thumb', params.fingerExtensionRatio),
    index: isFingerExtended(hand.landmarks, 'index', params.fingerExtensionRatio),
    middle: isFingerExtended(hand.landmarks, 'middle', params.fingerExtensionRatio),
    ring: isFingerExtended(hand.landmarks, 'ring', params.fingerExtensionRatio),
    pinky: isFingerExtended(hand.landmarks, 'pinky', params.fingerExtensionRatio),
  };
  const thumbExtended = isFingerExtended(hand.landmarks, 'thumb', params.fingerExtensionRatio);
  const fist = isFist(hand.landmarks, params.fingerCurlRatio) && !thumbExtended;
  const thumbUp = isThumbUp(hand.landmarks, {
    extensionRatio: params.fingerExtensionRatio,
    curlRatio: params.fingerCurlRatio,
  });
  const openHand = isOpenHand(hand.landmarks, params.fingerExtensionRatio);
  const common = { ...hand, pinch, ext, fist };

  // Orden explícito y excluyente: pulgar levantado, pinza y puño no se confunden.
  if (thumbUp) {
    return { ...common, gesture: 'PULGAR_ARRIBA', ...resultCode(GESTURE_CODES.VELOCIDAD, 'Pulgar levantado', 0.8) };
  }
  if (pinch && !ext.index && !fist) {
    return { ...common, gesture: 'PINZA', ...resultCode(GESTURE_CODES.ACTIVAR_RUIDO, 'Pinza pulgar-índice', 0.8) };
  }
  if (fist) {
    return { ...common, gesture: 'PUNO', ...resultCode(null, 'Puño: neutral de mecanismos', 0) };
  }
  if (openHand) {
    return { ...common, gesture: 'MANO_ABIERTA', ...resultCode(GESTURE_CODES.LUZ, 'Cinco dedos extendidos', 0.75) };
  }
  const onlyIndex = ext.index && !ext.middle && !ext.ring && !ext.pinky && !ext.thumb;
  if (onlyIndex) {
    const code = indexDirectionCode(hand.landmarks, calibration);
    if (code === null) return { ...common, gesture: 'AMBIGUO', ...resultCode(null, 'Dirección de índice no calculable') };
    const gesture = CODE_NAMES[code];
    return { ...common, gesture, ...resultCode(code, gesture, 0.75) };
  }
  if (ext.index && (ext.middle || ext.ring || ext.pinky)) {
    return { ...common, gesture: 'AMBIGUO', ...resultCode(null, 'Varios dedos extendidos sin patrón válido') };
  }
  const ratios = ['index', 'middle', 'ring', 'pinky'].map((k) => fingerExtensionRatio(hand.landmarks, k));
  if (ratios.some((v) => !isFiniteNumber(v))) {
    return { ...common, gesture: 'INVALIDA', ...resultCode(null, 'Ratios de dedos no finitos') };
  }
  return { ...common, gesture: 'NEUTRAL', ...resultCode(null, 'Mano neutra de mecanismos', 0) };
}

/**
 * Arbitraje del gesto combinado de ambas manos.
 * DETENER gana siempre; una mano neutral NO genera STOP.
 */
export function classifyFrame({ hands = [], calibration = null, previous = null } = {}) {
  const leftRaw = hands.find((h) => handednessLabel(h?.handedness) === 'LEFT') ?? null;
  const rightRaw = hands.find((h) => handednessLabel(h?.handedness) === 'RIGHT') ?? null;
  const unknown = hands.filter((h) => handednessLabel(h?.handedness) === 'UNKNOWN');

  const left = leftRaw
    ? classifyLeftHand(leftRaw, calibration, previous?.left)
    : { gesture: 'AUSENTE', valid: false, handedness: 'LEFT', code: null, name: null, reason: 'Mano izquierda ausente', heuristicScore: 0 };
  const right = rightRaw
    ? classifyRightHand(rightRaw, calibration, previous?.right)
    : { gesture: 'AUSENTE', valid: false, handedness: 'RIGHT', code: null, name: null, reason: 'Mano derecha ausente', heuristicScore: 0 };

  const missingHands = [
    ...(!left.valid ? ['LEFT'] : []),
    ...(!right.valid ? ['RIGHT'] : []),
  ];
  const bothFists = Boolean(left.fist || left.gesture === 'PUNO') && Boolean(right.fist || right.gesture === 'PUNO');
  const ambiguous = left.gesture === 'AMBIGUO' || right.gesture === 'AMBIGUO' || unknown.length > 0;
  const conflict = Boolean(left.code !== null && right.code !== null);

  let code = null;
  let name = null;
  let reason = 'Sin comando candidato';
  let stop = false;
  let interpretation = 'NEUTRAL';

  if (bothFists) {
    code = GESTURE_CODES.STOP;
    name = CODE_NAMES[code];
    reason = 'Ambos puños cerrados: DETENER prioritario';
    stop = true;
    interpretation = 'STOP';
  } else if (ambiguous) {
    code = GESTURE_CODES.STOP;
    name = CODE_NAMES[code];
    reason = 'Clasificación ambigua persistente: DETENER';
    stop = true;
    interpretation = 'AMBIGUO';
  } else if (conflict) {
    code = GESTURE_CODES.STOP;
    name = CODE_NAMES[code];
    reason = 'Dos comandos incompatibles simultáneos: DETENER';
    stop = true;
    interpretation = 'CONFLICTO';
  } else if (left.code !== null) {
    code = left.code;
    name = left.name;
    reason = `${left.gesture} (izquierda)`;
    interpretation = 'MOVIMIENTO';
  } else if (right.code !== null) {
    code = right.code;
    name = right.name;
    reason = `${right.gesture} (derecha)`;
    interpretation = 'MECANISMO';
  }

  if (code !== null && blockedCode(code)) {
    code = GESTURE_CODES.STOP;
    name = CODE_NAMES[code];
    reason = 'Código reservado o excluido: DETENER';
    stop = true;
    interpretation = 'STOP';
  }

  const heuristicScore = Math.max(left.heuristicScore ?? 0, right.heuristicScore ?? 0);

  return {
    code,
    name,
    reason,
    stop,
    ambiguous,
    bothFists,
    conflict,
    missingHands,
    interpretation,
    singleHanded: Boolean((left.valid ? 1 : 0) + (right.valid ? 1 : 0) === 1),
    heuristicScore,
    hands: { left, right },
    nextPrevious: {
      left: { tilt: left.tilt ?? 0, depthActive: Boolean(left.code === 1 || left.code === 3) },
      right: { pinch: Boolean(right.pinch) },
    },
  };
}
