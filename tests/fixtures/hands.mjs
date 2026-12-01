/** Landmarks sintéticos deterministas (21 puntos por mano). */

const copy = (points) => points.map((p) => ({ ...p }));

export function baseLandmarks() {
  const points = new Array(21);
  points[0] = { x: 0.50, y: 0.92, z: 0 };
  points[1] = { x: 0.34, y: 0.74, z: 0 };
  points[2] = { x: 0.26, y: 0.68, z: 0 };
  points[3] = { x: 0.20, y: 0.63, z: 0 };
  points[4] = { x: 0.14, y: 0.58, z: 0 };
  points[5] = { x: 0.40, y: 0.62, z: 0 };
  points[6] = { x: 0.40, y: 0.52, z: 0 };
  points[7] = { x: 0.40, y: 0.42, z: 0 };
  points[8] = { x: 0.40, y: 0.32, z: 0 };
  points[9] = { x: 0.50, y: 0.60, z: 0 };
  points[10] = { x: 0.50, y: 0.50, z: 0 };
  points[11] = { x: 0.50, y: 0.40, z: 0 };
  points[12] = { x: 0.50, y: 0.30, z: 0 };
  points[13] = { x: 0.60, y: 0.62, z: 0 };
  points[14] = { x: 0.60, y: 0.52, z: 0 };
  points[15] = { x: 0.60, y: 0.42, z: 0 };
  points[16] = { x: 0.60, y: 0.32, z: 0 };
  points[17] = { x: 0.70, y: 0.66, z: 0 };
  points[18] = { x: 0.70, y: 0.58, z: 0 };
  points[19] = { x: 0.70, y: 0.50, z: 0 };
  points[20] = { x: 0.70, y: 0.42, z: 0 };
  return points;
}

function curl(points, mcp, pip, dip, tip) {
  points[pip] = { x: points[mcp].x + 0.01, y: points[mcp].y - 0.10, z: 0 };
  points[dip] = { x: points[mcp].x + 0.08, y: points[mcp].y - 0.06, z: 0 };
  points[tip] = { x: points[mcp].x + 0.02, y: points[mcp].y + 0.04, z: 0 };
}

function curlAll(points) {
  curl(points, 5, 6, 7, 8);
  curl(points, 9, 10, 11, 12);
  curl(points, 13, 14, 15, 16);
  curl(points, 17, 18, 19, 20);
  // Pulgar flexionado.
  points[2] = { x: 0.28, y: 0.68, z: 0 };
  points[3] = { x: 0.36, y: 0.64, z: 0 };
  points[4] = { x: 0.38, y: 0.70, z: 0 };
}

function pointIndex(points, { dx, dy }, length = 0.10) {
  const mcp = points[5];
  points[6] = { x: mcp.x + dx * length, y: mcp.y + dy * length, z: 0 };
  points[7] = { x: mcp.x + dx * length * 2, y: mcp.y + dy * length * 2, z: 0 };
  points[8] = { x: mcp.x + dx * length * 3, y: mcp.y + dy * length * 3, z: 0 };
}

function extendThumb(points, { dx = 0, dy = -1 } = {}) {
  const mcp = points[1];
  const magnitude = Math.hypot(dx, dy) || 1;
  const ux = dx / magnitude;
  const uy = dy / magnitude;
  points[2] = { x: mcp.x + ux * 0.10, y: mcp.y + uy * 0.10, z: 0 };
  points[3] = { x: mcp.x + ux * 0.20, y: mcp.y + uy * 0.20, z: 0 };
  points[4] = { x: mcp.x + ux * 0.30, y: mcp.y + uy * 0.30, z: 0 };
}

function setPalmOrientation(world, orientation, handedness = 'RIGHT') {
  const canonicalOrientation = handedness === 'LEFT'
    ? orientation === 'up' ? 'down' : orientation === 'down' ? 'up' : orientation
    : orientation;
  const z = canonicalOrientation === 'up' ? -0.5 : canonicalOrientation === 'down' ? 0.5 : 0;
  world[5] = { ...world[5], z };
  world[17] = { ...world[17], z };
  return world;
}

function scaleAround(points, center, factor) {
  return points.map((p) => ({
    x: center.x + (p.x - center.x) * factor,
    y: center.y + (p.y - center.y) * factor,
    z: (p.z ?? 0) * factor,
  }));
}

