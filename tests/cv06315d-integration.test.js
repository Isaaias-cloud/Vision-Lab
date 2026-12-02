import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiClient, RemoteCommandAdapter } from '../assets/js/api-client.js';
import { CommandController } from '../assets/js/command-controller.js';
import { createCatalog, simulatedCatalog } from '../assets/js/command-catalog.js';
import { CONTROL_STATES, LIMITS, MODES, PROJECT_CONFIG } from '../assets/js/config.js';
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

function sessionPayload(session, vehicleId = 1) {
  return { event: 'device_ready', id_vehiculo: vehicleId, sesion: session, conectado: true };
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

function createRemoteStack({ stopAck = 'none', onSessionChange = () => {} } = {}) {
  const sockets = [];
  const calls = [];
  const state = { sequence: 0 };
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
  const emitSession = (session) => {
    const socket = sockets.at(-1);
    socket?.emit('message', { data: JSON.stringify(sessionPayload(session)) });
  };
  const fetchImpl = async (_input, init = {}) => {
    const body = JSON.parse(init.body ?? '{}');
    calls.push({ body, at: performance.now() });
    if (body.id_comando === 9000) {
      if (stopAck === 'early') emitAck();
      if (stopAck === 'late') setTimeout(() => emitAck(), 0);
      return response({
        message: 'accepted', id_vehiculo: 1, id_comando: 9000,
        codigo: 0, entregado: true, id_ejecucion: null,
      });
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
    WebSocketImpl: SocketImpl, reconnect: false, onSessionChange,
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
  return { state, calls, sockets, emitAck, emitSession, api, adapter, ws, controller, catalog };
}

async function startMovement(controller) {
  controller.arm();
  controller.onInterpretation(interpretation(1), 1000);
  controller.onInterpretation(interpretation(1), 1250);
  await flush();
}

function closeStack(stack) {
  stack.ws.disconnect({ silent: true });
}

function createWsStack({ onSessionChange = () => {} } = {}) {
  const sockets = [];
  const SocketImpl = class extends IntegrationSocket {
    constructor(url) {
      super(url);
      sockets.push(this);
    }
  };
  const ws = new WsClient({
    baseUrl: 'wss://simulated.invalid', vehicleId: 1,
    WebSocketImpl: SocketImpl, reconnect: false, onSessionChange,
  });
  ws.connect('simulated-token');
  const socket = sockets.at(-1);
  socket.open();
  socket.emit('message', { data: JSON.stringify({ event: 'handshake_ack', id_vehiculo: 1, sesion: 2 }) });
  return { ws, sockets, socket };
}

test('D-01 regresión: inferencia detenida durante STOP pendiente no rearma con ACK tardío', async () => {
  const stack = createRemoteStack();
  await startMovement(stack.controller);
  stack.controller.onInterpretation(interpretation(0, { stop: true }), 1300);
  await flush();
  assert.equal(stack.controller.stopPending, true);
  stack.controller.onSupervisionTick(2301);
  assert.equal(stack.controller.state, CONTROL_STATES.DISARMED);
  stack.emitAck();
  await flush();
  assert.equal(stack.controller.armed, false, 'el código original permite que el ACK tardío rearme');
  closeStack(stack);
});

test('D-02 regresión: cambio de sesión en el mismo socket invalida el waiter anterior', async () => {
  const stack = createWsStack();
  const frontier = stack.ws.getAckFrontier();
  const startedAt = performance.now();
  const waiter = stack.ws.waitForAck({
    commandId: null, commandCode: 0, vehicleId: 1, timeoutMs: 40, frontier,
  });
  stack.socket.emit('message', { data: JSON.stringify(sessionPayload(3)) });
  stack.socket.emit('message', { data: JSON.stringify(ackPayload(1, { session: 2 })) });
  const result = await waiter;
  assert.equal(result, false, 'el código original acepta el ACK de la sesión anterior');
  assert.equal(performance.now() - startedAt < 35, true);
  stack.ws.disconnect({ silent: true });
});

test('D-02 regresión: ACK temprano de la sesión anterior queda fuera del historial elegible', async () => {
  const stack = createWsStack();
  const frontier = stack.ws.getAckFrontier();
  stack.socket.emit('message', { data: JSON.stringify(ackPayload(1, { session: 2 })) });
  stack.socket.emit('message', { data: JSON.stringify(sessionPayload(3)) });
  const result = await stack.ws.waitForAck({
    commandId: null, commandCode: 0, vehicleId: 1, timeoutMs: 5, frontier,
  });
  assert.equal(result, false, 'el código original reutiliza el ACK temprano stale');
  stack.ws.disconnect({ silent: true });
});

test('D-04.01 inferencia congelada mantiene STOP pendiente sin reanudar', async () => {
  const stack = createRemoteStack();
  await startMovement(stack.controller);
  stack.controller.onInterpretation(interpretation(0, { stop: true }), 1300);
  await flush();
  stack.controller.onSupervisionTick(2301);
  assert.equal(stack.controller.armed, false);
  assert.equal(stack.controller.state, CONTROL_STATES.DISARMED);
  closeStack(stack);
});

test('D-04.02 ACK tardío después de congelamiento no rehabilita', async () => {
  const stack = createRemoteStack();
  await startMovement(stack.controller);
  stack.controller.onInterpretation(interpretation(0, { stop: true }), 1300);
  await flush();
  stack.controller.onSupervisionTick(2301);
  stack.emitAck();
  await flush();
  assert.equal(stack.controller.lastStopCompleted.confirmation, 'ACK_VALIDO_CONTEXTO_OBSOLETO');
  assert.equal(stack.controller.armed, false);
  closeStack(stack);
});

test('D-04.03 nuevos gestos tras deshabilitación crítica no generan movimientos ni renovaciones', async () => {
  const stack = createRemoteStack();
  await startMovement(stack.controller);
  stack.controller.onInterpretation(interpretation(0, { stop: true }), 1300);
  await flush();
  stack.controller.onSupervisionTick(2301);
  stack.emitAck();
  await flush();
  const before = stack.calls.length;
  stack.controller.onInterpretation(interpretation(1), 3000);
  stack.controller.onInterpretation(interpretation(1), 3250);
  await flush();
  assert.equal(stack.calls.length, before);
  assert.equal(stack.controller.renewalTimer, null);
  closeStack(stack);
});

test('D-04.04 DETENER manual durante STOP gestual no duplica la parada', async () => {
  const stack = createRemoteStack();
  await startMovement(stack.controller);
  stack.controller.onInterpretation(interpretation(0, { stop: true }), 1300);
  await flush();
  stack.controller.manualStop();
  assert.equal(stack.calls.filter(({ body }) => body.id_comando === 9000).length, 1);
  stack.emitAck();
  await flush();
  assert.equal(stack.controller.armed, false);
  closeStack(stack);
});

test('D-04.05 cambio de sesión en el mismo socket invalida el contexto del controlador', async () => {
  let controller;
  const stack = createRemoteStack({ onSessionChange: (change) => controller?.onDeviceSessionChanged(change) });
  controller = stack.controller;
  await startMovement(controller);
  stack.emitSession(3);
  await flush();
  assert.equal(controller.armed, false);
  assert.equal(controller.active, null);
  assert.equal(controller.renewalTimer, null);
  closeStack(stack);
});

test('D-04.06 ACK de sesión anterior no confirma la operación', async () => {
  const stack = createRemoteStack();
  const frontier = stack.ws.getAckFrontier();
  const waiter = stack.ws.waitForAck({ commandId: null, commandCode: 0, vehicleId: 1, timeoutMs: 20, frontier });
  stack.emitSession(3);
  stack.emitAck({ session: 2 });
  assert.equal(await waiter, false);
  closeStack(stack);
});

test('D-04.07 ACK temprano almacenado antes del cambio de sesión no confirma', async () => {
  const stack = createWsStack();
  const frontier = stack.ws.getAckFrontier();
  stack.socket.emit('message', { data: JSON.stringify(ackPayload(1, { session: 2 })) });
  stack.socket.emit('message', { data: JSON.stringify(sessionPayload(3)) });
  assert.equal(await stack.ws.waitForAck({ commandId: null, commandCode: 0, vehicleId: 1, timeoutMs: 5, frontier }), false);
  stack.ws.disconnect({ silent: true });
});

test('D-04.08 ACK de sesión nueva no confirma una operación de sesión anterior', async () => {
  const stack = createRemoteStack();
  const frontier = stack.ws.getAckFrontier();
  const waiter = stack.ws.waitForAck({ commandId: null, commandCode: 0, vehicleId: 1, timeoutMs: 10, frontier });
  stack.emitSession(3);
  stack.emitAck({ session: 3 });
  assert.equal(await waiter, false);
  closeStack(stack);
});

test('D-04.09 device_ready repetido de la misma sesión no deshabilita', async () => {
  let changes = 0;
  const stack = createRemoteStack({ onSessionChange: () => { changes += 1; } });
  stack.emitSession(2);
  stack.emitSession(2);
  assert.equal(changes, 0);
  assert.equal(stack.ws.deviceSession, 2);
  closeStack(stack);
});

test('D-04.10 una nueva operación exige habilitación explícita tras recuperar la sesión', async () => {
  let controller;
  const stack = createRemoteStack({ onSessionChange: (change) => controller?.onDeviceSessionChanged(change) });
  controller = stack.controller;
  await startMovement(controller);
  stack.emitSession(3);
  await flush();
  assert.equal(controller.armed, false);
  assert.equal(controller.arm(), true);
  controller.onInterpretation(interpretation(1), 2000);
  controller.onInterpretation(interpretation(1), 2250);
  await flush();
  assert.equal(stack.calls.filter(({ body }) => body.id_comando === 9001).length, 2);
  controller.dispose();
  closeStack(stack);
});

test('D-04.11 solicitud inicial bloqueada hasta timeout no se duplica', async () => {
  const command = createCatalog(simulatedCatalog()).resolveByCode(1);
  let aborted = false;
  const api = new ApiClient({
    baseUrl: 'https://simulated.invalid', timeoutMs: 8,
    fetchImpl: async (_input, init = {}) => new Promise((resolve, reject) => {
      init.signal?.addEventListener('abort', () => { aborted = true; reject(Object.assign(new Error('timeout'), { name: 'AbortError' })); });
    }),
  });
  const adapter = new RemoteCommandAdapter({ api, vehicleId: 1 });
  await assert.rejects(() => adapter.sendInitial({ command }), /tardó demasiado|cancelada/);
  assert.equal(aborted, true);
});

test('D-04.12 renovación bloqueada hasta timeout no deja ejecución concurrente', async () => {
  const command = createCatalog(simulatedCatalog()).resolveByCode(1);
  let calls = 0;
  const api = new ApiClient({
    baseUrl: 'https://simulated.invalid', timeoutMs: 8,
    fetchImpl: async (_input, init = {}) => {
      calls += 1;
      return new Promise((resolve, reject) => init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('timeout'), { name: 'AbortError' }))));
    },
  });
  const adapter = new RemoteCommandAdapter({ api, vehicleId: 1 });
  await assert.rejects(() => adapter.sendRenewal({ command, token: 'server-issued' }), /tardó demasiado|cancelada/);
  assert.equal(calls, 1);
});

