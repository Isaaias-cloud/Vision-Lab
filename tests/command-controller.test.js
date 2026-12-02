import test from 'node:test';
import assert from 'node:assert/strict';
import { CommandController } from '../assets/js/command-controller.js';
import { createCatalog, simulatedCatalog } from '../assets/js/command-catalog.js';
import { CONTROL_STATES, MODES } from '../assets/js/config.js';

function clock() {
  let now = 1000;
  let seq = 0;
  const timers = new Map();
  return {
    now: () => now,
    advance(ms) {
      now += ms;
      const due = [...timers.entries()]
        .filter(([, timer]) => timer.at <= now)
        .sort((a, b) => a[1].at - b[1].at);
      for (const [id, timer] of due) {
        timers.delete(id);
        timer.fn();
      }
    },
    schedule(fn, ms) { const id = ++seq; timers.set(id, { at: now + ms, fn }); return id; },
    cancel(id) { timers.delete(id); },
    pending: () => timers.size,
  };
}

function adapter(options = {}) {
  const state = {
    counts: { initial: 0, renewal: 0, stop: 0 },
    inFlight: false,
    initialResolver: null,
    rejectRenewal: Boolean(options.rejectRenewal),
    initialId: options.initialId !== undefined ? options.initialId : 'TOKEN-SERVIDOR',
    entregado: options.entregado ?? true,
    stopError: Boolean(options.stopError),
  };
  const perform = async (kind, payload, result) => {
    if (state.inFlight) throw new Error('solicitudes superpuestas');
    state.inFlight = true;
    state.counts[kind] += 1;
    try {
      await Promise.resolve();
      return { ok: true, id_comando: payload.command.id_comando, entregado: state.entregado, ...result };
    } finally {
      state.inFlight = false;
    }
  };
  return {
    state,
    sendInitial(payload) {
      if (options.holdInitial) {
        state.counts.initial += 1;
        return new Promise((resolve) => { state.initialResolver = resolve; });
      }
      return perform('initial', payload, { idEjecucion: state.initialId });
    },
    sendRenewal(payload) {
      if (state.rejectRenewal) {
        state.counts.renewal += 1;
        return Promise.resolve({ ok: false, status: 409 });
      }
      return perform('renewal', payload, {});
    },
    sendStop(payload) {
      if (state.stopError) return Promise.reject(new Error('STOP falló'));
      return perform('stop', payload, {});
    },
  };
}

function makeController({ adapter: ad = adapter(), mode = MODES.LOCAL_SIMULATION, clock: c = clock(), onStateChange = () => {}, awaitAck = null } = {}) {
  const catalog = createCatalog(simulatedCatalog());
  const controller = new CommandController({
    clock: c.now, schedule: c.schedule, cancelSchedule: c.cancel,
    adapter: ad, catalog, mode, vehicleId: 1,
    log: { add() {} },
    awaitAck,
    onStateChange,
  });
  // En modo local el catálogo simulado es válido por diseño.
  controller.setCatalog(catalog, true);
  if (mode === MODES.REMOTE_COMMANDS) {
    controller.setRequirements({
      catalogValid: true, authorization: true, api: true, ws: true,
      deviceConnected: true, calibrated: true,
    });
  } else {
    controller.setRequirements({ catalogValid: true, calibrated: true });
  }
  return { controller, catalog, ad, c };
}

function interpretation(code, extra = {}) {
  return {
    code,
    name: code === 0 ? 'DETENER' : `CMD${code}`,
    reason: extra.reason ?? 'gesto',
    stop: Boolean(extra.stop),
    ambiguous: Boolean(extra.ambiguous),
    conflict: Boolean(extra.conflict),
    hands: { left: { valid: true }, right: { valid: true } },
    nextPrevious: { left: { tilt: 0, depthActive: false }, right: { pinch: false } },
  };
}

