import test from 'node:test';
import assert from 'node:assert/strict';
import { CommandController } from '../assets/js/command-controller.js';
import { createCatalog, simulatedCatalog } from '../assets/js/command-catalog.js';
import { MODES, CONTROL_STATES } from '../assets/js/config.js';

function clock() {
  let now = 1000;
  let sequence = 0;
  const timers = new Map();
  return {
    now: () => now,
    advance(ms) {
      now += ms;
      for (const [id, timer] of [...timers.entries()]) {
        if (timer.at <= now) { timers.delete(id); timer.fn(); }
      }
    },
    schedule(fn, ms) { const id = ++sequence; timers.set(id, { at: now + ms, fn }); return id; },
    cancel(id) { timers.delete(id); },
  };
}

function adapter() {
  const calls = { initial: [], renewal: [], stop: [] };
  return {
    calls,
    async sendInitial(payload) {
      calls.initial.push(payload);
      return { ok: true, id_comando: payload.command.id_comando, idEjecucion: `TOKEN-${calls.initial.length}` };
    },
    async sendRenewal(payload) {
      calls.renewal.push(payload);
      return { ok: true, id_comando: payload.command.id_comando, idEjecucion: payload.token };
    },
    async sendStop(payload) {
      calls.stop.push(payload);
      return { ok: true, id_comando: payload.command.id_comando, simulated: false };
    },
  };
}

function gesture(code, { stop = false, valid = true, reason = 'seña estable' } = {}) {
  return {
    code,
    name: code === 0 ? 'DETENER' : `CMD${code}`,
    reason,
    stop,
    ambiguous: false,
    conflict: false,
    bothFists: false,
    hands: { left: { valid }, right: { valid: false } },
    nextPrevious: { left: { tilt: 0, depthActive: false }, right: { pinch: false } },
  };
}

function makeController() {
  const c = clock();
  const ad = adapter();
  const catalog = createCatalog(simulatedCatalog());
  const controller = new CommandController({
    clock: c.now,
    schedule: c.schedule,
    cancelSchedule: c.cancel,
    adapter: ad,
    catalog,
    mode: MODES.REMOTE_COMMANDS,
    vehicleId: 1,
    automaticActivation: true,
    requireCalibration: false,
    requireDeviceConnected: false,
    log: { add() {} },
  });
  controller.setRequirements({ catalogValid: true, authorization: true, api: true, ws: true });
  return { controller, ad, c };
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

test('DT06.4.2: autoarm integrado publica una sola intención estable sin ESP conectado', async () => {
  const { controller, ad, c } = makeController();
  assert.equal(controller.canArm(), true);
  assert.equal(controller.autoArm('cámara y MediaPipe listos', { awaitNeutral: false }), true);
  controller.onInterpretation(gesture(1), 1000);
  c.advance(249);
  controller.onInterpretation(gesture(1), 1249);
  assert.equal(ad.calls.initial.length, 0);
  c.advance(1);
  controller.onInterpretation(gesture(1), 1250);
  await flush();
  assert.equal(ad.calls.initial.length, 1);
  assert.equal(ad.calls.initial[0].command.codigo, 1);
  for (const at of [1300, 1350, 1400, 1450]) controller.onInterpretation(gesture(1), at);
  assert.equal(ad.calls.initial.length, 1);
  assert.equal(controller.state, CONTROL_STATES.EXECUTING);
});

test('DT06.4.2: DETENER exige neutralización y permite una nueva seña sin rearmado manual', async () => {
  const { controller, ad, c } = makeController();
  controller.autoArm('cámara y MediaPipe listos', { awaitNeutral: false });
  controller.onInterpretation(gesture(1), 1000);
  c.advance(250);
  controller.onInterpretation(gesture(1), 1250);
  await flush();

  controller.manualStop();
  await flush();
  assert.equal(ad.calls.stop.length, 1);
  assert.equal(controller.armed, false);
  assert.equal(controller.awaitNeutral, true);

  controller.onInterpretation(gesture(1), 1400);
  c.advance(250);
  controller.onInterpretation(gesture(1), 1650);
  await flush();
  assert.equal(ad.calls.initial.length, 1);

  controller.onInterpretation(gesture(0, { stop: true, valid: false, reason: 'No hay gesto válido: DETENER' }), 1700);
  assert.equal(controller.armed, true);
  controller.onInterpretation(gesture(1), 1800);
  c.advance(250);
  controller.onInterpretation(gesture(1), 2050);
  await flush();
  assert.equal(ad.calls.initial.length, 2);
});

test('DT06.4.2: WSS o pérdida de mano detienen sin replay ni ráfagas de DETENER', async () => {
  const { controller, ad, c } = makeController();
  controller.autoArm('cámara y MediaPipe listos', { awaitNeutral: false });
  controller.onInterpretation(gesture(1), 1000);
  c.advance(250);
  controller.onInterpretation(gesture(1), 1250);
  await flush();
  controller.onInterpretation(gesture(0, { stop: true, valid: false, reason: 'No hay gesto válido: DETENER' }), 1300);
  await flush();
  assert.equal(ad.calls.stop.length, 1);
  controller.onInterpretation(gesture(0, { stop: true, valid: false, reason: 'No hay gesto válido: DETENER' }), 1350);
  controller.onWsError();
  await flush();
  assert.equal(ad.calls.stop.length, 1);
  controller.onInterpretation(gesture(1), 1450);
  c.advance(250);
  controller.onInterpretation(gesture(1), 1700);
  await flush();
  assert.equal(ad.calls.initial.length, 1);
});
