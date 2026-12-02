import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiClient, RemoteCommandAdapter } from '../assets/js/api-client.js';
import { CommandController } from '../assets/js/command-controller.js';
import { createCatalog, simulatedCatalog } from '../assets/js/command-catalog.js';
import { CONTROL_STATES, MODES } from '../assets/js/config.js';
import { WsClient } from '../assets/js/ws-client.js';

class IntegrationSocket {
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.handlers = new Map();
  }

  addEventListener(type, handler) {
    if (!this.handlers.has(type)) this.handlers.set(type, []);
    this.handlers.get(type).push(handler);
  }

  emit(type, event = {}) {
    for (const handler of this.handlers.get(type) ?? []) handler(event);
  }

  open() {
    this.readyState = 1;
    this.emit('open', {});
  }

  close() {
    this.readyState = 3;
    this.emit('close', { code: 1000 });
  }
}

function response(payload, status = 201) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => payload,
  };
}

function ackPayload(sequence, { session = 2, code = 0, vehicleId = 1 } = {}) {
  return {
    event: 'estado_ack',
    id_vehiculo: vehicleId,
    valido: true,
    registro: { sesion: session, secuencia: sequence, codigo: code, estado: 'ACEPTADO' },
  };
}

function createStack({ stopAck = 'none', stopStatus = 201 } = {}) {
  const sockets = [];
  const calls = [];
  const state = { stopAck, sequence: 0 };
  const SocketImpl = class extends IntegrationSocket {
    constructor(url) {
      super(url);
      sockets.push(this);
    }
  };
  const emitAck = (options = {}) => {
    const socket = sockets.at(-1);
    if (!socket) return;
    state.sequence += 1;
    socket.emit('message', { data: JSON.stringify(ackPayload(state.sequence, options)) });
  };
  const fetchImpl = async (_input, init = {}) => {
    const body = JSON.parse(init.body ?? '{}');
    const at = performance.now();
    calls.push({ body, at });
    if (body.id_comando === 9000) {
      if (state.stopAck === 'early') emitAck();
      if (state.stopAck === 'late') setTimeout(() => emitAck(), 0);
      return response({
        message: 'accepted', id_vehiculo: 1, id_comando: 9000,
        codigo: 0, entregado: true, id_ejecucion: null,
      }, stopStatus);
    }
    return response({
      message: 'accepted', id_vehiculo: 1, id_comando: body.id_comando,
      codigo: body.id_comando - 9000, entregado: true,
      id_ejecucion: body.origen === 'MANUAL' ? 'server-execution-1' : null,
    });
  };
  const api = new ApiClient({ baseUrl: 'https://simulated.invalid', fetchImpl });
  const adapter = new RemoteCommandAdapter({ api, vehicleId: 1, connected: () => true });
  const ws = new WsClient({
    baseUrl: 'wss://simulated.invalid', vehicleId: 1,
    WebSocketImpl: SocketImpl, reconnect: false,
  });
  ws.connect('simulated-token');
  const socket = sockets.at(-1);
  socket.open();
  socket.emit('message', { data: JSON.stringify({ event: 'handshake_ack', id_vehiculo: 1, sesion: 2 }) });

  const catalog = createCatalog(simulatedCatalog());
  const controller = new CommandController({
    adapter, catalog, mode: MODES.REMOTE_COMMANDS, vehicleId: 1,
    awaitAck: (args) => ws.waitForAck(args),
    getAckFrontier: () => ws.getAckFrontier(),
    ackTimeoutMs: 25,
    log: { add() {} },
  });
  controller.setCatalog(catalog, true);
  controller.setRequirements({
    catalogValid: true, authorization: true, api: true, ws: true,
    deviceConnected: true, calibrated: true,
  });
  return { state, calls, sockets, emitAck, api, adapter, ws, controller, catalog };
}

function interpretation(code, extra = {}) {
  return {
    code,
    name: code === 0 ? 'DETENER' : `CMD${code}`,
    reason: extra.reason ?? 'gesto',
    stop: Boolean(extra.stop),
    ambiguous: false,
    conflict: false,
    hands: { left: { valid: true }, right: { valid: true } },
  };
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolve) => setImmediate(resolve));
  await Promise.resolve();
}

