import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAckPayload, WsClient } from '../assets/js/ws-client.js';
import { CommandController } from '../assets/js/command-controller.js';
import { createCatalog, simulatedCatalog } from '../assets/js/command-catalog.js';
import { CONTROL_STATES, MODES } from '../assets/js/config.js';

class FakeSocket {
  constructor() { this.readyState = 0; this.handlers = new Map(); }
  addEventListener(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, []);
    this.handlers.get(type).push(fn);
  }
  emit(type, data = {}) { for (const fn of this.handlers.get(type) ?? []) fn(data); }
  open() { this.readyState = 1; this.emit('open', {}); }
  close() { this.readyState = 3; }
}

function validAck(overrides = {}) {
  return {
    event: 'estado_ack',
    id_vehiculo: 1,
    valido: true,
    registro: { sesion: 2, secuencia: 10, codigo: 0, estado: 'ACEPTADO' },
    ...overrides,
  };
}

test('H-01 reproduce que un ACK incompleto no debe confirmar STOP', async () => {
  const socket = new FakeSocket();
  const ws = new WsClient({ WebSocketImpl: class { constructor() { return socket; } }, vehicleId: 1 });
  ws.connect('simulated');
  socket.open();
  const pending = ws.waitForAck({ commandCode: 0, vehicleId: 1, timeoutMs: 5 });
  socket.emit('message', { data: JSON.stringify({ event: 'estado_ack', id_vehiculo: 1, id_comando: 24 }) });
  assert.equal(normalizeAckPayload({ event: 'estado_ack', id_vehiculo: 1, id_comando: 24 }).accepted, false);
  assert.equal(await pending, false);
});

test('H-05 reproduce que un ACK de movimiento conserva validez general sin validar STOP', () => {
  const ack = normalizeAckPayload(validAck({ registro: { sesion: 2, secuencia: 11, codigo: 1, estado: 'ACEPTADO' } }));
  assert.equal(ack.accepted, true);
  assert.equal(ack.stopEligible, false);
});

test('H-04 reproduce que entradas no enteras no son metadatos válidos', () => {
  for (const value of [true, [], {}, '  ', '1.5']) {
    const ack = normalizeAckPayload(validAck({ registro: { sesion: value, secuencia: 11, codigo: 0, estado: 'ACEPTADO' } }));
    assert.equal(ack.accepted, false, `valor inválido: ${String(value)}`);
  }
});

test('H-02 reproduce que REST aceptado sin ACK no confirma STOP remoto', async () => {
  const catalog = createCatalog(simulatedCatalog());
  const adapter = {
    sendStop: async () => ({ ok: true, httpStatus: 201, entregado: true }),
  };
  const controller = new CommandController({
    adapter,
    catalog,
    mode: MODES.REMOTE_COMMANDS,
    vehicleId: 1,
    log: { add() {} },
  });
  controller.setCatalog(catalog, true);
  controller.setRequirements({
    catalogValid: true, authorization: true, api: true, ws: true,
    deviceConnected: true, calibrated: true,
  });
  controller.arm();
  controller.manualStop();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(controller.state, CONTROL_STATES.DISARMED);
  assert.equal(controller.lastStopCompleted?.transportAccepted, true);
  assert.equal(controller.lastStopCompleted?.acknowledged, false);
  assert.equal(controller.lastStopCompleted?.completed, false);
});
