/**
 * Calibración personalizada. Solo parámetros numéricos; nunca imágenes ni landmarks.
 * Define de forma inequívoca zona muerta e histéresis:
 *   - Con mando inactivo, se activa cuando |offset| > deadZone + hysteresis.
 *   - Con mando activo, se mantiene hasta que |offset| < deadZone.
 *   - Pinza: entra por debajo de pinchEnterRatio, sale por encima de pinchExitRatio.
 */

import { GESTURE_DEFAULTS } from './config.js';
import {
  palmOrientationDegrees,
  palmSize,
  palmWidth,
  indexDirectionDegrees,
  normalizeAngleDegrees,
  isFiniteNumber,
  palmNormal,
  correctPalmNormal,
} from './geometry.js';

export const NUMERIC_PARAMS = Object.freeze(Object.keys(GESTURE_DEFAULTS));

export function createCalibration(overrides = {}) {
  const params = { ...GESTURE_DEFAULTS };
  for (const key of NUMERIC_PARAMS) {
    if (overrides[key] !== undefined) {
      if (!isFiniteNumber(overrides[key])) throw new TypeError(`Parámetro no numérico: ${key}`);
      params[key] = overrides[key];
    }
  }
  validateThresholds(params);
  return {
    params,
    neutral: {
      LEFT: null,
      RIGHT: null,
    },
    calibratedAt: null,
  };
}

export function validateThresholds(params) {
  for (const key of NUMERIC_PARAMS) {
    if (!isFiniteNumber(params[key])) throw new TypeError(`Parámetro no numérico: ${key}`);
  }
  if (params.stableMs < 50 || params.stableMs > 5000) throw new RangeError('stableMs fuera de rango');
  if (params.trackingLostMs < 50 || params.trackingLostMs > 5000) throw new RangeError('trackingLostMs fuera de rango');
  if (params.deadZoneDegrees < 0 || params.deadZoneDegrees > 90) throw new RangeError('deadZoneDegrees fuera de rango');
  if (params.hysteresisDegrees < 0 || params.hysteresisDegrees > 90) throw new RangeError('hysteresisDegrees fuera de rango');
  if (params.pinchEnterRatio <= 0 || params.pinchExitRatio <= params.pinchEnterRatio) {
    throw new RangeError('pinchExitRatio debe ser mayor que pinchEnterRatio');
  }
  if (params.depthEnter <= 0 || params.depthExit <= 0 || params.depthExit >= params.depthEnter) {
    throw new RangeError('depthExit debe estar entre 0 y depthEnter');
  }
  if (params.fingerExtensionRatio <= params.fingerCurlRatio) {
    throw new RangeError('fingerExtensionRatio debe ser mayor que fingerCurlRatio');
  }
  if (params.fingerNaturalExtensionRatio <= params.fingerCurlRatio
    || params.fingerNaturalExtensionRatio > params.fingerExtensionRatio) {
    throw new RangeError('fingerNaturalExtensionRatio debe estar entre curl y extension');
  }
  if (params.fingerMinJointAngleDegrees < 90 || params.fingerMinJointAngleDegrees > 180) {
    throw new RangeError('fingerMinJointAngleDegrees fuera de rango');
  }
  if (params.thumbMinJointAngleDegrees < 90 || params.thumbMinJointAngleDegrees > 180) {
    throw new RangeError('thumbMinJointAngleDegrees fuera de rango');
  }
  if (params.dorsumFingerCurlRatio <= params.fingerCurlRatio || params.dorsumFingerCurlRatio >= 1) {
    throw new RangeError('dorsumFingerCurlRatio debe estar entre curl y 1');
  }
  if (params.dorsumFingerMaxJointAngleDegrees < 90 || params.dorsumFingerMaxJointAngleDegrees > 180) {
    throw new RangeError('dorsumFingerMaxJointAngleDegrees fuera de rango');
  }
  if (params.verticalThumbMaxLateralRatio <= 0 || params.verticalThumbMaxLateralRatio >= 0.8) {
    throw new RangeError('verticalThumbMaxLateralRatio debe separar las zonas vertical y lateral');
  }
  if (params.fistThumbMaxClusterRatio <= 0 || params.fistThumbMaxClusterRatio >= 1) {
    throw new RangeError('fistThumbMaxClusterRatio fuera de rango');
  }
  if (params.dorsumExteriorMinClusterRatio <= 0
    || params.dorsumExteriorMinClusterRatio >= params.fistThumbMaxClusterRatio) {
    throw new RangeError('dorsumExteriorMinClusterRatio debe ser menor que el umbral de puño');
  }
  if (params.dorsumCombinedFingerRatio <= params.fingerCurlRatio
    || params.dorsumCombinedFingerRatio >= 1) {
    throw new RangeError('dorsumCombinedFingerRatio fuera de rango');
  }
  if (params.dorsumCombinedFingerMaxProximalAngleDegrees < 90
    || params.dorsumCombinedFingerMaxProximalAngleDegrees > 150) {
    throw new RangeError('dorsumCombinedFingerMaxProximalAngleDegrees fuera de rango');
  }
  if (params.dorsumObliqueMaxSimilarity >= 0 || params.dorsumObliqueMaxSimilarity < -1) {
    throw new RangeError('dorsumObliqueMaxSimilarity fuera de rango');
  }
  if (params.dorsumObliqueMinVerticalComponent <= 0 || params.dorsumObliqueMinVerticalComponent >= 1) {
    throw new RangeError('dorsumObliqueMinVerticalComponent fuera de rango');
  }
  if (params.dorsumObliqueMinLateralComponent <= 0 || params.dorsumObliqueMinLateralComponent >= 1) {
    throw new RangeError('dorsumObliqueMinLateralComponent fuera de rango');
  }
  if (params.dorsumObliqueMinLateralRatio <= 0 || params.dorsumObliqueMinLateralRatio >= 1) {
    throw new RangeError('dorsumObliqueMinLateralRatio fuera de rango');
  }
  const weightSum = params.depthWorldWeight + params.depthScaleWeight;
  if (weightSum <= 0) throw new RangeError('Los pesos de profundidad no pueden ser cero');
  return true;
}