async function startMovement(controller) {
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
}

test('integración real: REST aceptado, ACK temprano y siguiente STOP se correlacionan sin falsear movimiento físico', async () => {
  const stack = createStack({ stopAck: 'early' });
  await startMovement(stack.controller);
  assert.equal(stack.controller.active?.command.codigo, 1);
  stack.controller.onInterpretation(interpretation(0, { stop: true }), 1300);
  await flush();
  const stop = stack.controller.lastStopCompleted;
  assert.equal(stop.transportAccepted, true);
  assert.equal(stop.acknowledged, true);
  assert.equal(stop.confirmation, 'ACK_VALIDO');
  assert.equal(stop.completed, true);
  assert.equal(stack.controller.armed, true);
  assert.deepEqual(stack.calls.map((call) => call.body.id_comando), [9001, 9000]);
  assert.equal(stop.timings.ackMs >= 0, true);
  stack.ws.disconnect({ silent: true });
});

test('H-03: deshabilitación crítica invalida STOP pendiente y ACK tardío no rearma', async () => {
  const stack = createStack({ stopAck: 'none' });
  await startMovement(stack.controller);
  stack.controller.onInterpretation(interpretation(0, { stop: true }), 1300);
  await flush();
  assert.equal(stack.controller.stopPending, true);
  stack.controller.onCameraClosed();
  stack.emitAck();
  await flush();
  assert.equal(stack.controller.state, CONTROL_STATES.DISARMED);
  assert.equal(stack.controller.armed, false);
  assert.equal(stack.controller.active, null);
  assert.equal(stack.controller.renewalTimer, null);
  assert.equal(stack.controller.lastStopCompleted.completed, false);
  assert.equal(stack.controller.lastStopCompleted.confirmation, 'ACK_VALIDO_CONTEXTO_OBSOLETO');
  stack.ws.disconnect({ silent: true });
});

test('H-07: cambio de sesión WSS deja la confirmación desconocida y descarta el ACK del socket anterior', async () => {
  const stack = createStack({ stopAck: 'none' });
  await startMovement(stack.controller);
  stack.controller.onInterpretation(interpretation(0, { stop: true }), 1300);
  await flush();
  const oldSocket = stack.sockets.at(-1);
  assert.equal(stack.controller.stopPending, true);
  stack.ws.disconnect({ silent: true });
  oldSocket.emit('message', { data: JSON.stringify(ackPayload(1, { session: 2 })) });
  await flush();
  assert.equal(stack.controller.state, CONTROL_STATES.DISARMED);
  assert.equal(stack.controller.lastStopCompleted.completed, false);
  assert.equal(stack.controller.lastStopCompleted.confirmation, 'ACK_AUSENTE_O_INCIERTO');
  assert.equal(stack.controller.active, null);
});

test('H-06 registra mediciones simuladas de STOP sin presentarlas como latencia física', async () => {
  const metrics = [];
  const manualStack = createStack({ stopAck: 'none' });
  const manualIntentAt = performance.now();
  manualStack.controller.manualStop();
  await flush();
  const manualStop = manualStack.controller.lastStopCompleted;
  metrics.push({
    scenario: 'manual-sin-movimiento',
    intentToSendMs: manualStop.timings.intentToSendMs,
    restResponseMs: manualStop.timings.restResponseMs,
    ackMs: manualStop.timings.ackMs,
    totalMs: manualStop.timings.totalMs,
    confirmation: manualStop.confirmation,
    observedFromIntentMs: Math.max(0, performance.now() - manualIntentAt),
  });
  manualStack.ws.disconnect({ silent: true });
  for (const stopAck of ['none', 'early', 'late']) {
    const stack = createStack({ stopAck });
    await startMovement(stack.controller);
    stack.controller.onInterpretation(interpretation(0, { stop: true }), 1300);
    await flush();
    await new Promise((resolve) => setTimeout(resolve, 35));
    await flush();
    const stop = stack.controller.lastStopCompleted;
    metrics.push({
      scenario: stopAck,
      intentToSendMs: stop.timings.intentToSendMs,
      restResponseMs: stop.timings.restResponseMs,
      ackMs: stop.timings.ackMs,
      totalMs: stop.timings.totalMs,
      confirmation: stop.confirmation,
    });
    assert.equal(Number.isFinite(stop.timings.totalMs), true);
    stack.ws.disconnect({ silent: true });
  }
  assert.equal(metrics.some((item) => item.confirmation === 'ACK_AUSENTE_O_INCIERTO'), true);
  assert.equal(metrics.some((item) => item.confirmation === 'ACK_VALIDO'), true);
  console.log(`CV-06.3.15-C STOP_METRICS_SIMULATED ${JSON.stringify(metrics)}`);
});

