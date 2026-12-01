import test from 'node:test';
import assert from 'node:assert/strict';
import {
  distance2d, distance3d, sub2d, dot2d, cross2d, normalize2d, angleBetween2d,
  vectorAngleDegrees, normalizeAngleDegrees, palmSize, palmWidth, pinchRatio,
  fingerExtensionRatio, isFingerExtended, isFingerCurled, isFist, isOpenHand,
  isThumbUp, palmOrientationDegrees, indexDirectionDegrees, depthSignal,
  fingerJointAngles, fingerExtensionRatio3d, fingerJointAngles3d,
  thumbFoldMetrics,
  isFingerNaturallyExtended, isNaturallyOpenHand, palmNormal, correctPalmNormal,
  validateLandmarks, normalizeLandmarks, handednessLabel,
} from '../assets/js/geometry.js';
import { baseLandmarks, makeHand } from './fixtures/hands.mjs';

const a = { x: 0, y: 0, z: 0 };
const b = { x: 3, y: 4, z: 0 };

test('distancias y vectores 2D/3D', () => {
  assert.equal(distance2d(a, b), 5);
  assert.equal(distance3d(a, { x: 0, y: 0, z: 12 }), 12);
  assert.deepEqual(sub2d(a, b), { x: 3, y: 4 });
  assert.equal(dot2d({ x: 1, y: 0 }, { x: 0, y: 1 }), 0);
  assert.equal(cross2d({ x: 1, y: 0 }, { x: 0, y: 1 }), 1);
  assert.deepEqual(normalize2d({ x: 3, y: 4 }), { x: 0.6, y: 0.8 });
  assert.equal(angleBetween2d({ x: 1, y: 0 }, { x: 0, y: 1 }), 90);
});

test('normalización y ángulos', () => {
  assert.equal(vectorAngleDegrees({ x: 0, y: -1 }), -90);
  assert.equal(normalizeAngleDegrees(190), -170);
  assert.equal(normalizeAngleDegrees(-190), 170);
  assert.ok(Number.isNaN(normalizeAngleDegrees(Number.NaN)));
});

test('división por cero devuelve null/NaN, nunca Infinity', () => {
  assert.equal(normalize2d({ x: 0, y: 0 }), null);
  assert.ok(Number.isNaN(angleBetween2d({ x: 0, y: 0 }, { x: 1, y: 0 })));
  assert.ok(Number.isNaN(fingerExtensionRatio([], 'index')));
  assert.ok(Number.isNaN(pinchRatio([{ x: 0, y: 0 }])));
});

test('palma: tamaño, anchura y orientación', () => {
  const points = baseLandmarks();
  assert.ok(palmSize(points) > 0);
  assert.ok(palmWidth(points) > 0);
  assert.equal(palmOrientationDegrees(points), -90);
  assert.equal(indexDirectionDegrees(points), -90);
});

test('dedos: extensión, flexión, puño, palma abierta y pulgar', () => {
  const open = makeHand({ pattern: 'open' }).landmarks;
  const fist = makeHand({ pattern: 'fist' }).landmarks;
  const pinch = makeHand({ pattern: 'pinch' }).landmarks;
  const thumb = makeHand({ pattern: 'thumbUp' }).landmarks;
  assert.ok(isFingerExtended(open, 'index'));
  assert.ok(isFingerCurled(fist, 'index'));
  assert.ok(isOpenHand(open));
  assert.ok(isFist(fist));
  assert.ok(!isFist(open));
  assert.ok(isThumbUp(thumb));
  assert.ok(pinchRatio(pinch) < 0.25);
  assert.ok(pinchRatio(open) > 0.25);
});

test('métricas del pulgar normalizan apoyo sobre puño y extensión', () => {
  const extended = thumbFoldMetrics(
    makeHand({ handedness: 'RIGHT', pattern: 'thumbRightUp' }).landmarks,
  );
  const supported = thumbFoldMetrics(
    makeHand({ handedness: 'RIGHT', pattern: 'fistThumbVertical' }).landmarks,
  );
  assert.ok(extended.tipToFingerClusterRatio > 0.72);
  assert.ok(supported.tipToFingerClusterRatio < 0.72);
  assert.ok(extended.tipToPalmCenterRatio > supported.tipToPalmCenterRatio);
});

test('índice direccional hacia abajo sigue considerado extendido', () => {
  const points = makeHand({ pattern: 'indexDown' }).landmarks;
  assert.ok(isFingerExtended(points, 'index'));
  assert.equal(indexDirectionDegrees(points), 90);
});

