import test from 'node:test';
import assert from 'node:assert/strict';
import { WsClient, buildWsUrl, KNOWN_EVENTS, normalizeAckPayload } from '../assets/js/ws-client.js';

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
  socket.emit('message', { data: JSON.stringify({ event: 'handshake_ack', id_vehiculo: 1, sesion: 1 }) });
  const pending = ws.waitForAck({ commandId: 100, vehicleId: 1, timeoutMs: 25 });
  socket.emit('message', { data: JSON.stringify({ event: 'estado_ack', id_vehiculo: 2, id_comando: 100 }) });
  socket.emit('message', { data: JSON.stringify({
    event: 'estado_ack', id_vehiculo: 1, id_comando: 100, codigo: 0,
    valido: true, estado: 'ACEPTADO', sesion: 1, secuencia: 1,
  }) });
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
  socket.emit('message', { data: JSON.stringify({ event: 'handshake_ack', id_vehiculo: 1, sesion: 1 }) });
  socket.emit('message', { data: JSON.stringify({
    event: 'estado_ack', id_vehiculo: 1, id_comando: 24, codigo: 0,
    valido: true, estado: 'ACEPTADO', sesion: 1, secuencia: 1,
  }) });
  const afterAt = ws.lastValidEventAt + 1;
  const afterSequence = ws.getEventCursor();
  const pending = ws.waitForAck({ commandId: 24, vehicleId: 1, afterAt, afterSequence, timeoutMs: 25 });
  assert.equal(ws.ackWaiters.size, 1);
  await new Promise((resolve) => setTimeout(resolve, 2));
  socket.emit('message', { data: JSON.stringify({
    event: 'estado_ack', id_vehiculo: 1, id_comando: 24, codigo: 0,
    valido: true, estado: 'ACEPTADO', sesion: 1, secuencia: 2,
  }) });
  assert.equal(await pending, true);
  ws.disconnect({ silent: true });
});

test('normaliza el ACK real anidado y resuelve por vehículo, código, sesión y secuencia', async () => {
  const { ws } = makeClient();
  ws.connect('token');
  const socket = FakeSocket.instances.at(-1);
  socket.open();
  socket.emit('message', { data: JSON.stringify({
    event: 'handshake_ack', id_vehiculo: '1', sesion: '2', protocolo: 2,
  }) });
  const pending = ws.waitForAck({
    commandId: 24, commandCode: 0, vehicleId: 1, timeoutMs: 25,
    afterSequence: ws.getEventCursor(),
  });
  socket.emit('message', { data: JSON.stringify({
    event: 'estado_ack', id_vehiculo: '1', valido: 'true', motivo: 'ok',
    registro: { sesion: '2', secuencia: '34', codigo: '0', estado: 'ACEPTADO' },
    origen: 'DISPOSITIVO',
  }) });
  assert.equal(await pending, true);
  assert.equal(ws.getAckDiagnostic().waitResolution, 'resolved');
  assert.equal(ws.getAckDiagnostic().sequence, 34);
  ws.disconnect({ silent: true });
});

test('correlaciona los tres ACK reales observados de DETENER', async () => {
  const cases = [
    { movementCode: 1, stopSequence: '34' },
    { movementCode: 3, stopSequence: '41' },
    { movementCode: 4, stopSequence: '46' },
  ];
  for (const item of cases) {
    const { ws } = makeClient();
    ws.connect('token');
    const socket = FakeSocket.instances.at(-1);
    socket.open();
    socket.emit('message', { data: JSON.stringify({
      event: 'handshake_ack', id_vehiculo: '1', sesion: '2', protocolo: 2,
    }) });
    socket.emit('message', { data: JSON.stringify({
      event: 'nuevo_movimiento', id_vehiculo: '1', codigo: item.movementCode,
    }) });
    const pending = ws.waitForAck({
      commandId: 24, commandCode: 0, vehicleId: 1, timeoutMs: 25,
      afterSequence: ws.getEventCursor(),
    });
    socket.emit('message', { data: JSON.stringify({
      event: 'estado_ack', id_vehiculo: '1', valido: 'true',
      registro: { sesion: '2', secuencia: item.stopSequence, codigo: '0', estado: 'ACEPTADO' },
      origen: 'DISPOSITIVO',
    }) });
    assert.equal(await pending, true, `código de movimiento ${item.movementCode}`);
    ws.disconnect({ silent: true });
  }
});

