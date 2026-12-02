import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiClient,
  RemoteDemoAdapter,
  validateRemoteDemoResponse,
} from '../assets/js/api-client.js';
import { CommandController } from '../assets/js/command-controller.js';
import { CONTROL_STATES, MODES } from '../assets/js/config.js';
import { createCatalog, simulatedCatalog } from '../assets/js/command-catalog.js';

function response(body, { status = 202 } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
  };
}

const command = { id_comando: 25, codigo: 1, nombre: 'AVANZAR' };
const demoPayload = {
  message: 'Comando publicado para demostración remota; no se envió al hardware.',
  modo: 'DEMO_REMOTA', id_vehiculo: 1, id_comando: 25, codigo: 1,
  comando: 'AVANZAR', estado_entrega: 'PUBLICADO_DEMO_REMOTA',
  entregado: false, ejecutado_fisico: false, ack: 'NO_APLICA', clientes_publicados: 1,
};

test('valida el contrato DEMO_REMOTA y usa su endpoint separado', async () => {
  assert.equal(validateRemoteDemoResponse(demoPayload, 25), true);
  assert.equal(validateRemoteDemoResponse({ ...demoPayload, entregado: true }, 25), false);
  const calls = [];
  const api = new ApiClient({
    baseUrl: 'https://example.test',
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return response(demoPayload);
    },
    getAccessToken: () => 'JWT-SOLO-FIXTURE',
  });
  const result = await api.sendRemoteDemoCommand(1, command);
  assert.equal(result.modo, 'DEMO_REMOTA');
  assert.equal(calls[0].url, 'https://example.test/vehiculos/1/demo-remota/comando');
  assert.deepEqual(JSON.parse(calls[0].init.body), { id_comando: 25 });
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer JWT-SOLO-FIXTURE');
});

test('RemoteDemoAdapter no crea tokens ni renovaciones físicas', async () => {
  const calls = [];
  const api = {
    sendRemoteDemoCommand: async (vehicleId, value) => {
      calls.push({ vehicleId, code: value.codigo });
      return demoPayload;
    },
  };
  const adapter = new RemoteDemoAdapter({ api, vehicleId: 1 });
  const initial = await adapter.sendInitial({ command });
  const renewal = await adapter.sendRenewal({ command, token: 'NO-USAR' });
  assert.equal(initial.idEjecucion, null);
  assert.equal(initial.remoteDemo, true);
  assert.equal(renewal.ok, false);
  assert.deepEqual(calls, [{ vehicleId: 1, code: 1 }]);
});

test('el controlador DEMO_REMOTA requiere preparación pero nunca espera ACK físico', async () => {
  const calls = { initial: 0, stop: 0, ack: 0 };
  const adapter = {
    sendInitial: async ({ command: requested }) => { calls.initial += 1; return { ok: true, id_comando: requested.id_comando, entregado: false, idEjecucion: null }; },
    sendStop: async ({ command: requested }) => { calls.stop += 1; return { ok: true, id_comando: requested.id_comando, entregado: false, remoteDemo: true }; },
    sendRenewal: async () => { throw new Error('no debe renovarse'); },
  };
  const controller = new CommandController({
    adapter, catalog: createCatalog(simulatedCatalog(1)), vehicleId: 1, mode: MODES.REMOTE_DEMO,
    log: { add() {} }, awaitAck: async () => { calls.ack += 1; return false; },
  });
  controller.setCatalog(createCatalog(simulatedCatalog(1)), true);
  controller.setRequirements({
    catalogValid: true, calibrated: true, authorization: true, api: true,
    ws: true, rdsConnected: true, remoteDemoAvailable: true,
  });
  assert.equal(controller.canArm(), true);
  assert.equal(controller.arm(), true);
  controller.onInterpretation({ code: 1, stop: false, ambiguous: false, conflict: false, hands: { left: { valid: true }, right: { valid: true } } }, 1000);
  controller.onInterpretation({ code: 1, stop: false, ambiguous: false, conflict: false, hands: { left: { valid: true }, right: { valid: true } } }, 1250);
  for (let index = 0; index < 6; index += 1) await Promise.resolve();
  assert.equal(calls.initial, 1);
  assert.equal(calls.ack, 0);
  assert.equal(controller.state, CONTROL_STATES.EXECUTING);
  controller.manualStop();
  for (let index = 0; index < 6; index += 1) await Promise.resolve();
  assert.equal(calls.stop, 1);
});