function oneHandInterpretation(code, extra = {}) {
  const value = interpretation(code, extra);
  return {
    ...value,
    hands: { left: { valid: false }, right: { valid: true } },
  };
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

test('inicia desarmado y no envía nada automáticamente', async () => {
  const { controller, ad } = makeController();
  assert.equal(controller.state, CONTROL_STATES.DISARMED);
  assert.equal(controller.armed, false);
  assert.equal(ad.state.counts.initial, 0);
  assert.equal(ad.state.counts.stop, 0);
});

test('armado explícito y confirmación de estabilidad de 250 ms', async () => {
  const { controller, ad, c } = makeController();
  assert.equal(controller.arm(), true);
  controller.onInterpretation(interpretation(1), 1000);
  assert.equal(controller.state, CONTROL_STATES.CONFIRMING);
  c.advance(249);
  controller.onInterpretation(interpretation(1), 1249);
  assert.equal(ad.state.counts.initial, 0);
  c.advance(1);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  assert.equal(ad.state.counts.initial, 1);
  assert.equal(controller.state, CONTROL_STATES.EXECUTING);
  assert.equal(controller.active.command.codigo, 1);
});

test('autoarmado tras calibración espera neutral y un gesto nuevo', async () => {
  const { controller, ad, c } = makeController();
  assert.equal(controller.autoArm('calibración completada'), true);
  assert.equal(controller.armed, true);
  assert.equal(controller.awaitNeutral, true);
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  assert.equal(ad.state.counts.initial, 0);

  const neutral = {
    ...interpretation(0, { stop: true, reason: 'No hay gesto válido: DETENER' }),
    hands: { left: { valid: false }, right: { valid: false } },
  };
  controller.onInterpretation(neutral, 1300);
  assert.equal(controller.awaitNeutral, false);
  controller.onInterpretation(interpretation(1), 1400);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1650);
  await flush();
  assert.equal(ad.state.counts.initial, 1);
  assert.equal(controller.armed, true);
});

test('deshabilitación voluntaria persiste hasta habilitación explícita', async () => {
  const { controller, ad, c } = makeController();
  controller.autoArm('calibración completada');
  controller.onInterpretation({ ...interpretation(0, { stop: true, reason: 'No hay gesto válido: DETENER' }), hands: { left: { valid: false }, right: { valid: false } } }, 1000);
  controller.onInterpretation(interpretation(1), 1100);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1350);
  await flush();
  controller.disable();
  await flush();
  assert.equal(controller.armed, false);
  assert.equal(controller.manualDisabled, true);
  controller.onInterpretation(interpretation(3), 1500);
  c.advance(250);
  controller.onInterpretation(interpretation(3), 1750);
  await flush();
  assert.equal(ad.state.counts.initial, 1);
  assert.equal(controller.arm(), true);
  controller.onInterpretation(interpretation(4), 1800);
  c.advance(250);
  controller.onInterpretation(interpretation(4), 2050);
  await flush();
  assert.equal(ad.state.counts.initial, 2);
});

test('una mano válida estabiliza sin reinicio por la mano opuesta ausente', async () => {
  const snapshots = [];
  const { controller, ad, c } = makeController({ onStateChange: (snapshot) => snapshots.push(snapshot) });
  controller.arm();
  controller.onInterpretation(oneHandInterpretation(9), 1000);
  c.advance(100);
  controller.onInterpretation(oneHandInterpretation(9), 1100);
  c.advance(149);
  controller.onInterpretation(oneHandInterpretation(9), 1249);
  assert.equal(ad.state.counts.initial, 0);
  assert.equal(controller.state, CONTROL_STATES.CONFIRMING);
  assert.equal(snapshots.at(-1).stabilizationMs, 249);
  assert.equal(snapshots.at(-1).stabilizationReason, 'Estabilización en curso');
  c.advance(1);
  controller.onInterpretation(oneHandInterpretation(9), 1250);
  await flush();
  assert.equal(ad.state.counts.initial, 1);
  assert.equal(controller.active.command.codigo, 9);
  assert.equal(snapshots.at(-1).stabilizationReason, 'Gesto confirmado');
});

