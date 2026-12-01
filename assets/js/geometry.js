/**
 * Geometría pura para clasificación de gestos.
 * Sin DOM, cámara, Fetch, WebSocket ni MediaPipe. Todas las entradas son datos.
 */

export const LANDMARK_INDEX = Object.freeze({
  WRIST: 0,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_TIP: 20,
});

export const FINGERS = Object.freeze({
  index: Object.freeze({ mcp: 5, pip: 6, dip: 7, tip: 8 }),
  middle: Object.freeze({ mcp: 9, pip: 10, dip: 11, tip: 12 }),
  ring: Object.freeze({ mcp: 13, pip: 14, dip: 15, tip: 16 }),
  pinky: Object.freeze({ mcp: 17, pip: 18, dip: 19, tip: 20 }),
  thumb: Object.freeze({ mcp: 1, pip: 2, dip: 3, tip: 4 }),
});

export function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

export function isValidLandmark(point) {
  return Boolean(point)
    && typeof point === 'object'
    && isFiniteNumber(point.x)
    && isFiniteNumber(point.y)
    && (point.z === undefined || isFiniteNumber(point.z));
}

/** Rechaza landmarks ausentes, incompletos, NaN/Infinity y escalas degeneradas. */
export function validateLandmarks(points, expected = 21) {
  if (!Array.isArray(points) || points.length !== expected) return null;
  for (let i = 0; i < expected; i += 1) {
    if (!isValidLandmark(points[i])) return null;
  }
  const a = points[LANDMARK_INDEX.WRIST];
  const b = points[LANDMARK_INDEX.MIDDLE_MCP];
  if (distance2d(a, b) < 1e-9) return null;
  return points;
}

