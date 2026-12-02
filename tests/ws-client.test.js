import test from 'node:test';
import assert from 'node:assert/strict';
import { WsClient, buildWsUrl, KNOWN_EVENTS } from '../assets/js/ws-client.js';

class FakeSocket {
  constructor(url, protocols) {
    this.url = url;
    this.protocols = protocols;
    this.readyState = 0;
    this.handlers = new Map();
    this.closed = null;
    FakeSocket.instances.push(this);
  }
  addEventListener(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, []);
    this.handlers.get(type).push(fn);
  }
  emit(type, data = {}) {
    for (const fn of this.handlers.get(type) ?? []) fn(data);
  }
  close(code, reason) { this.readyState = 3; this.closed = { code, reason }; }
  open() { this.readyState = 1; this.emit('open', {}); }
}
FakeSocket.instances = [];

function makeClient(options = {}) {
  const stateLog = [];
  const events = [];
  const logs = [];
  const ws = new WsClient({
    WebSocketImpl: FakeSocket,
    vehicleId: 1,
    onEvent: (event) => events.push(event),
    onState: (state) => stateLog.push(state),
    log: { add: (level, message) => logs.push({ level, message }) },
    ...options,
  });
  return { ws, stateLog, events, logs };
}

test('URL construida con token en query y事件 conocidos', () => {
  const url = buildWsUrl({ vehicleId: 1, token: 'JWT-DE-PRUEBA' });
  assert.equal(url, 'wss://api-iot-26.duckdns.org/ws/vehiculo/1?token=JWT-DE-PRUEBA');
  assert.ok(KNOWN_EVENTS.includes('nuevo_movimiento'));
  assert.ok(KNOWN_EVENTS.includes('device_connected'));
});

test('abre, recibe evento válido y no registra la URL autenticada', () => {
  const { ws, events, logs } = makeClient();
  ws.connect('JWT-SECRETO');
  const socket = FakeSocket.instances.at(-1);
  socket.open();
  assert.equal(ws.isOpen(), true);
  socket.emit('message', { data: JSON.stringify({ event: 'nuevo_movimiento', id_vehiculo: 1, codigo: 1 }) });
  assert.equal(events.length, 1);
  assert.equal(events[0].event, 'nuevo_movimiento');
  assert.ok(logs.every((entry) => !entry.message.includes('JWT-SECRETO')));
});

test('filtra vehículo, JSON inválido y eventos desconocidos', () => {
  const { ws, events } = makeClient();
  ws.connect('token');
  const socket = FakeSocket.instances.at(-1);
  socket.emit('message', { data: 'no-json' });
  socket.emit('message', { data: JSON.stringify({ event: 'nuevo_movimiento', id_vehiculo: 2 }) });
  socket.emit('message', { data: JSON.stringify({ event: 'evento_inventado', id_vehiculo: 1 }) });
  socket.emit('message', { data: JSON.stringify({ event: 'nuevo_movimiento', id_vehiculo: 1 }) });
  assert.equal(events.length, 1);
});

test('cierre 4401 no reconecta y notifica fallo de autenticación', () => {
  const { ws, events } = makeClient();
  ws.connect('token');
  const socket = FakeSocket.instances.at(-1);
  socket.emit('close', { code: 4401 });
  assert.equal(ws.reconnectTimer, null);
  assert.equal(events[0].kind, 'auth_failure');
});

test('cierre 4403 no reconecta y notifica falta de autorización', () => {
  const { ws, events } = makeClient();
  ws.connect('token');
  const socket = FakeSocket.instances.at(-1);
  socket.emit('close', { code: 4403 });
  assert.equal(ws.reconnectTimer, null);
  assert.equal(events[0].kind, 'auth_failure');
  assert.equal(events[0].code, 4403);
});