test('un único movimiento activo, sin ráfagas ni colas', async () => {
  const { controller, ad, c } = makeController();
  controller.arm();
  for (let i = 0; i < 10; i += 1) {
    controller.onInterpretation(interpretation(1), 1000 + i * 50);
  }
  c.advance(500);
  await flush();
  assert.equal(ad.state.counts.initial, 1);
  assert.equal(controller.active.command.codigo, 1);
});

test('DETENER es inmediato y no espera estabilidad', async () => {
  const { controller, ad, c } = makeController();
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  assert.equal(controller.state, CONTROL_STATES.EXECUTING);
  controller.onInterpretation(interpretation(0, { stop: true, reason: 'ambos puños' }), 1300);
  await flush();
  assert.equal(ad.state.counts.stop, 1);
  assert.equal(controller.armed, true);
  assert.equal(controller.state, CONTROL_STATES.ARMED);
});

test('DETENER por puño cancela un candidato pendiente sin esperar 250 ms', async () => {
  const { controller, ad, c } = makeController();
  controller.arm();
  controller.onInterpretation(interpretation(12), 1000);
  c.advance(100);
  assert.equal(controller.state, CONTROL_STATES.CONFIRMING);
  controller.onInterpretation(interpretation(0, { stop: true, reason: 'puño cerrado' }), 1100);
  await flush();
  assert.equal(ad.state.counts.initial, 0);
  assert.equal(ad.state.counts.stop, 0);
  assert.equal(controller.candidate, null);
  assert.equal(controller.armed, true);
  assert.equal(controller.state, CONTROL_STATES.ARMED);
});

test('STOP gestual se deduplica y DETENER manual deshabilita', async () => {
  const { controller, ad, c } = makeController();
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.onInterpretation(interpretation(0, { stop: true }), 1300);
  controller.onInterpretation(interpretation(0, { stop: true }), 1310);
  controller.onInterpretation(interpretation(0, { stop: true }), 1320);
  await flush();
  assert.equal(ad.state.counts.stop, 1);
  controller.explicitStop();
  await flush();
  assert.equal(ad.state.counts.stop, 1);
  assert.equal(controller.armed, false);
  assert.equal(controller.manualDisabled, true);
});

test('registra transiciones de habilitación sanitizadas y conserva el último desarmado', async () => {
  const snapshots = [];
  const { controller } = makeController({ onStateChange: (snapshot) => snapshots.push(snapshot) });
  controller.arm();
  controller.disable('DETENER explícito de prueba');
  await flush();
  const last = snapshots.at(-1);
  assert.equal(last.armed, false);
  assert.equal(last.lastDisable.stopType, 'manual');
  assert.match(last.lastDisable.reason, /DETENER explícito/);
  assert.ok(last.lastDisable.correlationId.startsWith('ctl-'));
  assert.equal(JSON.stringify(last.transitionLog).includes('TOKEN'), false);
});

test('renovación secuencial y cancelación al perder el gesto', async () => {
  const { controller, ad, c } = makeController({ mode: MODES.REMOTE_COMMANDS });
  controller.arm();
  controller.onInterpretation(interpretation(6), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(6), 1250);
  await flush();
  assert.equal(controller.active.renewable, true);
  c.advance(500);
  await flush();
  assert.equal(ad.state.counts.renewal, 1);
  assert.equal(c.pending(), 1);
  controller.onInterpretation(interpretation(null), 1751);
  await flush();
  assert.equal(controller.active, null);
  assert.equal(c.pending(), 0);
  assert.equal(ad.state.counts.stop, 1);
});

test('sin id_ejecucion emitido no se renueva', async () => {
  const { controller, ad, c } = makeController({ mode: MODES.REMOTE_COMMANDS, adapter: adapter({ initialId: null, entregado: false }) });
  controller.arm();
  controller.onInterpretation(interpretation(8), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(8), 1250);
  await flush();
  assert.equal(controller.active.renewable, false);
  c.advance(1500);
  await flush();
  assert.equal(ad.state.counts.renewal, 0);
});