test('D-04.13 renovación HTTP 409 se conserva como rechazo y no se transforma en ACK', async () => {
  const command = createCatalog(simulatedCatalog()).resolveByCode(1);
  const api = new ApiClient({
    baseUrl: 'https://simulated.invalid',
    fetchImpl: async () => response({ detail: 'cancelled' }, 409),
  });
  const adapter = new RemoteCommandAdapter({ api, vehicleId: 1 });
  await assert.rejects(() => adapter.sendRenewal({ command, token: 'server-issued' }), (error) => error?.status === 409);
});

test('D-04.14 solicitud anterior resuelta cerca del timeout conserva su respuesta', async () => {
  const command = createCatalog(simulatedCatalog()).resolveByCode(1);
  const api = new ApiClient({
    baseUrl: 'https://simulated.invalid', timeoutMs: 30,
    fetchImpl: async () => new Promise((resolve) => setTimeout(() => resolve(response({
      message: 'accepted', id_vehiculo: 1, id_comando: command.id_comando,
      codigo: 1, entregado: true, id_ejecucion: 'server-execution-1',
    })), 15)),
  });
  const adapter = new RemoteCommandAdapter({ api, vehicleId: 1 });
  const result = await adapter.sendInitial({ command });
  assert.equal(result.ok, true);
});

