import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiClient, ApiError, buildCommandPayload, validateHealth, validateRdsHealth,
  validateCommandList, validateAuthorizedVehicleList, validateCommandResponse, RemoteCommandAdapter,
} from '../assets/js/api-client.js';

function response(body, { status = 200, contentType = 'application/json' } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => contentType },
    json: async () => body,
  };
}

function client(handler, options = {}) {
  const calls = [];
  const api = new ApiClient({
    baseUrl: 'https://example.test',
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return handler(url, init);
    },
    getAccessToken: () => options.token ?? null,
    onUnauthorized: () => options.onUnauthorized?.(),
    onForbidden: () => options.onForbidden?.(),
    timeoutMs: options.timeoutMs ?? 1000,
  });
  return { api, calls };
}

const STOP = { id_comando: 24, codigo: 0, nombre: 'DETENER' };
const AVANZAR = { id_comando: 25, codigo: 1, nombre: 'AVANZAR' };

test('validadores de contrato real', () => {
  assert.equal(validateHealth({ status: 'ok', version: '2.1.0', message: 'IoT Car API lista' }), true);
  assert.equal(validateHealth({ status: 'ok' }), false);
  assert.equal(validateRdsHealth({ status: 'ok', rds: 'connected', database: 'mysql' }), true);
  assert.equal(validateRdsHealth({ status: 'ok', rds: 'disconnected' }), false);
  assert.equal(validateCommandList([{ id_comando: 24, codigo: 0, nombre: 'DETENER' }]), true);
  assert.equal(validateCommandList([{ id_comando: 24 }]), false);
  assert.equal(validateCommandResponse({ message: 'ok', id_comando: 25, entregado: false }, 25), true);
  assert.equal(validateCommandResponse({ message: 'ok', id_comando: 24 }, 25), false);
});

test('valida únicamente la lista autorizada de /me/vehiculos', () => {
  assert.equal(validateAuthorizedVehicleList([]), true);
  assert.equal(validateAuthorizedVehicleList([{
    id_vehiculo: 1, vehiculo_nombre: 'Excavadora IoT', estado: 'ACTIVA',
  }]), true);
  assert.equal(validateAuthorizedVehicleList([{ id_vehiculo: 1, nombre: 'global' }]), false);
});

test('payload exacto: sin id_ejecucion inventado', () => {
  assert.deepEqual(buildCommandPayload(AVANZAR, { connected: false }), {
    id_comando: 25, conectado: false, origen: 'MANUAL',
  });
  assert.deepEqual(buildCommandPayload(AVANZAR, { origin: 'RENOVACION_MANUAL', idEjecucion: 'token-opaco' }), {
    id_comando: 25, conectado: true, origen: 'RENOVACION_MANUAL', id_ejecucion: 'token-opaco',
  });
  assert.deepEqual(buildCommandPayload(AVANZAR, { idEjecucion: 123 }), {
    id_comando: 25, conectado: true, origen: 'MANUAL',
  });
});

test('sendCommand usa POST, Bearer y valida la respuesta', async () => {
  const { api, calls } = client(() => response({
    message: 'Comando registrado correctamente',
    id_vehiculo: 1, id_comando: 25, conectado: true, origen: 'MANUAL',
    entregado: false, id_ejecucion: null,
  }, { status: 201 }));
  const result = await api.sendCommand(1, AVANZAR);
  assert.equal(calls[0].url, 'https://example.test/vehiculos/1/comando');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.equal(JSON.parse(calls[0].init.body).id_comando, 25);
  assert.equal(result.entregado, false);
});

test('errores HTTP mapeados y detalles redactados', async () => {
  for (const status of [401, 403, 404, 409, 422, 429, 500]) {
    const { api } = client(() => response({ detail: 'Bearer DATOFALSOPRUEBA token=secreto' }, { status }));
    await assert.rejects(() => api.health(), (error) => error instanceof ApiError && error.status === status);
  }
  const { api } = client(() => response({ detail: 'Bearer DATOFALSOPRUEBA' }, { status: 403 }));
  await assert.rejects(async () => {
    try { await api.health(); } catch (error) {
      assert.ok(!JSON.stringify(error.details).includes('DATOFALSOPRUEBA'));
      throw error;
    }
  }, ApiError);
});

test('401 invoca onUnauthorized sin reenviar el movimiento', async () => {
  let calls = 0;
  const { api } = client(() => { calls += 1; return response({ detail: 'expirada' }, { status: 401 }); }, {
    onUnauthorized: () => { calls += 10; },
  });
  await assert.rejects(() => api.sendCommand(1, STOP), ApiError);
  assert.equal(calls, 11);
});