test('renovación rechazada cancela la ejecución', async () => {
  const { controller, ad, c } = makeController({ mode: MODES.REMOTE_COMMANDS, adapter: adapter({ rejectRenewal: true }) });
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  c.advance(500);
  await flush();
  assert.equal(ad.state.counts.renewal, 1);
  assert.equal(ad.state.counts.stop, 1);
  assert.equal(controller.active, null);
});

test('respuesta tardía no reactiva una ejecución cancelada', async () => {
  const { controller, ad, c } = makeController({ mode: MODES.REMOTE_COMMANDS, adapter: adapter({ holdInitial: true }) });
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.explicitStop();
  await flush();
  ad.state.initialResolver({ ok: true, id_comando: 9001, idEjecucion: 'TARDIO' });
  await flush();
  assert.equal(controller.active, null);
  assert.equal(controller.armed, false);
  assert.equal(controller.manualDisabled, true);
});

test('cambio de dirección y conflictos cancelan la ejecución', async () => {
  const { controller, ad, c } = makeController();
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.onInterpretation(interpretation(3), 1300);
  await flush();
  assert.equal(ad.state.counts.stop, 1);
  assert.equal(controller.armed, true);

  const second = makeController();
  second.controller.arm();
  second.controller.onInterpretation(interpretation(1, { conflict: true }), 1000);
  await flush();
  assert.equal(second.ad.state.counts.initial, 0);
  // Sin ejecución iniciada no se envía un STOP remoto redundante.
  assert.equal(second.ad.state.counts.stop, 0);
});

test('control armado ejecuta varios gestos consecutivos sin rearmar', async () => {
  const { controller, ad, c } = makeController();
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.onInterpretation(interpretation(0, { stop: true, reason: 'puño cerrado' }), 1300);
  await flush();
  assert.equal(controller.state, CONTROL_STATES.ARMED);
  assert.equal(controller.armed, true);
  controller.onInterpretation(interpretation(3), 1400);
  c.advance(250);
  controller.onInterpretation(interpretation(3), 1650);
  await flush();
  assert.equal(ad.state.counts.initial, 2);
  assert.equal(controller.active.command.codigo, 3);
});

test('ausencia de manos detiene y permite un gesto nuevo mientras sigue armado', async () => {
  const { controller, ad, c } = makeController();
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.onInterpretation(interpretation(null), 1300);
  await flush();
  assert.equal(ad.state.counts.stop, 1);
  assert.equal(controller.state, CONTROL_STATES.ARMED);
  controller.onInterpretation(interpretation(4), 1400);
  c.advance(250);
  controller.onInterpretation(interpretation(4), 1650);
  await flush();
  assert.equal(ad.state.counts.initial, 2);
  assert.equal(controller.active.command.codigo, 4);
});

test('fallo de DETENER impide el siguiente movimiento y desarma', async () => {
  const { controller, ad, c } = makeController({ adapter: adapter({ stopError: true }) });
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.onInterpretation(interpretation(0, { stop: true }), 1300);
  await flush();
  assert.equal(ad.state.counts.stop, 0);
  assert.equal(controller.armed, false);
  controller.onInterpretation(interpretation(3), 1400);
  c.advance(250);
  controller.onInterpretation(interpretation(3), 1650);
  await flush();
  assert.equal(ad.state.counts.initial, 1);
});

test('ACK de DETENER ausente impide reanudar el movimiento remoto', async () => {
  const { controller, ad, c } = makeController({
    mode: MODES.REMOTE_COMMANDS,
    awaitAck: async () => false,
  });
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.onInterpretation(interpretation(0, { stop: true }), 1300);
  await flush();
  assert.equal(ad.state.counts.stop, 1);
  assert.equal(controller.armed, false);
  controller.onInterpretation(interpretation(3), 1400);
  c.advance(250);
  controller.onInterpretation(interpretation(3), 1650);
  await flush();
  assert.equal(ad.state.counts.initial, 1);
});