test('rechaza ACK real inválido, antiguo, duplicado, de otra sesión o de otro código', async () => {
  const { ws } = makeClient();
  ws.connect('token');
  const socket = FakeSocket.instances.at(-1);
  socket.open();
  socket.emit('message', { data: JSON.stringify({
    event: 'handshake_ack', id_vehiculo: '1', sesion: '2', protocolo: 2,
  }) });
  socket.emit('message', { data: JSON.stringify({
    event: 'estado_ack', id_vehiculo: '1', valido: 'true',
    registro: { sesion: '2', secuencia: '33', codigo: '0', estado: 'ACEPTADO' },
  }) });
  const pending = ws.waitForAck({
    commandId: 24, commandCode: 0, vehicleId: 1, timeoutMs: 25,
    afterSequence: ws.getEventCursor(),
  });
  socket.emit('message', { data: JSON.stringify({
    event: 'estado_ack', id_vehiculo: '1', valido: 'true',
    registro: { sesion: '2', secuencia: '33', codigo: '0', estado: 'ACEPTADO' },
  }) });
  socket.emit('message', { data: JSON.stringify({
    event: 'estado_ack', id_vehiculo: '1', valido: 'true',
    registro: { sesion: '3', secuencia: '35', codigo: '0', estado: 'ACEPTADO' },
  }) });
  socket.emit('message', { data: JSON.stringify({
    event: 'estado_ack', id_vehiculo: '1', valido: 'true',
    registro: { sesion: '2', secuencia: '36', codigo: '1', estado: 'ACEPTADO' },
  }) });
  socket.emit('message', { data: JSON.stringify({
    event: 'estado_ack', id_vehiculo: '1', valido: 'false',
    registro: { sesion: '2', secuencia: '37', codigo: '0', estado: 'ACEPTADO' },
  }) });
  assert.equal(await pending, false);
  assert.equal(normalizeAckPayload({
    event: 'estado_ack', id_vehiculo: '1', valido: 'true',
    registro: { sesion: '2', secuencia: '38', codigo: '0', estado: 'ACEPTADO' },
  }).accepted, true);
  ws.disconnect({ silent: true });
});

test('no acepta ACK anidado sin sesión/secuencia conocidas', () => {
  assert.equal(normalizeAckPayload({
    event: 'estado_ack', id_vehiculo: '1', valido: 'true',
    registro: { codigo: '0', estado: 'ACEPTADO' },
  }).reason, 'sesion_ausente_o_invalida');
  assert.equal(normalizeAckPayload({
    event: 'estado_ack', id_vehiculo: '1', valido: 'true',
    registro: { sesion: '2', codigo: '0', estado: 'ACEPTADO' },
  }).reason, 'secuencia_ausente_o_invalida');
  assert.equal(normalizeAckPayload({
    event: 'estado_ack', id_vehiculo: '1', valido: 'true', registro: 'invalid',
  }).reason, 'registro_invalido');
});

test('correlaciona ACK temprano con frontera capturada antes del envío efectivo', async () => {
  const { ws } = makeClient();
  ws.connect('token');
  const socket = FakeSocket.instances.at(-1);
  socket.open();
  socket.emit('message', { data: JSON.stringify({
    event: 'handshake_ack', id_vehiculo: 1, sesion: 2, protocolo: 2,
  }) });
  const frontier = ws.getAckFrontier();
  socket.emit('message', { data: JSON.stringify({
    event: 'estado_ack', id_vehiculo: 1, valido: true,
    registro: { sesion: 2, secuencia: 54, codigo: 0, estado: 'ACEPTADO' },
  }) });
  socket.emit('message', { data: JSON.stringify({
    event: 'device_ready', id_vehiculo: 1, sesion: 2,
  }) });
  assert.equal(await ws.waitForAck({ commandCode: 0, vehicleId: 1, frontier, timeoutMs: 25 }), true);
  const diagnostic = ws.getAckDiagnostic();
  assert.equal(diagnostic.sequence, 54);
  assert.equal(diagnostic.eventSequence, 2);
  assert.equal(diagnostic.waitResolution, 'resolved');
});

test('la frontera no acepta ACK de otra generación WSS ni códigos vacíos', async () => {
  const { ws } = makeClient();
  ws.connect('token');
  const first = FakeSocket.instances.at(-1);
  first.open();
  first.emit('message', { data: JSON.stringify({ event: 'handshake_ack', id_vehiculo: 1, sesion: 2 }) });
  const frontier = ws.getAckFrontier();
  ws.disconnect({ silent: true });
  ws.connect('token-nuevo');
  const second = FakeSocket.instances.at(-1);
  second.open();
  assert.equal(await ws.waitForAck({ commandCode: 0, vehicleId: 1, frontier, timeoutMs: 5 }), false);
  assert.equal(normalizeAckPayload({
    event: 'estado_ack', id_vehiculo: 1, valido: true,
    registro: { sesion: 2, secuencia: 55, codigo: null, estado: 'ACEPTADO' },
  }).reason, 'codigo_ausente_o_invalido');
});