function rotateAround(points, center, degrees) {
  const rad = degrees * Math.PI / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return points.map((p) => {
    const x = p.x - center.x;
    const y = p.y - center.y;
    return { x: center.x + x * cos - y * sin, y: center.y + x * sin + y * cos, z: p.z ?? 0 };
  });
}

/**
 * pattern: open | fist | thumbUp | thumbLeftUp | thumbRightDown |
 *          thumbLeftDown | thumbRightUp | indexUp | spider | openUp | openDown
 *          | además de aliases históricos para pruebas de regresión.
 */
export function makeHand({ handedness = 'LEFT', pattern = 'open', score = 0.95 } = {}) {
  const points = baseLandmarks();
  let world = null;
  if (pattern === 'fist') curlAll(points);
  if (pattern === 'pinch') {
    curlAll(points);
    // Los dedos no implicados permanecen extendidos: así la pinza no es un puño.
    const neutral = baseLandmarks();
    for (const i of [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]) points[i] = { ...neutral[i] };
    points[4] = { x: 0.40, y: 0.56, z: 0 };
    points[8] = { x: 0.40, y: 0.56, z: 0 };
    points[7] = { x: 0.46, y: 0.55, z: 0 };
    points[6] = { x: 0.40, y: 0.52, z: 0 };
  }
  if (pattern === 'thumbUp') {
    curlAll(points);
    extendThumb(points, { dx: 0, dy: -1 });
  }
  if (pattern === 'thumbLeftUp' || pattern === 'thumbLeftDown') {
    curlAll(points);
    extendThumb(points, { dx: 1, dy: pattern === 'thumbLeftUp' ? -0.2 : 0.2 });
    world = setPalmOrientation(copy(points), pattern === 'thumbLeftUp' ? 'up' : 'down', handedness);
  }
  if (pattern === 'thumbRightUp' || pattern === 'thumbRightDown') {
    curlAll(points);
    extendThumb(points, { dx: -1, dy: pattern === 'thumbRightUp' ? -0.2 : 0.2 });
    world = setPalmOrientation(copy(points), pattern === 'thumbRightUp' ? 'up' : 'down', handedness);
  }
  if (pattern.startsWith('index')) {
    curlAll(points);
    const direction = pattern === 'indexLeft' ? { dx: -1, dy: 0 }
      : pattern === 'indexRight' ? { dx: 1, dy: 0 }
        : pattern === 'indexDown' ? { dx: 0, dy: 1 }
          : { dx: 0, dy: -1 };
    pointIndex(points, direction);
  }
  if (pattern === 'spider') {
    curlAll(points);
    extendThumb(points, { dx: 0, dy: -1 });
    pointIndex(points, { dx: 0, dy: -1 });
    points[18] = { x: points[17].x, y: points[17].y - 0.10, z: 0 };
    points[19] = { x: points[17].x, y: points[17].y - 0.20, z: 0 };
    points[20] = { x: points[17].x, y: points[17].y - 0.30, z: 0 };
  }
  if (pattern === 'openUp' || pattern === 'openDown') {
    world = setPalmOrientation(copy(points), pattern === 'openUp' ? 'up' : 'down', handedness);
  }
  if (pattern === 'palmForward' || pattern === 'palmBack') {
    const factor = pattern === 'palmForward' ? 1.35 : 0.65;
    const scaled = scaleAround(points, { x: 0.5, y: 0.92 }, factor);
    world = copy(scaled);
    world[0].z = 0;
    world[9].z = pattern === 'palmForward' ? -0.35 : 0.35;
    return { handedness, score, landmarks: scaled, worldLandmarks: world };
  }
  if (pattern === 'palmLeft' || pattern === 'palmRight') {
    return {
      handedness, score,
      landmarks: rotateAround(points, points[0], pattern === 'palmLeft' ? -32 : 32),
      worldLandmarks: copy(points),
    };
  }
  return { handedness, score, landmarks: points, worldLandmarks: world ?? copy(points) };
}

export function bothHands(leftPattern = 'open', rightPattern = 'open') {
  return [
    makeHand({ handedness: 'LEFT', pattern: leftPattern }),
    makeHand({ handedness: 'RIGHT', pattern: rightPattern }),
  ];
}

export function invalidHand(handedness = 'LEFT') {
  return { handedness, score: 0.9, landmarks: [{ x: Number.NaN, y: 0.2 }, ...new Array(20).fill({ x: 0, y: 0 })] };
}