test('pérdida de seguimiento persistente y supervisión independiente', async () => {
  const { controller, ad, c } = makeController();
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  // La última inferencia válida reportó ausencia de manos; el watchdog
  // conserva el umbral de 200 ms para este caso observado.
  controller.lastResultHadHands = false;
  c.advance(201);
  controller.onSupervisionTick(1451);
  await flush();
  assert.equal(ad.state.counts.stop, 1);
  assert.equal(controller.armed, true);
});

test('inferencia lenta pero funcional no se confunde con pérdida de seguimiento', async () => {
  const { controller, ad } = makeController();
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.onSupervisionTick(1451);
  await flush();
  assert.equal(ad.state.counts.stop, 0);
  assert.equal(controller.armed, true);
  controller.onInterpretation(interpretation(1), 1528);
  assert.ok(controller.inferenceFps > 3 && controller.inferenceFps < 5);
});

test('inferencia detenida desarma aunque no lleguen nuevos resultados', async () => {
  const { controller, ad } = makeController();
  controller.arm();
  controller.onInterpretation(interpretation(null), 1000);
  controller.onSupervisionTick(3000);
  await flush();
  assert.equal(controller.armed, false);
  assert.equal(ad.state.counts.stop, 0);
});

test('cámara, página, HTTP, WSS, sesión, catálogo y dispositivo cancelan', async () => {
  for (const event of ['onCameraClosed', 'onVisibilityHidden', 'onHttpError', 'onWsError', 'onSessionExpired', 'onCatalogInvalid', 'onDeviceDetected']) {
    const { controller } = makeController();
    controller.arm();
    if (event === 'onHttpError' || event === 'onWsError') controller[event](401);
    else controller[event]();
    assert.equal(controller.armed, false, event);
    assert.equal(controller.state, CONTROL_STATES.DISARMED, event);
  }
});

test('reconexión WSS no reproduce comandos', async () => {
  const { controller, ad } = makeController({ mode: MODES.REMOTE_COMMANDS });
  controller.arm();
  controller.onWsEvent({ event: 'device_disconnected', id_vehiculo: 1 });
  controller.onWsEvent({ event: 'estado_actual', id_vehiculo: 1, device_conectado: false });
  await flush();
  assert.equal(ad.state.counts.initial, 0);
  assert.equal(ad.state.counts.stop, 0);
});

test('dispositivo conectado es requisito esperado del control real y no cancela', async () => {
  const { controller, ad, c } = makeController({ mode: MODES.REMOTE_COMMANDS });
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.onWsEvent({ event: 'device_connected', id_vehiculo: 1 });
  await flush();
  assert.equal(ad.state.counts.stop, 0);
  assert.equal(controller.active.command.codigo, 1);
  assert.equal(controller.deviceConnected, true);
});

test('pérdida del ESP8266 cancela la ejecución real y no la reactiva', async () => {
  const { controller, ad, c } = makeController({ mode: MODES.REMOTE_COMMANDS });
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.onWsEvent({ event: 'device_connected', id_vehiculo: 1 });
  controller.onWsEvent({ event: 'device_disconnected', id_vehiculo: 1 });
  await flush();
  assert.equal(ad.state.counts.stop, 1);
  assert.equal(controller.active, null);
  assert.equal(controller.armed, false);
});

test('ACK real correlacionado de DETENER conserva armado y permite el siguiente gesto', async () => {
  let ackArgs = null;
  const { controller, ad, c } = makeController({
    mode: MODES.REMOTE_COMMANDS,
    awaitAck: async (args) => { ackArgs = args; return true; },
  });
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.onInterpretation(interpretation(0, { stop: true, reason: 'cambio de gesto' }), 1300);
  await flush();
  assert.equal(ad.state.counts.stop, 1);
  assert.equal(ackArgs.commandCode, 0);
  assert.equal(controller.armed, true);
  assert.equal(controller.state, CONTROL_STATES.ARMED);
  controller.onInterpretation(interpretation(3), 1400);
  c.advance(250);
  controller.onInterpretation(interpretation(3), 1650);
  await flush();
  assert.equal(ad.state.counts.initial, 2);
  assert.equal(controller.active.command.codigo, 3);
});