test('D-04.15 fetch cancelado no asegura que el backend no haya recibido la operación', async () => {
  let serverReceived = false;
  const api = new ApiClient({
    baseUrl: 'https://simulated.invalid', timeoutMs: 30,
    fetchImpl: async (_input, init = {}) => {
      serverReceived = true;
      return new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('cancelled'), { name: 'AbortError' }))));
    },
  });
  const request = new AbortController();
  const pending = api.sendCommand(1, { id_comando: 9001, codigo: 1, duracion_ms: 500 }, { signal: request.signal });
  setTimeout(() => request.abort(), 0);
  await assert.rejects(() => pending, /tardó demasiado|cancelada/);
  assert.equal(serverReceived, true);
});

test('D-04.16 STOP sin ACK queda incierto y no conserva habilitación remota', async () => {
  const stack = createRemoteStack();
  await startMovement(stack.controller);
  stack.controller.onInterpretation(interpretation(0, { stop: true }), 1300);
  await flush();
  await new Promise((resolve) => setTimeout(resolve, 35));
  await flush();
  assert.equal(stack.controller.lastStopCompleted.confirmation, 'ACK_AUSENTE_O_INCIERTO');
  assert.equal(stack.controller.armed, false);
  closeStack(stack);
});

test('D-04.17 STOP normal con ACK temprano y tardío conserva armado solo tras correlación', async () => {
  for (const stopAck of ['early', 'late']) {
    const stack = createRemoteStack({ stopAck });
    await startMovement(stack.controller);
    stack.controller.onInterpretation(interpretation(0, { stop: true }), 1300);
    await flush();
    await new Promise((resolve) => setTimeout(resolve, 35));
    await flush();
    assert.equal(stack.controller.lastStopCompleted.confirmation, 'ACK_VALIDO');
    assert.equal(stack.controller.lastStopCompleted.acknowledged, true);
    assert.equal(stack.controller.armed, true);
    closeStack(stack);
  }
});