test('cierre 4409 no reconecta ni reproduce comandos', () => {
  const { ws, events } = makeClient();
  ws.connect('token');
  const socket = FakeSocket.instances.at(-1);
  socket.emit('close', { code: 4409 });
  assert.equal(ws.reconnectTimer, null);
  assert.equal(events.length, 0);
});

test('reconexión con backoff y sin reproducción de comandos', () => {
  const timers = [];
  const ws = new WsClient({
    WebSocketImpl: FakeSocket,
    vehicleId: 1,
    schedule: undefined,
    setTimer: undefined,
    log: { add() {} },
  });
  // El cliente usa setTimeout global: se intercepta temporalmente.
  const original = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  try {
    ws.connect('token');
    const first = FakeSocket.instances.at(-1);
    first.emit('close', { code: 1006 });
    assert.equal(timers.length, 1);
    assert.equal(timers[0].ms, 1000);
    timers[0].fn();
    const second = FakeSocket.instances.at(-1);
    assert.notEqual(second, first);
    assert.equal(second.protocols, undefined); // modo query
    second.emit('close', { code: 1006 });
    assert.equal(timers[1].ms, 2000);
  } finally {
    globalThis.setTimeout = original;
    ws.disconnect({ silent: true });
  }
});

test('eventos de un socket obsoleto se ignoran', () => {
  const { ws, events } = makeClient();
  ws.connect('token-a');
  const first = FakeSocket.instances.at(-1);
  ws.connect('token-b');
  const second = FakeSocket.instances.at(-1);
  first.emit('message', { data: JSON.stringify({ event: 'device_connected', id_vehiculo: 1 }) });
  second.emit('message', { data: JSON.stringify({ event: 'device_ready', id_vehiculo: 1 }) });
  assert.equal(events.length, 1);
  assert.equal(events[0].event, 'device_ready');
});

test('waitForAck resuelve únicamente con ACK del comando y vehículo esperados', async () => {
  const { ws } = makeClient();
  ws.connect('token');
  const socket = FakeSocket.instances.at(-1);
  socket.open();
  const pending = ws.waitForAck({ commandId: 100, vehicleId: 1, timeoutMs: 25 });
  socket.emit('message', { data: JSON.stringify({ event: 'estado_ack', id_vehiculo: 2, id_comando: 100 }) });
  socket.emit('message', { data: JSON.stringify({ event: 'estado_ack', id_vehiculo: 1, id_comando: 100 }) });
  assert.equal(await pending, true);
  ws.disconnect({ silent: true });
});

test('waitForAck devuelve falso al vencer o cerrar el canal', async () => {
  const { ws } = makeClient();
  ws.connect('token');
  const socket = FakeSocket.instances.at(-1);
  socket.open();
  const pending = ws.waitForAck({ commandId: 100, vehicleId: 1, timeoutMs: 5 });
  assert.equal(await pending, false);
  const afterClose = ws.waitForAck({ commandId: 101, vehicleId: 1, timeoutMs: 25 });
  ws.disconnect({ silent: true });
  assert.equal(await afterClose, false);
});

test('waitForAck ignora un ACK anterior a la frontera de la nueva parada', async () => {
  const { ws } = makeClient();
  ws.connect('token');
  const socket = FakeSocket.instances.at(-1);
  socket.open();
  socket.emit('message', { data: JSON.stringify({ event: 'estado_ack', id_vehiculo: 1, id_comando: 24 }) });
  const afterAt = ws.lastValidEventAt + 1;
  const afterSequence = ws.getEventCursor();
  const pending = ws.waitForAck({ commandId: 24, vehicleId: 1, afterAt, afterSequence, timeoutMs: 25 });
  assert.equal(ws.ackWaiters.size, 1);
  await new Promise((resolve) => setTimeout(resolve, 2));
  socket.emit('message', { data: JSON.stringify({ event: 'estado_ack', id_vehiculo: 1, id_comando: 24 }) });
  assert.equal(await pending, true);
  ws.disconnect({ silent: true });
});
