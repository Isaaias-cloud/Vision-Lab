/**
 * Motor de gestos CV-06.2.9: interpretación pura y determinista de landmarks.
 * La clasificación usa lateralidad anatómica de MediaPipe; el espejo solo
 * afecta la presentación. No depende de DOM, cámara, red ni autenticación.
 */

import { GESTURE_DEFAULTS, PROJECT_CONFIG } from './config.js';
import {
  validateLandmarks,
  isFingerExtended,
  isFingerCurled,
  isFist,
  isNaturallyOpenHand,
  fingerExtensionRatio,
  fingerExtensionRatio3d,
  fingerJointAngles,
  fingerJointAngles3d,
  palmOrientationDegrees,
  palmNormal,
  correctPalmNormal,
  dot3d,
  dot2d,
  normalize2d,
  sub2d,
  thumbFoldMetrics,
  vectorAngleDegrees,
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

function fingerState(landmarks, params, worldLandmarks = null) {
  const details = {};
  for (const key of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
    const ratio = fingerExtensionRatio(landmarks, key);
    const angles = fingerJointAngles(landmarks, key);
    const worldRatio = worldLandmarks ? fingerExtensionRatio3d(worldLandmarks, key) : Number.NaN;
    const worldAngles = worldLandmarks ? fingerJointAngles3d(worldLandmarks, key) : { proximal: Number.NaN, distal: Number.NaN };
    const worldCurled = Number.isFinite(worldRatio)
      && worldRatio <= params.dorsumFingerCurlRatio
      && worldAngles.proximal <= params.dorsumFingerMaxJointAngleDegrees
      && worldAngles.distal <= params.dorsumFingerMaxJointAngleDegrees;
    const minimum = key === 'thumb' ? params.thumbMinJointAngleDegrees : params.fingerMinJointAngleDegrees;
    const strict = isFingerExtended(landmarks, key, params.fingerExtensionRatio);
    const natural = isFingerExtended(landmarks, key, params.fingerNaturalExtensionRatio)
      && angles.proximal >= minimum && angles.distal >= minimum;
    details[key] = {
      ratio,
      proximalAngle: angles.proximal,
      distalAngle: angles.distal,
      worldRatio,
      worldProximalAngle: worldAngles.proximal,
      worldDistalAngle: worldAngles.distal,
      worldCurled,
      strict,
      natural,
      status: natural ? 'EXTENDIDO' : ratio < params.fingerCurlRatio ? 'FLEXIONADO' : 'AMBIGUO',
    };
  }
  return {
    thumb: details.thumb.strict,
    index: details.index.strict,
    middle: details.middle.strict,
    ring: details.ring.strict,
    pinky: details.pinky.strict,
    details,
  };
}

function handEntry(raw, params) {
  const handedness = handednessLabel(raw?.handedness);
  const landmarks = raw?.landmarks ?? null;
  const valid = Boolean(validateLandmarks(landmarks));
  const worldLandmarks = raw?.worldLandmarks ?? null;
  const ext = valid ? fingerState(landmarks, params, worldLandmarks) : null;
  const entry = {
    handedness,
    handednessScore: isFiniteNumber(raw?.score) ? raw.score : null,
    landmarks,
    worldLandmarks,
    valid,
    ext,
    fist: valid && isFist(landmarks, params.fingerCurlRatio),
  };
  entry.thumbFoldMetrics = valid ? thumbFoldMetrics(landmarks, worldLandmarks) : null;
  entry.thumbExtended = valid && thumbClearlyExtended(entry, params);
  entry.fistLike = valid && (entry.fist || (fourCurled(entry, params) && !entry.thumbExtended));
  return entry;
}

function palmOrientationDetails(hand, calibration, params = GESTURE_DEFAULTS) {
  if (!hand.valid) return { orientation: 'AMBIGUA', normal: null, similarity: Number.NaN, reason: 'Landmarks inválidos' };
  const rawNormal = palmNormal(hand.worldLandmarks ?? hand.landmarks);
  const normal = correctPalmNormal(rawNormal, hand.handedness);
  if (!normal) return { orientation: 'AMBIGUA', rawNormal, normal: null, similarity: Number.NaN, reason: 'Normal de palma no calculable' };
  const reference = calibration?.neutral?.[hand.handedness]?.palmNormal;
  // La referencia neutral usa la misma normal corregida por lateralidad. Así
  // el winding anatómico de LEFT no altera la tabla de comandos.
  // En el modo integrado la calibración puede estar vacía al arrancar. El
  // El fallback conserva el marco anatómico validado en DT06.4.3: LEFT usa
  // -Z después de corregir su winding y RIGHT usa +Z. La lateralidad se
  // corrige aquí, no en los códigos del catálogo.
  const canonicalCameraNormal = { x: 0, y: 0, z: hand.handedness === 'LEFT' ? -1 : 1 };
  const cameraSimilarity = reference ? dot3d(normal, reference) : dot3d(normal, canonicalCameraNormal);
  // La referencia neutral se captura con la palma hacia la cámara. El signo
  // se conserva: el valor negativo identifica el dorso, no una cámara válida.
  const dorsalOblique = cameraSimilarity <= params.dorsumObliqueMaxSimilarity
    && normal.y >= params.dorsumObliqueMinVerticalComponent;
  if (cameraSimilarity >= 0.62) {
    return { orientation: 'CAMARA', rawNormal, normal, similarity: cameraSimilarity, dorsalOblique, reason: 'Normal compatible con referencia de cámara' };
  }
  if (cameraSimilarity <= -0.62) {
    return { orientation: 'DORSO', rawNormal, normal, similarity: cameraSimilarity, dorsalOblique, reason: 'Normal opuesta a la referencia: dorso hacia la cámara' };
  }
  // Convención MediaPipe: Y crece hacia abajo; la normal se interpreta
  // respecto al mundo para distinguir techo/suelo, no respecto al espejo.
  if (normal.y <= -0.55) return { orientation: 'ARRIBA', rawNormal, normal, similarity: cameraSimilarity, dorsalOblique, reason: 'Componente Y corregida de normal hacia arriba' };
  if (normal.y >= 0.55) return { orientation: 'ABAJO', rawNormal, normal, similarity: cameraSimilarity, dorsalOblique, reason: dorsalOblique ? 'Normal oblicua opuesta a la referencia; banda DORSO_OBLICUO' : 'Componente Y corregida de normal hacia abajo' };
  return { orientation: 'LATERAL', rawNormal, normal, similarity: cameraSimilarity, dorsalOblique, reason: 'Normal lateral o ambigua para la tabla' };
}

function palmOrientation(hand, calibration) {
  return palmOrientationDetails(hand, calibration).orientation;
}

function withDiagnostics(hand, orientationDetails) {
  return {
    ...hand,
    orientation: orientationDetails.orientation,
    palmNormal: orientationDetails.normal,
    palmNormalRaw: orientationDetails.rawNormal,
    palmNormalSimilarity: orientationDetails.similarity,
    dorsalOblique: Boolean(orientationDetails.dorsalOblique),
    palmAngleDegrees: palmOrientationDegrees(hand.landmarks),
    orientationReason: orientationDetails.reason,
  };
}

function displayVector(landmarks, from, to) {
  const vector = sub2d(landmarks[from], landmarks[to]);
  // El video es espejo: invertimos X solo para describir izquierda/derecha
  // del usuario; la lateralidad anatómica no se invierte.
  return { x: -vector.x, y: vector.y };
}

function localThumbVector(landmarks) {
  if (!landmarks || landmarks.length < 10) return null;
  const displayPoint = (point) => ({ x: -point.x, y: point.y });
  const wrist = displayPoint(landmarks[0]);
  const middle = displayPoint(landmarks[9]);
  const forward = normalize2d({ x: middle.x - wrist.x, y: middle.y - wrist.y });
  const thumb = displayVector(landmarks, 1, 4);
  if (!forward || !thumb) return null;
  const lateral = { x: -forward.y, y: forward.x };
  return {
    x: dot2d(thumb, lateral),
    y: dot2d(thumb, forward),
  };
}

function directionLabel(vector) {
  if (!vector || !Number.isFinite(vector.x) || !Number.isFinite(vector.y)) return null;
  if (Math.abs(vector.x) <= Math.abs(vector.y) * 0.8) return null;
  return vector.x < 0 ? 'USUARIO_IZQUIERDA' : 'USUARIO_DERECHA';
}

function isVerticalUp(vector) {
  return Boolean(vector && vector.y < -Math.abs(vector.x) * 0.8);
}

function verticalThumbDetails(vector, params) {
  if (!vector || !Number.isFinite(vector.x) || !Number.isFinite(vector.y)) {
    return { direction: 'AMBIGUO', angleDegrees: Number.NaN, lateralRatio: Number.POSITIVE_INFINITY };
  }
  const verticalMagnitude = Math.abs(vector.y);
  const lateralRatio = verticalMagnitude > 1e-9
    ? Math.abs(vector.x) / verticalMagnitude
    : Number.POSITIVE_INFINITY;
  const angleDegrees = vectorAngleDegrees(vector);
  if (lateralRatio > params.verticalThumbMaxLateralRatio) {
    return { direction: 'AMBIGUO', angleDegrees, lateralRatio };
  }
  if (vector.y < 0) return { direction: 'ARRIBA', angleDegrees, lateralRatio };
  if (vector.y > 0) return { direction: 'ABAJO', angleDegrees, lateralRatio };
  return { direction: 'AMBIGUO', angleDegrees, lateralRatio };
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

function thumbClearlyExtended(hand, params) {
  const detail = hand.ext?.details?.thumb;
  const metrics = hand.thumbFoldMetrics;
  if (!detail || !metrics) return false;
  const angular = Number.isFinite(detail.proximalAngle)
    && Number.isFinite(detail.distalAngle)
    && detail.proximalAngle >= params.thumbMinJointAngleDegrees
    && detail.distalAngle >= params.thumbMinJointAngleDegrees;
  const separated = Number.isFinite(metrics.tipToFingerClusterRatio)
    && metrics.tipToFingerClusterRatio > params.fistThumbMaxClusterRatio;
  const direction = displayVector(hand.landmarks, 1, 4);
  const horizontal = directionLabel(direction) !== null;
  const vertical = verticalThumbDetails(direction, params).direction !== 'AMBIGUO';
  // Un pulgar lateral puede proyectarse cerca del centro del grupo de dedos;
  // en ese caso la dirección lateral coherente es la evidencia complementaria.
  return detail.ratio >= params.fingerExtensionRatio
    && angular
    && (separated || horizontal)
    && (horizontal || vertical);
}

function dorsalFingerEvidenceDetails(hand, params) {
  if (!hand.ext?.details) return [];
  return ['index', 'middle', 'ring', 'pinky'].map((key) => {
    const detail = hand.ext.details[key];
    const conventional = isFingerCurled(hand.landmarks, key, params.fingerCurlRatio);
    const world = Number.isFinite(detail.worldRatio)
      && detail.worldRatio <= params.dorsumFingerCurlRatio
      && Number.isFinite(detail.worldProximalAngle)
      && Number.isFinite(detail.worldDistalAngle)
      && detail.worldProximalAngle <= params.dorsumFingerMaxJointAngleDegrees
      && detail.worldDistalAngle <= params.dorsumFingerMaxJointAngleDegrees;
    const combined2d = Number.isFinite(detail.ratio)
      && Number.isFinite(detail.proximalAngle)
      && detail.ratio <= params.dorsumCombinedFingerRatio
      && detail.proximalAngle <= params.dorsumCombinedFingerMaxProximalAngleDegrees;
    return {
      key,
      conventional,
      world,
      combined2d,
      evidence: conventional || world || combined2d,
    };
  });
}

function thumbOnly(hand, params) {
  return Boolean(hand.thumbExtended && fourCurled(hand, params));
}

function dorsalThumbEvidence(hand, params, { allowOblique = false } = {}) {
  const detail = hand.ext?.details?.thumb;
  const metrics = hand.thumbFoldMetrics;
  const localVector = localThumbVector(hand.landmarks);
  const localDirection = exteriorDirectionLabel(localVector, hand.handedness);
  const localObliqueDirection = exteriorObliqueDirectionLabel(localVector, hand.handedness, params);
  const thumbExtended = Boolean(detail
    && Number.isFinite(detail.ratio)
    && detail.ratio >= params.fingerExtensionRatio
    && Number.isFinite(detail.proximalAngle)
    && Number.isFinite(detail.distalAngle)
    && detail.proximalAngle >= params.thumbMinJointAngleDegrees
    && detail.distalAngle >= params.thumbMinJointAngleDegrees);
  const separated = Boolean(metrics
    && ((Number.isFinite(metrics.tipToFingerClusterRatio)
      && metrics.tipToFingerClusterRatio > params.dorsumExteriorMinClusterRatio)
      // En el dorso, la proyección del grupo de dedos puede acercarse al
      // pulgar aunque el pulgar siga claramente extendido. La distancia al
      // índice es una segunda medida normalizada, no una excepción global.
      || (Number.isFinite(metrics.tipToIndexRatio)
        && metrics.tipToIndexRatio > params.dorsumExteriorMinClusterRatio)));
  return {
    thumbExtended,
    separated,
    localDirection,
    localObliqueDirection,
    localExterior: localDirection === 'EXTERIOR'
      || (allowOblique && localObliqueDirection === 'EXTERIOR'),
    fingers: dorsalFingerEvidenceDetails(hand, params),
  };
}

function dorsalExteriorThumbOnly(hand, params, orientation = hand.orientation, allowOblique = false) {
  if (orientation !== 'DORSO' && !allowOblique) return false;
  const evidence = dorsalThumbEvidence(hand, params, { allowOblique });
  return evidence.thumbExtended
    && evidence.separated
    && evidence.localExterior
    && evidence.fingers.every((item) => item.evidence);
}

function dorsalThumbRejectionReason(hand, params) {
  if (hand.orientation !== 'DORSO' && !hand.dorsalOblique) return null;
  if (!hand.ext?.thumb) return null;
  const evidence = dorsalThumbEvidence(hand, params, { allowOblique: Boolean(hand.dorsalOblique) });
  if (!evidence.thumbExtended) return 'DORSO: pulgar recogido o ambiguo';
  if (!evidence.separated) return 'DORSO: separación del pulgar insuficiente o ambigua';
  if (!evidence.localExterior) {
    return 'DORSO: dirección exterior del pulgar insuficiente o ambigua';
  }
  if (!evidence.fingers.every((item) => item.evidence)) {
    return 'DORSO: flexión combinada 2D/3D insuficiente o ambigua';
  }
  return null;
}

function exteriorDirectionLabel(vector, handedness) {
  if (!vector || !Number.isFinite(vector.x) || !Number.isFinite(vector.y)) return null;
  // Solo para el gesto dorsal exterior: permite hasta ~66° desde el eje
  // lateral, manteniendo una componente lateral verificable y sin tocar 4/9/8.
  if (Math.abs(vector.x) < 0.08 || Math.abs(vector.x) < Math.abs(vector.y) * 0.45) return null;
  const exterior = handedness === 'LEFT' ? vector.x < 0 : vector.x > 0;
  return exterior ? 'EXTERIOR' : 'INTERIOR';
}

function exteriorObliqueDirectionLabel(vector, handedness, params) {
  if (!vector || !Number.isFinite(vector.x) || !Number.isFinite(vector.y)) return null;
  if (Math.abs(vector.x) < params.dorsumObliqueMinLateralComponent
    || Math.abs(vector.x) < Math.abs(vector.y) * params.dorsumObliqueMinLateralRatio) return null;
  const exterior = handedness === 'LEFT' ? vector.x < 0 : vector.x > 0;
  return exterior ? 'EXTERIOR' : 'INTERIOR';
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
  const orientationDetails = palmOrientationDetails(hand, calibration, params);
  const orientation = orientationDetails.orientation;
  const dorsalEvidence = dorsalThumbEvidence(hand, params);
  const dorsalExterior = dorsalExteriorThumbOnly(hand, params, orientation);
  const diagnosticHand = withDiagnostics({
    ...hand,
    dorsalExteriorEvidence: dorsalExterior,
    dorsalFingerEvidence: dorsalEvidence.fingers,
  }, orientationDetails);
  const spider = spiderResult(hand, calibration);
  if (hand.fistLike && !dorsalExterior) {
    const dorsalReason = dorsalThumbRejectionReason(diagnosticHand, params);
    return {
      ...diagnosticHand,
      gesture: 'PUNO',
      ...resultCode(null, dorsalReason ?? 'Puño cerrado o pulgar ambiguo: DETENER prioritario'),
    };
  }
  if (spider) return { ...withDiagnostics(spider, orientationDetails), orientation };

  const naturallyOpen = isNaturallyOpenHand(hand.landmarks, {
    ratio: params.fingerNaturalExtensionRatio,
    fingerMinJointAngle: params.fingerMinJointAngleDegrees,
    thumbMinJointAngle: params.thumbMinJointAngleDegrees,
  });
  if (naturallyOpen && orientation === 'CAMARA') {
    return { ...diagnosticHand, gesture: 'PALMA_ABIERTA_CAMARA', ...resultCode(GESTURE_CODES.RETROCEDER, 'Palma izquierda abierta hacia la cámara', 0.9) };
  }

  if (dorsalExterior && orientation === 'DORSO') {
    const localDirection = exteriorDirectionLabel(localThumbVector(hand.landmarks), hand.handedness);
    if (localDirection === 'EXTERIOR') {
      return { ...diagnosticHand, gesture: 'PULGAR_IZQUIERDA_DORSO_CAMARA', ...resultCode(GESTURE_CODES.GIRAR_IZQUIERDA, 'Pulgar exterior user-left + dorso hacia la cámara', 0.9) };
    }
  }

  if (thumbOnly(hand, params)) {
    const direction = displayVector(hand.landmarks, 1, 4);
    const horizontal = directionLabel(direction);
    if (horizontal === 'USUARIO_DERECHA' && orientation === 'CAMARA') {
      return { ...diagnosticHand, gesture: 'PULGAR_DERECHA_CAMARA', ...resultCode(GESTURE_CODES.GIRAR_DERECHA, 'Pulgar interior user-right + palma hacia la cámara', 0.9) };
    }
    if (isVerticalUp(direction)) {
      return { ...diagnosticHand, gesture: 'PULGAR_ARRIBA', ...resultCode(GESTURE_CODES.LUZ, 'Pulgar izquierdo arriba', 0.85) };
    }
  }

  if (indexOnly(hand)) {
    const direction = displayVector(hand.landmarks, 5, 8);
    if (isVerticalUp(direction)) {
      return { ...diagnosticHand, gesture: 'INDICE_ARRIBA', ...resultCode(GESTURE_CODES.VELOCIDAD, 'Índice izquierdo arriba', 0.85) };
    }
  }
  const dorsalReason = dorsalThumbRejectionReason(diagnosticHand, params);
  return neutralResult(diagnosticHand, dorsalReason ?? (naturallyOpen
    ? `Palma abierta rechazada: orientación ${orientation} (${orientationDetails.reason})`
    : 'Mano izquierda sin patrón válido'));
}

/** Clasificación de la mano derecha anatómica. */
export function classifyRightHand(raw, calibration, previous = null) {
  const params = safeParams(calibration);
  const hand = handEntry(raw, params);
  if (!hand.valid || hand.handedness !== 'RIGHT') {
    return invalidResult(hand, hand.valid ? 'Lateralidad inconsistente' : 'Landmarks inválidos');
  }
  const orientationDetails = palmOrientationDetails(hand, calibration, params);
  const orientation = orientationDetails.orientation;
  const dorsalEvidence = dorsalThumbEvidence(hand, params, { allowOblique: orientationDetails.dorsalOblique });
  const dorsalExterior = dorsalExteriorThumbOnly(hand, params, orientation, orientationDetails.dorsalOblique);
  const diagnosticHand = withDiagnostics({
    ...hand,
    dorsalOblique: Boolean(orientationDetails.dorsalOblique),
    dorsalExteriorEvidence: dorsalExterior,
    dorsalFingerEvidence: dorsalEvidence.fingers,
  }, orientationDetails);
  const spider = spiderResult(hand, calibration);
  if (hand.fistLike && !dorsalExterior) {
    const dorsalReason = dorsalThumbRejectionReason(diagnosticHand, params);
    return {
      ...diagnosticHand,
      gesture: 'PUNO',
      ...resultCode(null, dorsalReason ?? 'Puño cerrado o pulgar ambiguo: DETENER prioritario'),
    };
  }
  if (spider) return { ...withDiagnostics(spider, orientationDetails), orientation };

  const naturallyOpen = isNaturallyOpenHand(hand.landmarks, {
    ratio: params.fingerNaturalExtensionRatio,
    fingerMinJointAngle: params.fingerMinJointAngleDegrees,
    thumbMinJointAngle: params.thumbMinJointAngleDegrees,
  });
  if (naturallyOpen) {
    if (orientation === 'CAMARA') {
      return { ...diagnosticHand, gesture: 'PALMA_ABIERTA_CAMARA', ...resultCode(GESTURE_CODES.AVANZAR, 'Palma derecha abierta hacia la cámara', 0.9) };
    }
  }

  if (dorsalExterior && (orientation === 'DORSO' || orientationDetails.dorsalOblique)) {
    return { ...diagnosticHand, gesture: 'PULGAR_DERECHA_DORSO_CAMARA', ...resultCode(GESTURE_CODES.GIRAR_PALA_DERECHA, orientationDetails.dorsalOblique ? 'Pulgar exterior user-right + dorso oblicuo hacia la cámara' : 'Pulgar exterior user-right + dorso hacia la cámara', 0.9) };
  }

  if (thumbOnly(hand, params)) {
    const direction = displayVector(hand.landmarks, 1, 4);
    const horizontal = directionLabel(direction);
    // 2/4 son comandos de giro del vehículo y también deben poder iniciarse
    // con la mano derecha cuando el usuario mantiene la misma dirección
    // anatómica. La rama anterior solo los resolvía en LEFT; aquí no se
    // cambian códigos ni se toca la rama LEFT. La orientación conserva la
    // pareja original: 4 con palma y 2 con dorso.
    if (horizontal === 'USUARIO_DERECHA' && orientation === 'CAMARA') {
      return { ...diagnosticHand, gesture: 'PULGAR_DERECHA_CAMARA', ...resultCode(GESTURE_CODES.GIRAR_DERECHA, 'Pulgar user-right + palma hacia la cámara', 0.9) };
    }
    if (horizontal === 'USUARIO_IZQUIERDA' && orientation === 'DORSO') {
      return { ...diagnosticHand, gesture: 'PULGAR_IZQUIERDA_DORSO_CAMARA', ...resultCode(GESTURE_CODES.GIRAR_IZQUIERDA, 'Pulgar user-left + dorso hacia la cámara', 0.9) };
    }
    if (horizontal === 'USUARIO_IZQUIERDA' && orientation === 'CAMARA') {
      return { ...diagnosticHand, gesture: 'PULGAR_IZQUIERDA_CAMARA', ...resultCode(GESTURE_CODES.GIRAR_PALA_IZQUIERDA, 'Pulgar exterior user-left + palma hacia la cámara', 0.9) };
    }
    const vertical = verticalThumbDetails(direction, params);
    if (vertical.direction === 'ARRIBA') {
      return { ...diagnosticHand, gesture: 'PULGAR_DERECHO_ARRIBA', ...resultCode(GESTURE_CODES.MIRAR_ARRIBA, 'Pulgar derecho arriba; cuatro dedos flexionados', 0.88) };
    }
    if (vertical.direction === 'ABAJO') {
      return { ...diagnosticHand, gesture: 'PULGAR_DERECHO_ABAJO', ...resultCode(GESTURE_CODES.MIRAR_ABAJO, 'Pulgar derecho abajo; cuatro dedos flexionados', 0.88) };
    }
  }

  if (indexOnly(hand)) {
    const direction = displayVector(hand.landmarks, 5, 8);
    if (isVerticalUp(direction)) {
      return { ...diagnosticHand, gesture: 'INDICE_ARRIBA', ...resultCode(GESTURE_CODES.ACTIVAR_RUIDO, 'Índice derecho arriba', 0.85) };
    }
  }
  const dorsalReason = dorsalThumbRejectionReason(diagnosticHand, params);
  return neutralResult(diagnosticHand, dorsalReason ?? (naturallyOpen
    ? `Palma abierta rechazada: orientación ${orientation} (${orientationDetails.reason})`
    : 'Mano derecha sin patrón válido'));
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

function diagnosticHand(hand) {
  const thumbVector = hand.valid && hand.landmarks ? displayVector(hand.landmarks, 1, 4) : null;
  const thumbLocalVector = hand.valid && hand.landmarks ? localThumbVector(hand.landmarks) : null;
  const thumbVertical = verticalThumbDetails(thumbVector, GESTURE_DEFAULTS);
  const thumbMetrics = hand.thumbFoldMetrics ?? null;
  const effectiveFistLike = Boolean(hand.fistLike && !hand.dorsalExteriorEvidence);
  return {
    detected: Boolean(hand.valid),
    handedness: hand.handedness,
    fingers: hand.ext?.details ?? {},
    thumbVector,
    thumbDirection: directionLabel(thumbVector) ?? 'NO_HORIZONTAL',
    thumbAngleDegrees: vectorAngleDegrees(thumbVector),
    thumbVerticalDirection: thumbVertical.direction,
    thumbVerticalAngleDegrees: thumbVertical.angleDegrees,
    thumbVerticalLateralRatio: thumbVertical.lateralRatio,
    thumbVerticalMaxLateralRatio: GESTURE_DEFAULTS.verticalThumbMaxLateralRatio,
    thumbState: hand.dorsalExteriorEvidence
      ? 'EXTENDIDO_EXTERIOR_DORSAL'
      : effectiveFistLike ? 'RECOGIDO_O_AMBIGUO' : hand.thumbExtended ? 'EXTENDIDO' : 'AMBIGUO',
    thumbExtendedEvidence: Boolean(hand.thumbExtended || hand.dorsalExteriorEvidence),
    thumbFoldMetrics: thumbMetrics,
    dorsalExteriorEvidence: Boolean(hand.dorsalExteriorEvidence),
    dorsalOblique: Boolean(hand.dorsalOblique),
    dorsalFingerEvidence: hand.dorsalFingerEvidence ?? null,
    fistLike: effectiveFistLike,
    thumbLocalVector,
    thumbLocalDirection: thumbLocalVector
      ? (thumbLocalVector.x < 0 ? 'LOCAL_IZQUIERDA' : 'LOCAL_DERECHA') : 'NO_LOCAL',
    thumbDorsumToleranceDegrees: 65.8,
    thumbDorsumObliqueMinLateralComponent: GESTURE_DEFAULTS.dorsumObliqueMinLateralComponent,
    thumbDorsumObliqueMinLateralRatio: GESTURE_DEFAULTS.dorsumObliqueMinLateralRatio,
    palmAngleDegrees: hand.palmAngleDegrees ?? Number.NaN,
    palmNormalRaw: hand.palmNormalRaw ?? null,
    palmNormal: hand.palmNormal ?? null,
    palmNormalSimilarity: hand.palmNormalSimilarity ?? Number.NaN,
    orientation: hand.orientation ?? 'AUSENTE',
    orientationBand: hand.dorsalOblique ? 'DORSO_OBLICUO' : (hand.orientation ?? 'AUSENTE'),
    gesture: hand.gesture ?? 'AUSENTE',
    code: hand.code ?? null,
    rejectionReason: hand.code === null ? (hand.reason ?? 'Sin candidato') : null,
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
  const leftFist = Boolean(left.fistLike && !left.dorsalExteriorEvidence);
  const rightFist = Boolean(right.fistLike && !right.dorsalExteriorEvidence);
  const bothFists = Boolean(leftFist && rightFist);
  const anyFist = Boolean(leftFist || rightFist);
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
  const optionalMissing = result.code !== null && result.code !== 0 && commandHands.length === 1
    ? missingHands.filter((hand) => hand !== commandHands[0].handedness)
    : [];
  return {
    ...result,
    ambiguous,
    bothFists,
    conflict,
    missingHands,
    singleHanded: Boolean(Number(left.valid) + Number(right.valid) === 1),
    heuristicScore,
    hands: { left, right },
    diagnostic: {
      hands: { left: diagnosticHand(left), right: diagnosticHand(right) },
      candidate: {
        gesture: result.name ?? result.interpretation ?? '—',
        code: result.code ?? null,
        reason: result.reason,
        stabilizationMs: 0,
      },
      optionalMissing,
    },
    nextPrevious: {
      left: { tilt: 0, depthActive: false },
      right: { pinch: false },
    },
  };
}