test('pérdida del WSS cancela renovaciones y solicita DETENER una sola vez', async () => {
  const { controller, ad, c } = makeController({ mode: MODES.REMOTE_COMMANDS });
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.onWsError();
  await flush();
  assert.equal(ad.state.counts.stop, 1);
  assert.equal(controller.active, null);
  assert.equal(controller.armed, false);
  c.advance(1000);
  await flush();
  assert.equal(ad.state.counts.renewal, 0);
  assert.equal(ad.state.counts.stop, 1);
});

test('modo diagnóstico nunca arma ni envía', async () => {
  const { controller, ad } = makeController({ mode: MODES.REMOTE_DIAGNOSTIC });
  assert.equal(controller.arm(), false);
  assert.equal(ad.state.counts.initial, 0);
});

test('cierre de cámara pide DETENER solo si existía ejecución remota', async () => {
  const { controller, ad, c } = makeController({ mode: MODES.REMOTE_COMMANDS });
  controller.arm();
  controller.onCameraClosed();
  await flush();
  assert.equal(ad.state.counts.stop, 0);
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.onCameraClosed();
  await flush();
  assert.equal(ad.state.counts.stop, 1);
});

test('una solicitud inicial pendiente bloquea repetición del mismo gesto', async () => {
  const { controller, ad, c } = makeController({ adapter: adapter({ holdInitial: true }) });
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.onInterpretation(interpretation(1), 1500);
  controller.onInterpretation(interpretation(1), 1750);
  assert.equal(ad.state.counts.initial, 1);
  assert.equal(controller.pendingInitial.command.codigo, 1);
  ad.state.initialResolver({ ok: true, id_comando: 9001, idEjecucion: 'TARDIO' });
  await flush();
  assert.equal(controller.active.command.codigo, 1);
});

test('cambio de gesto durante solicitud inicial cancela la intención y no encola', async () => {
  const { controller, ad, c } = makeController({ adapter: adapter({ holdInitial: true }) });
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.onInterpretation(interpretation(3), 1300);
  controller.onInterpretation(interpretation(3), 1550);
  assert.equal(ad.state.counts.initial, 1);
  assert.equal(ad.state.counts.stop, 1);
  assert.equal(controller.pendingInitial, null);
  ad.state.initialResolver({ ok: true, id_comando: 9001, idEjecucion: 'TARDIO' });
  await flush();
  assert.equal(controller.active, null);
  assert.equal(controller.armed, true);
});

test('DETENER manual sin movimiento solicita código 0 y deja el control deshabilitado', async () => {
  const { controller, ad } = makeController();
  controller.arm();
  controller.manualStop();
  await flush();
  assert.equal(ad.state.counts.stop, 1);
  assert.equal(controller.armed, false);
  assert.equal(controller.manualDisabled, true);
});

test('una parada antigua no limpia el bloqueo de una operación posterior', async () => {
  let releaseStop;
  const delayed = adapter();
  delayed.sendStop = () => new Promise((resolve) => { releaseStop = resolve; });
  const { controller } = makeController({ adapter: delayed });
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.onInterpretation(interpretation(0, { stop: true }), 1300);
  assert.equal(controller.stopPending, true);
  controller.manualStop();
  assert.equal(controller.armed, false);
  releaseStop({ ok: true, id_comando: 9000 });
  await flush();
  assert.equal(controller.stopPending, false);
  assert.equal(controller.armed, false);
  assert.equal(controller.arm(), true);
});

test('la supervisión cancela una solicitud inicial sin active ni candidate', async () => {
  const { controller, ad, c } = makeController({ adapter: adapter({ holdInitial: true }) });
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  c.advance(250);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
  controller.onSupervisionTick(3000);
  await flush();
  assert.equal(ad.state.counts.initial, 1);
  assert.equal(ad.state.counts.stop, 1);
  assert.equal(controller.pendingInitial, null);
  assert.equal(controller.armed, false);
  ad.state.initialResolver({ ok: true, id_comando: 9001, idEjecucion: 'TARDIO' });
  await flush();
  assert.equal(controller.active, null);
});
