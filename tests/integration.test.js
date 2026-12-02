import test from 'node:test';
import assert from 'node:assert/strict';
import { createCalibration, captureNeutral, isCalibrated } from '../assets/js/calibration.js';
import { classifyFrame } from '../assets/js/gesture-engine.js';
import { createCatalog, simulatedCatalog } from '../assets/js/command-catalog.js';
import { CommandController } from '../assets/js/command-controller.js';
import { SimulationAdapter } from '../assets/js/simulation-adapter.js';
import { bothHands, makeHand } from './fixtures/hands.mjs';

function clock() {
  let now = 1000;
  const timers = new Map();
  let seq = 0;
  return {
    now: () => now,
    advance(ms) {
      now += ms;
      for (const [id, timer] of [...timers.entries()]) {
        if (timer.at <= now) { timers.delete(id); timer.fn(); }
      }
    },
    schedule(fn, ms) { const id = ++seq; timers.set(id, { at: now + ms, fn }); return id; },
    cancel(id) { timers.delete(id); },
  };
}

async function flush() {
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
}

test('catálogo local incluye 11 y el catálogo no simulado lo excluye', () => {
  const raw = simulatedCatalog();
  assert.equal(raw.simulated, true);
  const catalog = createCatalog(raw, { simulated: true });
  assert.equal(catalog.resolveByCode(7), null);
  assert.equal(catalog.resolveByCode(11).nombre, 'APAGAR');
  assert.equal(catalog.resolveByCode(0).nombre, 'DETENER');
  assert.equal(catalog.simulated, true);
  assert.equal(createCatalog(raw).resolveByCode(11), null);
});

test('flujo local completo: calibrar → gesto → comando simulado', async () => {
  let calibration = createCalibration();
  for (const hand of bothHands()) {
    calibration = captureNeutral(calibration, hand.handedness, hand.landmarks);
  }
  assert.equal(isCalibrated(calibration), true);

  const catalog = createCatalog(simulatedCatalog(), { simulated: true });
  const events = [];
  const simulation = new SimulationAdapter({ onEvent: (event) => events.push(event) });
  const c = clock();
  const controller = new CommandController({
    clock: c.now, schedule: c.schedule, cancelSchedule: c.cancel,
    adapter: simulation, catalog, mode: 'LOCAL_SIMULATION', log: { add() {} },
  });
  controller.setCatalog(catalog, true);
  controller.setRequirements({ calibrated: true });
  controller.arm();

  const hands = [makeHand({ handedness: 'RIGHT', pattern: 'open' })];
  const interpretation = classifyFrame({ hands, calibration });
  assert.equal(interpretation.code, 1);
  controller.onInterpretation(interpretation, 1000);
  c.advance(250);
  controller.onInterpretation(interpretation, 1250);
  await flush();

  assert.equal(controller.active.command.codigo, 1);
  assert.equal(simulation.counts.initial, 1);
  assert.equal(events.length, 1);
  assert.equal(events[0].simulated, true);
  assert.ok(String(events[0].id_ejecucion ?? events[0].event).includes('simulado') || events[0].simulated === true);

  // Ambos puños: DETENER inmediato, sin esperar estabilidad.
  controller.onInterpretation(classifyFrame({ hands: bothHands('fist', 'fist'), calibration }), 1300);
  await flush();
  assert.equal(simulation.counts.stop, 1);
  assert.equal(controller.armed, false);
});

test('la simulación no crea ejecución renovable real', async () => {
  const catalog = createCatalog(simulatedCatalog(), { simulated: true });
  const simulation = new SimulationAdapter();
  const response = await simulation.sendInitial({ command: catalog.resolveByCode(1), vehicleId: 1 });
  assert.equal(response.simulated, true);
  assert.ok(response.idEjecucion.startsWith('SIM-EXEC-'));
});

test('conflicto entre manos produce STOP antes de cualquier solicitud', async () => {
  let calibration = createCalibration();
  for (const hand of bothHands()) calibration = captureNeutral(calibration, hand.handedness, hand.landmarks);
  const simulation = new SimulationAdapter();
  const c = clock();
  const controller = new CommandController({
    clock: c.now, schedule: c.schedule, cancelSchedule: c.cancel,
    adapter: simulation, catalog: createCatalog(simulatedCatalog()), log: { add() {} },
  });
  controller.setCatalog(controller.catalog, true);
  controller.arm();
  const interpretation = classifyFrame({ hands: bothHands('open', 'open'), calibration });
  assert.equal(interpretation.code, 0);
  controller.onInterpretation(interpretation, 1000);
  await flush();
  assert.equal(simulation.counts.initial, 0);
  // Nunca se inició una ejecución remota: no se envía STOP redundante.
  assert.equal(simulation.counts.stop, 0);
});