test('403 invoca onForbidden sin reintentar la solicitud', async () => {
  let forbidden = 0;
  let requests = 0;
  const { api } = client(() => {
    requests += 1;
    return response({ detail: 'sin acceso' }, { status: 403 });
  }, { onForbidden: () => { forbidden += 1; } });
  await assert.rejects(() => api.getCommands(1), (error) => error instanceof ApiError && error.status === 403);
  assert.equal(forbidden, 1);
  assert.equal(requests, 1);
});

test('timeout aborta la solicitud', async () => {
  const { api } = client((_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener('abort', () => {
      const error = new Error('abortada');
      error.name = 'AbortError';
      reject(error);
    });
  }), { timeoutMs: 5 });
  await assert.rejects(() => api.health(), (error) => error instanceof ApiError && /cancelada|tardÃ³/.test(error.message));
});

test('Adaptador remoto renueva con el token del servidor y nunca lo inventa', async () => {
  const bodies = [];
  const api = {
    sendCommand: async (vehicleId, command, options) => {
      bodies.push(options);
      return {
        message: 'ok', id_vehiculo: vehicleId, id_comando: command.id_comando,
        conectado: true, origen: options.origin, entregado: false,
        id_ejecucion: options.origin === 'MANUAL' ? 'SERVER-TOKEN' : null,
      };
    },
  };
  const adapter = new RemoteCommandAdapter({ api, vehicleId: 1, connected: () => false });
  const initial = await adapter.sendInitial({ command: AVANZAR });
  assert.equal(initial.idEjecucion, 'SERVER-TOKEN');
  assert.equal(bodies[0].origin, 'MANUAL');
  assert.equal(bodies[0].connected, false);
  await adapter.sendRenewal({ command: AVANZAR, token: initial.idEjecucion });
  assert.equal(bodies[1].origin, 'RENOVACION_MANUAL');
  assert.equal(bodies[1].idEjecucion, 'SERVER-TOKEN');
  const withoutToken = await adapter.sendRenewal({ command: AVANZAR, token: null });
  assert.equal(withoutToken.ok, false);
  assert.equal(bodies.length, 2);
});

test('DETENER espera una renovación en vuelo y se envía aunque esta termine en 409', async () => {
  const calls = [];
  let releaseRenewal;
  const renewal = new Promise((resolve, reject) => { releaseRenewal = { resolve, reject }; });
  const api = {
    sendCommand: async (_vehicleId, command, options) => {
      calls.push({ code: command.codigo, origin: options.origin });
      if (options.origin === 'RENOVACION_MANUAL') {
        await renewal;
        throw Object.assign(new Error('ejecución cancelada'), { status: 409 });
      }
      return {
        message: 'ok', id_comando: command.id_comando, entregado: true,
        id_ejecucion: null,
      };
    },
  };
  const adapter = new RemoteCommandAdapter({ api, vehicleId: 1 });
  const renewalPromise = adapter.sendRenewal({ command: AVANZAR, token: 'servidor' });
  const stopPromise = adapter.sendStop({ command: STOP });
  assert.deepEqual(calls, [{ code: 1, origin: 'RENOVACION_MANUAL' }]);
  releaseRenewal.resolve();
  await assert.rejects(() => renewalPromise, (error) => error?.status === 409);
  const stop = await stopPromise;
  assert.equal(stop.ok, true);
  assert.deepEqual(calls, [
    { code: 1, origin: 'RENOVACION_MANUAL' },
    { code: 0, origin: 'MANUAL' },
  ]);
});

test('DETENER conserva el vehículo original aunque el adaptador cambie de vehículo mientras espera', async () => {
  const calls = [];
  let releaseRenewal;
  const renewal = new Promise((resolve) => { releaseRenewal = resolve; });
  const api = {
    sendCommand: async (vehicleId, command, options) => {
      calls.push({ vehicleId, code: command.codigo, origin: options.origin });
      if (options.origin === 'RENOVACION_MANUAL') {
        await renewal;
        return { message: 'ok', id_comando: command.id_comando, entregado: true, id_ejecucion: null };
      }
      return { message: 'ok', id_comando: command.id_comando, entregado: true, id_ejecucion: null };
    },
  };
  const adapter = new RemoteCommandAdapter({ api, vehicleId: 1 });
  const renewalPromise = adapter.sendRenewal({ command: AVANZAR, token: 'servidor', vehicleId: 1 });
  const stopPromise = adapter.sendStop({ command: STOP, vehicleId: 1 });
  adapter.setVehicle(2);
  releaseRenewal();
  await renewalPromise;
  await stopPromise;
  assert.deepEqual(calls, [
    { vehicleId: 1, code: 1, origin: 'RENOVACION_MANUAL' },
    { vehicleId: 1, code: 0, origin: 'MANUAL' },
  ]);
});