test('palma abierta tolera curvatura natural sin convertir un dedo ambiguo en extendido', () => {
  const points = makeHand({ handedness: 'RIGHT', pattern: 'open' }).landmarks;
  const mcp = [5, 9, 13, 17];
  const pip = [6, 10, 14, 18];
  const dip = [7, 11, 15, 19];
  const tip = [8, 12, 16, 20];
  for (let i = 0; i < mcp.length; i += 1) {
    const offset = i % 2 === 0 ? 0.075 : -0.075;
    points[pip[i]] = { ...points[pip[i]], x: points[mcp[i]].x + offset };
    points[dip[i]] = { ...points[dip[i]], x: points[mcp[i]].x + offset * 1.5 };
    points[tip[i]] = { ...points[tip[i]], x: points[mcp[i]].x + offset * 0.8 };
  }
  points[2] = { x: points[1].x + 0.12, y: points[1].y - 0.01, z: 0 };
  points[3] = { x: points[1].x + 0.22, y: points[1].y - 0.08, z: 0 };
  points[4] = { x: points[1].x + 0.24, y: points[1].y - 0.18, z: 0 };
  assert.ok(fingerExtensionRatio(points, 'pinky') < 0.88);
  assert.ok(fingerJointAngles(points, 'pinky').distal >= 120);
  assert.ok(isFingerNaturallyExtended(points, 'pinky', { ratio: 0.80, minJointAngle: 120 }));
  assert.ok(isNaturallyOpenHand(points));
  assert.deepEqual(Object.keys(palmNormal(points)), ['x', 'y', 'z']);
});

test('señal de profundidad: acercar positiva, alejar negativa', () => {
  const neutralPalmSize = palmSize(baseLandmarks());
  const forward = makeHand({ pattern: 'palmForward' });
  const back = makeHand({ pattern: 'palmBack' });
  assert.ok(depthSignal(forward.landmarks, neutralPalmSize, { worldWeight: 0.6, scaleWeight: 0.4, worldLandmarks: forward.worldLandmarks }).value > 0);
  assert.ok(depthSignal(back.landmarks, neutralPalmSize, { worldWeight: 0.6, scaleWeight: 0.4, worldLandmarks: back.worldLandmarks }).value < 0);
});

test('rechazo de datos inválidos y degenerados', () => {
  const points = baseLandmarks();
  assert.equal(validateLandmarks(points), points);
  assert.equal(validateLandmarks(points.slice(0, 20)), null);
  assert.equal(validateLandmarks([...points.slice(0, 1).map(() => ({ x: Number.NaN, y: 0 })), ...points.slice(1)]), null);
  assert.equal(validateLandmarks(points.map(() => ({ x: 0.5, y: 0.5, z: 0 }))), null); // palma degenerada
  assert.equal(validateLandmarks(null), null);
});

test('invariancia razonable ante escala y traslación', () => {
  const points = baseLandmarks();
  const scaled = normalizeLandmarks(scale(points, 2), 0, 2);
  assert.ok(Math.abs(palmSize(scaled) - palmSize(points)) < 1e-9);
  assert.ok(Math.abs(pinchRatio(scaled) - pinchRatio(points)) < 1e-9);
});

test('handedness no se invierte', () => {
  assert.equal(handednessLabel('Left'), 'LEFT');
  assert.equal(handednessLabel('right'), 'RIGHT');
  assert.equal(handednessLabel('otro'), 'UNKNOWN');
});

test('la normal de palma corrige solo el winding anatómico de LEFT', () => {
  const raw = { x: 0.06, y: 0.97, z: -0.23 };
  const left = correctPalmNormal(raw, 'LEFT');
  const right = correctPalmNormal(raw, 'RIGHT');
  assert.ok(left.y < 0);
  assert.ok(right.y > 0);
  assert.equal(Math.sign(left.x), -Math.sign(raw.x));
  assert.equal(Math.sign(right.x), Math.sign(raw.x));
});

test('la evidencia 3D distingue dedos flexionados durante oclusión dorsal', () => {
  const curled = makeHand({ handedness: 'RIGHT', pattern: 'thumbRightBack' }).worldLandmarks;
  const open = makeHand({ handedness: 'RIGHT', pattern: 'openBack' }).worldLandmarks;
  assert.ok(fingerExtensionRatio3d(curled, 'index') < 0.78);
  assert.ok(fingerExtensionRatio3d(open, 'index') > 0.95);
  assert.ok(fingerJointAngles3d(curled, 'index').proximal < 150);
  assert.ok(fingerJointAngles3d(open, 'index').proximal > 170);
});

function scale(points, factor) {
  return points.map((p) => ({ x: p.x * factor, y: p.y * factor, z: (p.z ?? 0) * factor }));
}