test('D-03 registra instantes separados y límites de STOP en simulación local', async () => {
  const rows = [];
  const command = createCatalog(simulatedCatalog()).resolveByCode(1);

  async function measureRequest({ scenario, origin, timeoutMs, fetchImpl, invoke }) {
    const intentAt = performance.now();
    let requestAt = null;
    let resolvedAt = null;
    const fetchWithTimes = async (input, init = {}) => {
      requestAt = performance.now();
      try {
        const result = await fetchImpl(input, init);
        resolvedAt = performance.now();
        return result;
      } catch (error) {
        resolvedAt = performance.now();
        throw error;
      }
    };
    const api = new ApiClient({ baseUrl: 'https://simulated.invalid', timeoutMs, fetchImpl: fetchWithTimes });
    const adapter = new RemoteCommandAdapter({ api, vehicleId: 1 });
    let rejected = false;
    try {
      await invoke(adapter, api, intentAt);
    } catch {
      // La medición conserva el rechazo/timeout como resultado, no como éxito.
      rejected = true;
    }
    rows.push({
      scenario,
      origin,
      intentToRequestMs: requestAt === null ? null : Number((requestAt - intentAt).toFixed(3)),
      requestResolutionMs: resolvedAt === null ? null : Number((resolvedAt - intentAt).toFixed(3)),
      stopSentMs: null,
      restResponseMs: null,
      ackReceivedMs: null,
      ackCorrelatedMs: null,
      disabledAfterIntentMs: null,
      result: rejected ? 'REST_TIMEOUT_O_CANCELACION_O_RECHAZO' : 'RESPUESTA_HTTP_OBSERVADA',
    });
  }

  await measureRequest({
    scenario: 'A-inicial-bloqueada', origin: 'MANUAL', timeoutMs: 8,
    fetchImpl: async (_input, init = {}) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('timeout'), { name: 'AbortError' })));
    }),
    invoke: (adapter) => adapter.sendInitial({ command }),
  });
  await measureRequest({
    scenario: 'B-renovacion-bloqueada', origin: 'RENOVACION_MANUAL', timeoutMs: 8,
    fetchImpl: async (_input, init = {}) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('timeout'), { name: 'AbortError' })));
    }),
    invoke: (adapter) => adapter.sendRenewal({ command, token: 'server-issued' }),
  });
  await measureRequest({
    scenario: 'C-renovacion-409', origin: 'RENOVACION_MANUAL', timeoutMs: 20,
    fetchImpl: async () => response({ detail: 'cancelled' }, 409),
    invoke: (adapter) => adapter.sendRenewal({ command, token: 'server-issued' }),
  });
  await measureRequest({
    scenario: 'D-respuesta-cerca-timeout', origin: 'MANUAL', timeoutMs: 30,
    fetchImpl: async () => new Promise((resolve) => setTimeout(() => resolve(response({
      message: 'accepted', id_vehiculo: 1, id_comando: command.id_comando,
      codigo: 1, entregado: true, id_ejecucion: 'server-execution-1',
    })), 15)),
    invoke: (adapter) => adapter.sendInitial({ command }),
  });
  await measureRequest({
    scenario: 'E-fetch-cancelado-backend-incierto', origin: 'MANUAL', timeoutMs: 30,
    fetchImpl: async (_input, init = {}) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('cancelled'), { name: 'AbortError' })));
    }),
    invoke: async (_adapter, api) => {
      const request = new AbortController();
      const pending = api.sendCommand(1, { id_comando: command.id_comando, codigo: 1, duracion_ms: 500 }, { signal: request.signal });
      setTimeout(() => request.abort(), 0);
      await pending;
    },
  });

  for (const stopAck of ['none', 'early', 'late']) {
    const stack = createRemoteStack({ stopAck });
    await startMovement(stack.controller);
    stack.controller.onInterpretation(interpretation(0, { stop: true }), 1300);
    await flush();
    await new Promise((resolve) => setTimeout(resolve, 35));
    await flush();
    const stop = stack.controller.lastStopCompleted;
    rows.push({
      scenario: `F-G-STOP-${stopAck}`,
      origin: 'MANUAL/gestual',
      intentToRequestMs: stop.timings.intentToSendMs,
      requestResolutionMs: stop.timings.intentToRestMs,
      stopSentMs: stop.timings.intentToSendMs,
      renewalCancelMs: stop.timings.intentToRenewalCancelMs,
      restResponseMs: stop.timings.restResponseMs,
      ackReceivedMs: stop.timings.ackReceiveMs,
      ackCorrelatedMs: stop.timings.ackCorrelationMs,
      disabledAfterIntentMs: stop.timings.disabledAfterIntentMs,
      totalMs: stop.timings.totalMs,
      result: stop.confirmation,
    });
    assert.equal(Number.isFinite(stop.timings.totalMs), true);
    closeStack(stack);
  }

  console.log(`CV-06.3.15-D STOP_METRICS_SIMULATED ${JSON.stringify({
    configuredRestTimeoutMs: LIMITS.requestTimeoutMs,
    deviceAuthorizationWindowMs: PROJECT_CONFIG.deviceAuthorizationWindowMs,
    rows,
  })}`);
  assert.equal(rows.length, 8);
  assert.equal(rows.some((row) => row.result === 'ACK_VALIDO'), true);
  assert.equal(rows.some((row) => row.result === 'ACK_AUSENTE_O_INCIERTO'), true);
});