export function distance2d(a, b) {
  if (!isValidLandmark(a) || !isValidLandmark(b)) return Number.NaN;
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function distance3d(a, b) {
  if (!isValidLandmark(a) || !isValidLandmark(b)) return Number.NaN;
  const az = isFiniteNumber(a.z) ? a.z : 0;
  const bz = isFiniteNumber(b.z) ? b.z : 0;
  return Math.hypot(b.x - a.x, b.y - a.y, bz - az);
}

export function sub2d(a, b) {
  return { x: b.x - a.x, y: b.y - a.y };
}

export function sub3d(a, b) {
  return {
    x: b.x - a.x,
    y: b.y - a.y,
    z: (isFiniteNumber(b.z) ? b.z : 0) - (isFiniteNumber(a.z) ? a.z : 0),
  };
}

export function dot2d(a, b) {
  return a.x * b.x + a.y * b.y;
}

export function dot3d(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross2d(a, b) {
  return a.x * b.y - a.y * b.x;
}

export function cross3d(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function norm2d(v) {
  return Math.hypot(v.x, v.y);
}

export function norm3d(v) {
  return Math.hypot(v.x, v.y, v.z);
}

export function normalize2d(v) {
  const n = norm2d(v);
  if (!Number.isFinite(n) || n < 1e-12) return null;
  return { x: v.x / n, y: v.y / n };
}

export function normalize3d(v) {
  const n = norm3d(v);
  if (!Number.isFinite(n) || n < 1e-12) return null;
  return { x: v.x / n, y: v.y / n, z: v.z / n };
}

export function angleBetween2d(a, b) {
  const na = normalize2d(a);
  const nb = normalize2d(b);
  if (!na || !nb) return Number.NaN;
  const cosine = Math.min(1, Math.max(-1, dot2d(na, nb)));
  return Math.acos(cosine) * 180 / Math.PI;
}

/** Ángulo de un vector en grados: 0 = derecha, -90 = arriba, 90 = abajo. */
export function vectorAngleDegrees(v) {
  if (!v || !Number.isFinite(v.x) || !Number.isFinite(v.y)) return Number.NaN;
  return Math.atan2(v.y, v.x) * 180 / Math.PI;
}

export function normalizeAngleDegrees(degrees) {
  if (!Number.isFinite(degrees)) return Number.NaN;
  let value = ((degrees + 180) % 360 + 360) % 360 - 180;
  if (Object.is(value, -0)) value = 0;
  return value;
}

/** Vector muñeca (0) → MCP del dedo medio (9). */
export function wristToMiddleMcp(landmarks) {
  const valid = validateLandmarks(landmarks);
  if (!valid) return null;
  return sub2d(valid[LANDMARK_INDEX.WRIST], valid[LANDMARK_INDEX.MIDDLE_MCP]);
}

/** Medida estable de la palma: máxima distancia muñeca → bases de los dedos. */
export function palmSize(landmarks) {
  const valid = validateLandmarks(landmarks);
  if (!valid) return Number.NaN;
  const wrist = valid[LANDMARK_INDEX.WRIST];
  const bases = [5, 9, 13, 17].map((i) => distance2d(wrist, valid[i]));
  const size = Math.max(...bases);
  return Number.isFinite(size) && size > 1e-9 ? size : Number.NaN;
}

export function palmWidth(landmarks) {
  const valid = validateLandmarks(landmarks);
  if (!valid) return Number.NaN;
  return distance2d(valid[5], valid[17]);
}

/** Distancias del pulgar normalizadas para distinguir apoyo sobre el puño de extensión real. */
export function thumbFoldMetrics(landmarks, worldLandmarks = null) {
  const valid = validateLandmarks(landmarks);
  if (!valid) return null;
  const size = palmSize(valid);
  if (!Number.isFinite(size) || size < 1e-9) return null;
  const average = (indices, points, distance) => {
    const values = indices.map((index) => points[index]);
    const center = values.reduce((sum, point) => ({
      x: sum.x + point.x / values.length,
      y: sum.y + point.y / values.length,
      ...(point.z !== undefined || sum.z !== undefined
        ? { z: (sum.z ?? 0) + (point.z ?? 0) / values.length } : {}),
    }), { x: 0, y: 0 });
    return distance(points[LANDMARK_INDEX.THUMB_TIP], center);
  };
  const fingerTips = [LANDMARK_INDEX.INDEX_TIP, LANDMARK_INDEX.MIDDLE_TIP, LANDMARK_INDEX.RING_TIP, LANDMARK_INDEX.PINKY_TIP];
  const palmBases = [LANDMARK_INDEX.INDEX_MCP, LANDMARK_INDEX.MIDDLE_MCP, LANDMARK_INDEX.RING_MCP, LANDMARK_INDEX.PINKY_MCP];
  const palmCenter = average(palmBases, valid, distance2d);
  const fingerCluster = average(fingerTips, valid, distance2d);
  const indexDistance = distance2d(valid[LANDMARK_INDEX.THUMB_TIP], valid[LANDMARK_INDEX.INDEX_TIP]);
  const world = validateLandmarks(worldLandmarks);
  const worldSize = world
    ? Math.max(...palmBases.map((index) => distance3d(world[LANDMARK_INDEX.WRIST], world[index])))
    : Number.NaN;
  const worldCluster = world && Number.isFinite(worldSize) && worldSize > 1e-9
    ? average(fingerTips, world, distance3d) / worldSize : Number.NaN;
  return {
    tipToFingerClusterRatio: fingerCluster / size,
    tipToPalmCenterRatio: palmCenter / size,
    tipToIndexRatio: indexDistance / size,
    worldTipToFingerClusterRatio: worldCluster,
  };
}

/** Normal de la palma usando muñeca, MCP índice y MCP meñique. */
export function palmNormal(landmarks) {
  const valid = validateLandmarks(landmarks);
  if (!valid) return null;
  const wrist = valid[LANDMARK_INDEX.WRIST];
  const index = valid[LANDMARK_INDEX.INDEX_MCP];
  const pinky = valid[LANDMARK_INDEX.PINKY_MCP];
  return normalize3d(cross3d(sub3d(wrist, index), sub3d(wrist, pinky)));
}

/**
 * Normal canónica para orientación de palma.
 * El producto muñeca→índice × muñeca→meñique tiene winding opuesto en la
 * mano anatómica izquierda. Se invierte el vector completo solo para LEFT;
 * no se altera la normal cruda ni se aplica una inversión global al modelo.
 */
export function correctPalmNormal(normal, handedness) {
  if (!normal || !['LEFT', 'RIGHT'].includes(handedness)) return normal ?? null;
  const sign = handedness === 'LEFT' ? -1 : 1;
  return normalize3d({ x: sign * normal.x, y: sign * normal.y, z: sign * normal.z });
}

/** Realce 3D opcional. MediaPipe world landmarks usan z relativo a la muñeca. */
export function palmDepthDelta(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length < 10) return null;
  const wrist = landmarks[LANDMARK_INDEX.WRIST];
  const mcp = landmarks[LANDMARK_INDEX.MIDDLE_MCP];
  if (!isValidLandmark(wrist) || !isValidLandmark(mcp)) return null;
  if (!isFiniteNumber(wrist.z) || !isFiniteNumber(mcp.z)) return null;
  const size = distance3d(wrist, mcp);
  if (!Number.isFinite(size) || size < 1e-9) return null;
  return (mcp.z - wrist.z) / size;
}

/** Cociente distancia(4,8)/palma. Pinza cuando es pequeño. */
export function pinchRatio(landmarks) {
  const valid = validateLandmarks(landmarks);
  if (!valid) return Number.NaN;
  const size = palmSize(valid);
  if (!Number.isFinite(size)) return Number.NaN;
  return distance2d(valid[LANDMARK_INDEX.THUMB_TIP], valid[LANDMARK_INDEX.INDEX_TIP]) / size;
}

/**
 * Rectitud del dedo: distancia MCP→punta / suma de longitudes de segmentos.
 * Es invariante a la dirección del dedo (no depende de la muñeca), por lo que
 * funciona también cuando el índice apunta hacia abajo o hacia los lados.
 */
export function fingerExtensionRatio(landmarks, fingerKey) {
  const valid = validateLandmarks(landmarks);
  const finger = FINGERS[fingerKey];
  if (!valid || !finger) return Number.NaN;
  const mcp = valid[finger.mcp];
  const pip = valid[finger.pip];
  const dip = valid[finger.dip];
  const tip = valid[finger.tip];
  const pathLength = distance2d(mcp, pip) + distance2d(pip, dip) + distance2d(dip, tip);
  if (!Number.isFinite(pathLength) || pathLength < 1e-9) return Number.NaN;
  return distance2d(mcp, tip) / pathLength;
}

/** Rectitud 3D complementaria para oclusiones, sin sustituir el ratio 2D. */
export function fingerExtensionRatio3d(landmarks, fingerKey) {
  const valid = validateLandmarks(landmarks);
  const finger = FINGERS[fingerKey];
  if (!valid || !finger) return Number.NaN;
  const pathLength = distance3d(valid[finger.mcp], valid[finger.pip])
    + distance3d(valid[finger.pip], valid[finger.dip])
    + distance3d(valid[finger.dip], valid[finger.tip]);
  if (!Number.isFinite(pathLength) || pathLength < 1e-9) return Number.NaN;
  return distance3d(valid[finger.mcp], valid[finger.tip]) / pathLength;
}

/** Ángulo articular interno; 180° representa un dedo extendido. */
export function jointAngleDegrees(a, b, c) {
  if (!isValidLandmark(a) || !isValidLandmark(b) || !isValidLandmark(c)) return Number.NaN;
  return angleBetween2d(sub2d(b, a), sub2d(b, c));
}

/** Ángulos de PIP y DIP (o equivalentes del pulgar). */
export function fingerJointAngles(landmarks, fingerKey) {
  const valid = validateLandmarks(landmarks);
  const finger = FINGERS[fingerKey];
  if (!valid || !finger) return { proximal: Number.NaN, distal: Number.NaN };
  return {
    proximal: jointAngleDegrees(valid[finger.mcp], valid[finger.pip], valid[finger.dip]),
    distal: jointAngleDegrees(valid[finger.pip], valid[finger.dip], valid[finger.tip]),
  };
}

/** Ángulos articulares 3D complementarios para una mano parcialmente ocluida. */
export function fingerJointAngles3d(landmarks, fingerKey) {
  const valid = validateLandmarks(landmarks);
  const finger = FINGERS[fingerKey];
  if (!valid || !finger) return { proximal: Number.NaN, distal: Number.NaN };
  const angle3d = (a, b, c) => {
    const first = normalize3d(sub3d(b, a));
    const second = normalize3d(sub3d(b, c));
    if (!first || !second) return Number.NaN;
    return Math.acos(Math.min(1, Math.max(-1, dot3d(first, second)))) * 180 / Math.PI;
  };
  return {
    proximal: angle3d(valid[finger.mcp], valid[finger.pip], valid[finger.dip]),
    distal: angle3d(valid[finger.pip], valid[finger.dip], valid[finger.tip]),
  };
}

/** Extensión tolerante a una curvatura natural, con ángulos como salvaguarda. */
export function isFingerNaturallyExtended(
  landmarks,
  fingerKey,
  { ratio = 0.80, minJointAngle = 132 } = {},
) {
  const extension = fingerExtensionRatio(landmarks, fingerKey);
  const angles = fingerJointAngles(landmarks, fingerKey);
  return Number.isFinite(extension)
    && extension >= ratio
    && angles.proximal >= minJointAngle
    && angles.distal >= minJointAngle;
}

export function isFingerExtended(landmarks, fingerKey, ratio = 0.88) {
  const value = fingerExtensionRatio(landmarks, fingerKey);
  return Number.isFinite(value) && value >= ratio;
}

export function isFingerCurled(landmarks, fingerKey, ratio = 0.72) {
  const value = fingerExtensionRatio(landmarks, fingerKey);
  return Number.isFinite(value) && value < ratio;
}

export function extendedFingerCount(landmarks, ratio = 0.88) {
  return ['index', 'middle', 'ring', 'pinky'].filter((key) => isFingerExtended(landmarks, key, ratio)).length;
}

/** Puño completo: los cinco dedos deben estar flexionados. */
export function isFist(landmarks, curlRatio = 0.72) {
  return ['thumb', 'index', 'middle', 'ring', 'pinky'].every((key) => isFingerCurled(landmarks, key, curlRatio));
}

/** Cinco dedos extendidos (palma abierta). */
export function isOpenHand(landmarks, ratio = 0.88) {
  return ['thumb', 'index', 'middle', 'ring', 'pinky'].every((key) => isFingerExtended(landmarks, key, ratio));
}

/** Palma abierta con tolerancia limitada para curvatura natural de dedos/pulgar. */
export function isNaturallyOpenHand(
  landmarks,
  { ratio = 0.80, fingerMinJointAngle = 120, thumbMinJointAngle = 108 } = {},
) {
  return ['index', 'middle', 'ring', 'pinky'].every((key) => isFingerNaturallyExtended(
    landmarks, key, { ratio, minJointAngle: fingerMinJointAngle },
  )) && isFingerNaturallyExtended(
    landmarks, 'thumb', { ratio, minJointAngle: thumbMinJointAngle },
  );
}

/** Pulgar levantado con los otros cuatro dedos flexionados. */
export function isThumbUp(landmarks, { extensionRatio = 0.88, curlRatio = 0.72 } = {}) {
  return isFingerExtended(landmarks, 'thumb', extensionRatio)
    && ['index', 'middle', 'ring', 'pinky'].every((key) => isFingerCurled(landmarks, key, curlRatio));
}

/** Dirección del índice en el plano de la imagen, en grados. */
export function indexDirectionDegrees(landmarks) {
  const valid = validateLandmarks(landmarks);
  if (!valid) return Number.NaN;
  return vectorAngleDegrees(sub2d(valid[FINGERS.index.mcp], valid[FINGERS.index.tip]));
}

/** Orientación de la palma en grados a partir del vector 0 → 9. */
export function palmOrientationDegrees(landmarks) {
  const v = wristToMiddleMcp(landmarks);
  return vectorAngleDegrees(v);
}

/**
 * Señal de profundidad heurística. Combina world landmarks (cuando existen)
 * y cambio aparente de escala. NO es profundidad absoluta: cámara monocular.
 * Valor > 0 sugiere acercar la palma; < 0 sugiere alejarla.
 */
export function depthSignal(landmarks, neutralPalmSize, options = {}) {
  const valid = validateLandmarks(landmarks);
  if (!valid || !isFiniteNumber(neutralPalmSize) || neutralPalmSize <= 0) return { value: Number.NaN, confidence: 0 };
  const size = palmSize(valid);
  if (!Number.isFinite(size)) return { value: Number.NaN, confidence: 0 };
  // Una palma más grande en la imagen está más cerca de la cámara.
  const scalePart = (size / neutralPalmSize) - 1;
  const worldSource = options.worldLandmarks ?? valid;
  const worldPart = palmDepthDelta(worldSource);
  const worldWeight = options.worldWeight ?? 0.6;
  const scaleWeight = options.scaleWeight ?? 0.4;
  if (worldPart === null) return { value: Math.max(-1, Math.min(1, scalePart)), confidence: 0.45 };
  const combined = worldWeight * (-worldPart) + scaleWeight * scalePart;
  return { value: Math.max(-1, Math.min(1, combined)), confidence: 0.8 };
}

/** Invariancia ante traslación y escala (para pruebas). */
export function normalizeLandmarks(landmarks, origin = 0, scale = 1) {
  const valid = validateLandmarks(landmarks);
  if (!valid || !isFiniteNumber(scale) || scale <= 0) return null;
  return valid.map((p) => ({
    x: (p.x - origin) / scale,
    y: (p.y - origin) / scale,
    ...(isFiniteNumber(p.z) ? { z: p.z / scale } : {}),
  }));
}

/** Handedness de MediaPipe no equivale a posición en pantalla. Sin inversión. */
export function handednessLabel(raw) {
  const value = String(raw ?? '').trim().toUpperCase();
  if (value === 'LEFT') return 'LEFT';
  if (value === 'RIGHT') return 'RIGHT';
  return 'UNKNOWN';
}
