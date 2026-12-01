import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCalibration, validateThresholds, setParam, captureNeutral, captureNeutralPair, calibrationHoldReady, resetCalibration,
  isCalibrated, angleOffset, tiltDirection, pinchState, serializeCalibration, deserializeCalibration,
} from '../assets/js/calibration.js';
import { makeHand } from './fixtures/hands.mjs';

test('valores iniciales y validación de umbrales inconsistentes', () => {
  const cal = createCalibration();
  assert.equal(cal.params.stableMs, 250);
  assert.equal(cal.params.trackingLostMs, 200);
  assert.equal(cal.params.fistThumbMaxClusterRatio, 0.72);
  assert.equal(cal.params.dorsumExteriorMinClusterRatio, 0.55);
  assert.equal(cal.params.dorsumCombinedFingerRatio, 0.90);
  assert.equal(cal.params.dorsumCombinedFingerMaxProximalAngleDegrees, 110);
  assert.equal(cal.params.dorsumObliqueMaxSimilarity, -0.40);
  assert.equal(cal.params.dorsumObliqueMinVerticalComponent, 0.45);
  assert.equal(cal.params.dorsumObliqueMinLateralComponent, 0.06);
  assert.equal(cal.params.dorsumObliqueMinLateralRatio, 0.20);
  assert.equal(validateThresholds(cal.params), true);
  assert.throws(() => createCalibration({ pinchEnterRatio: 0.4, pinchExitRatio: 0.3 }), RangeError);
  assert.throws(() => createCalibration({ depthEnter: 0.2, depthExit: 0.3 }), RangeError);
  assert.throws(() => createCalibration({ verticalThumbMaxLateralRatio: 0.8 }), RangeError);
  assert.throws(() => createCalibration({ dorsumExteriorMinClusterRatio: 0.72 }), RangeError);
  assert.throws(() => createCalibration({ dorsumCombinedFingerRatio: 0.72 }), RangeError);
  assert.throws(() => createCalibration({ dorsumCombinedFingerMaxProximalAngleDegrees: 80 }), RangeError);
  assert.throws(() => createCalibration({ dorsumObliqueMaxSimilarity: 0 }), RangeError);
  assert.throws(() => createCalibration({ dorsumObliqueMinVerticalComponent: 1 }), RangeError);
  assert.throws(() => createCalibration({ dorsumObliqueMinLateralComponent: 0 }), RangeError);
  assert.throws(() => createCalibration({ dorsumObliqueMinLateralRatio: 1 }), RangeError);
  assert.throws(() => createCalibration({ stableMs: Number.NaN }), TypeError);
});

test('zona muerta e histéresis: entrada y salida', () => {
  const params = createCalibration().params; // deadZone 15, hysteresis 7
  assert.equal(tiltDirection(10, params, 0), 0);
  assert.equal(tiltDirection(22, params, 0), 0);
  assert.equal(tiltDirection(23, params, 0), 1);
  assert.equal(tiltDirection(-23, params, 0), -1);
  assert.equal(tiltDirection(16, params, 1), 1); // mantiene hasta entrar en zona muerta
  assert.equal(tiltDirection(14, params, 1), 0);
  assert.equal(tiltDirection(Number.NaN, params, 0), 0);
});

test('pinza con histéresis', () => {
  const params = createCalibration().params;
  assert.equal(pinchState(0.30, params, false), false);
  assert.equal(pinchState(0.20, params, false), true);
  assert.equal(pinchState(0.30, params, true), true);
  assert.equal(pinchState(0.40, params, true), false);
});

test('captura neutral, offset angular y calibración incompleta', () => {
  let cal = createCalibration();
  assert.equal(isCalibrated(cal), false);
  cal = captureNeutral(cal, 'LEFT', makeHand({ handedness: 'LEFT' }).landmarks);
  assert.equal(isCalibrated(cal), false);
  cal = captureNeutral(cal, 'RIGHT', makeHand({ handedness: 'RIGHT' }).landmarks);
  assert.equal(isCalibrated(cal), true);
  assert.ok(Math.abs(angleOffset(cal, 'LEFT', makeHand().landmarks)) < 1e-6);
  assert.equal(angleOffset(cal, 'LEFT', null), null);
});

test('captura neutral de ambas manos es atómica y no deja calibración parcial', () => {
  const initial = createCalibration();
  const captured = captureNeutralPair(initial, [
    makeHand({ handedness: 'LEFT' }),
    makeHand({ handedness: 'RIGHT' }),
  ]);
  assert.equal(isCalibrated(captured), true);
  assert.equal(captureNeutralPair(initial, [makeHand({ handedness: 'LEFT' })]), null);
  assert.equal(captureNeutralPair(initial, [
    makeHand({ handedness: 'LEFT' }),
    { handedness: 'RIGHT', landmarks: [] },
  ]), null);
  assert.equal(isCalibrated(initial), false);
});

test('la calibración automática espera la estabilidad configurada', () => {
  assert.equal(calibrationHoldReady(1000, 1249, 250), false);
  assert.equal(calibrationHoldReady(1000, 1250, 250), true);
  assert.equal(calibrationHoldReady(null, 1250, 250), false);
});

test('setParam y persistencia solo numérica', () => {
  const cal = setParam(createCalibration(), 'deadZoneDegrees', 20);
  assert.equal(cal.params.deadZoneDegrees, 20);
  const json = serializeCalibration(cal);
  assert.ok(!json.includes('palmSize'));
  const restored = deserializeCalibration(json);
  assert.equal(restored.params.deadZoneDegrees, 20);
  assert.equal(restored.neutral.LEFT, null);
  assert.throws(() => setParam(cal, 'landmarks', 1), TypeError);
  assert.equal(resetCalibration(cal).params.deadZoneDegrees, 20);
});