test('H-06 integra STOP durante solicitud inicial, renovación 409 y timeout REST', async () => {
  const catalog = createCatalog(simulatedCatalog());
  const initialCommand = catalog.resolveByCode(1);
  const stopCommand = catalog.resolveByCode(0);
  const calls = [];
  let releaseInitial;
  let releaseRenewal;
  let mode = 'initial';
  const fetchImpl = async (_input, init = {}) => {
    const body = JSON.parse(init.body ?? '{}');
    calls.push({ body, at: performance.now() });
    if (mode === 'initial' && body.origen === 'MANUAL' && body.id_comando === initialCommand.id_comando) {
      return new Promise((resolve) => { releaseInitial = () => resolve(response({
        message: 'accepted', id_vehiculo: 1, id_comando: body.id_comando,
        codigo: 1, entregado: true, id_ejecucion: 'initial-execution',
      })); });
    }
    if (mode === 'renewal-409' && body.origen === 'RENOVACION_MANUAL') {
      return new Promise((resolve) => { releaseRenewal = () => resolve(response({ detail: 'cancelled' }, 409)); });
    }
    return response({
      message: 'accepted', id_vehiculo: 1, id_comando: body.id_comando,
      codigo: body.id_comando === stopCommand.id_comando ? 0 : 1,
      entregado: true, id_ejecucion: null,
    });
  };
  const api = new ApiClient({ baseUrl: 'https://simulated.invalid', fetchImpl });
  const adapter = new RemoteCommandAdapter({ api, vehicleId: 1, connected: () => true });

  const intentInitialAt = performance.now();
  const initial = adapter.sendInitial({ command: initialCommand });
  const stopDuringInitial = adapter.sendStop({ command: stopCommand });
  assert.equal(calls.length, 1);
  releaseInitial();
  await initial;
  const stopInitialResponse = await stopDuringInitial;
  const initialMetrics = {
    intentToSendMs: calls[1].at - intentInitialAt,
    restResponseMs: stopInitialResponse.completedAt - stopInitialResponse.sentAt,
  };
  assert.equal(calls[1].body.id_comando, stopCommand.id_comando);

  mode = 'renewal-409';
  const intentRenewalAt = performance.now();
  const renewal = adapter.sendRenewal({ command: initialCommand, token: 'server-issued' });
  const stopDuringRenewal = adapter.sendStop({ command: stopCommand });
  assert.equal(calls.at(-1).body.origen, 'RENOVACION_MANUAL');
  releaseRenewal();
  await assert.rejects(() => renewal, (error) => error?.status === 409);
  const stopRenewalResponse = await stopDuringRenewal;
  assert.equal(calls.at(-1).body.id_comando, stopCommand.id_comando);

  const timeoutApi = new ApiClient({
    baseUrl: 'https://simulated.invalid', timeoutMs: 5,
    fetchImpl: async (_input, init = {}) => new Promise((resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('timeout'), { name: 'AbortError' })));
    }),
  });
  const timeoutAdapter = new RemoteCommandAdapter({ api: timeoutApi, vehicleId: 1 });
  await assert.rejects(() => timeoutAdapter.sendStop({ command: stopCommand }), /tardó demasiado|cancelada/);
  console.log(`CV-06.3.15-C STOP_PENDING_METRICS ${JSON.stringify({
    initial: initialMetrics,
    renewal409IntentToStopSendMs: calls.at(-1).at - intentRenewalAt,
    renewal409RestResponseMs: stopRenewalResponse.completedAt - stopRenewalResponse.sentAt,
    timeout: 'REST_TIMEOUT',
  })}`);
});