export function setParam(calibration, key, value) {
  if (!NUMERIC_PARAMS.includes(key)) throw new TypeError(`Parámetro desconocido: ${key}`);
  const next = { ...calibration.params, [key]: Number(value) };
  validateThresholds(next);
  return { ...calibration, params: next };
}

/** Captura la referencia neutral de una mano concreta. */
export function captureNeutral(calibration, handedness, landmarks, worldLandmarks = null) {
  const hand = handedness === 'LEFT' || handedness === 'RIGHT' ? handedness : null;
  if (!hand) return calibration;
  const orient = palmOrientationDegrees(landmarks);
  const size = palmSize(landmarks);
  const width = palmWidth(landmarks);
  const indexAngle = indexDirectionDegrees(landmarks);
  const rawNormal = palmNormal(worldLandmarks ?? landmarks);
  const normal = correctPalmNormal(rawNormal, handedness);
  if (![orient, size, width, indexAngle].every(isFiniteNumber) || !rawNormal || !normal) return calibration;
  return {
    ...calibration,
    neutral: {
      ...calibration.neutral,
      [hand]: {
        palmAngleDeg: orient,
        indexAngleDeg: indexAngle,
        palmSize: size,
        palmWidth: width,
        palmNormalRaw: rawNormal,
        palmNormal: normal,
      },
    },
    calibratedAt: Date.now(),
  };
}

export function resetCalibration(calibration) {
  return createCalibration(calibration.params);
}

export function isCalibrated(calibration, hands = ['LEFT', 'RIGHT']) {
  return hands.every((hand) => Boolean(calibration?.neutral?.[hand]));
}

/**
 * Captura ambas referencias como una operación atómica.
 * Devuelve null si no hay una captura geométricamente válida para las dos manos.
 */
export function captureNeutralPair(calibration, hands = []) {
  const detected = Array.isArray(hands) ? hands : [];
  if (!['LEFT', 'RIGHT'].every((hand) => detected.some((item) => item?.handedness === hand))) {
    return null;
  }
  let next = resetCalibration(calibration);
  for (const hand of ['LEFT', 'RIGHT']) {
    const item = detected.find((candidate) => candidate?.handedness === hand);
    next = captureNeutral(next, hand, item.landmarks, item.worldLandmarks);
  }
  return isCalibrated(next, ['LEFT', 'RIGHT']) ? next : null;
}

export function calibrationHoldReady(startedAt, now, holdMs) {
  return isFiniteNumber(startedAt)
    && isFiniteNumber(now)
    && isFiniteNumber(holdMs)
    && holdMs >= 0
    && now - startedAt >= holdMs;
}

/** Desplazamiento angular respecto a la referencia, en [-180, 180). */
export function angleOffset(calibration, handedness, landmarks) {
  const reference = calibration?.neutral?.[handedness];
  if (!reference) return null;
  const angle = palmOrientationDegrees(landmarks);
  if (!isFiniteNumber(angle)) return null;
  return normalizeAngleDegrees(angle - reference.palmAngleDeg);
}

/**
 * Clasificación direccional con zona muerta + histéresis.
 * previous: -1 (izquierda), 0 (neutral), 1 (derecha).
 */
export function tiltDirection(offsetDegrees, params, previous = 0) {
  if (!isFiniteNumber(offsetDegrees)) return 0;
  const magnitude = Math.abs(offsetDegrees);
  const sign = Math.sign(offsetDegrees);
  if (previous !== 0) return magnitude < params.deadZoneDegrees ? 0 : previous;
  if (magnitude <= params.deadZoneDegrees + params.hysteresisDegrees) return 0;
  return sign;
}

/** Pinza con histéresis. previous: boolean. */
export function pinchState(ratio, params, previous = false) {
  if (!isFiniteNumber(ratio)) return false;
  if (previous) return ratio <= params.pinchExitRatio;
  return ratio < params.pinchEnterRatio;
}

/** Serializa únicamente parámetros numéricos; ningún dato biométrico. */
export function serializeCalibration(calibration) {
  return JSON.stringify({ version: 1, params: { ...calibration.params } });
}

export function deserializeCalibration(json) {
  const parsed = JSON.parse(json);
  if (!parsed || parsed.version !== 1 || !parsed.params) throw new TypeError('Calibración no válida');
  return createCalibration(parsed.params);
}
