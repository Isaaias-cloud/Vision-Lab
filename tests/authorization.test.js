import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTHORIZATION_STATES,
  authorizationFromHttpStatus,
  authorizationFromWsClose,
  canUseRemoteDemo,
  canUseRemoteCommands,
} from '../assets/js/authorization.js';

test('la autorización depende del resultado del backend, no del rol declarado', () => {
  const scenarios = [
    ['ADMIN', 'vehículo en inventario', 200, AUTHORIZATION_STATES.AUTHORIZED],
    ['ADMIN', 'vendido sin soporte', 403, AUTHORIZATION_STATES.DENIED],
    ['ADMIN', 'soporte vigente', 200, AUTHORIZATION_STATES.AUTHORIZED],
    ['USUARIO', 'asignación vigente', 200, AUTHORIZATION_STATES.AUTHORIZED],
    ['USUARIO', 'sin asignación', 403, AUTHORIZATION_STATES.DENIED],
    ['USUARIO', 'asignación finalizada', 403, AUTHORIZATION_STATES.DENIED],
  ];
  for (const [role, policy, status, expected] of scenarios) {
    const state = status === 200
      ? AUTHORIZATION_STATES.AUTHORIZED
      : authorizationFromHttpStatus(status);
    assert.equal(state, expected, `${role}: ${policy}`);
    assert.equal(
      canUseRemoteCommands({
        authorization: state,
        authenticated: true,
        apiOk: true,
        rdsConnected: true,
        wssOpen: true,
        deviceConnected: true,
        calibrated: true,
        catalogReal: true,
        confirmations: true,
      }),
      expected === AUTHORIZATION_STATES.AUTHORIZED,
      `${role}: ${policy} no debe conceder por rol`,
    );
  }
});
test('estados HTTP y WSS se diferencian sin exponer credenciales', () => {
  assert.equal(authorizationFromHttpStatus(401), AUTHORIZATION_STATES.EXPIRED);
  assert.equal(authorizationFromHttpStatus(403), AUTHORIZATION_STATES.DENIED);
  assert.equal(authorizationFromHttpStatus(409), AUTHORIZATION_STATES.CONFLICT);
  assert.equal(authorizationFromWsClose(4401), AUTHORIZATION_STATES.EXPIRED);
  assert.equal(authorizationFromWsClose(4403), AUTHORIZATION_STATES.DENIED);
  assert.equal(authorizationFromWsClose(4409), AUTHORIZATION_STATES.CONFLICT);
});

test('el transporte real no requiere calibración ni confirmaciones redundantes de UI', () => {
  const base = {
    authorization: AUTHORIZATION_STATES.AUTHORIZED,
    authenticated: true,
    apiOk: true,
    rdsConnected: true,
    wssOpen: true,
    deviceConnected: true,
    catalogReal: true,
  };
  assert.equal(canUseRemoteCommands({ ...base, calibrated: false, confirmations: false }), true);
  for (const key of Object.keys(base)) {
    if (key === 'authorization') continue;
    const next = { ...base, [key]: false };
    assert.equal(canUseRemoteCommands(next), false, `fallo no bloqueó por ${key}`);
  }
  assert.equal(canUseRemoteCommands({ ...base, authorization: AUTHORIZATION_STATES.AUTHENTICATED }), false);
});

test('el control real exige hardware conectado y no lo confunde con diagnóstico', () => {
  const base = {
    authorization: AUTHORIZATION_STATES.AUTHORIZED,
    authenticated: true,
    apiOk: true,
    rdsConnected: true,
    wssOpen: true,
    deviceConnected: true,
    catalogReal: true,
  };
  assert.equal(canUseRemoteCommands(base), true);
  assert.equal(canUseRemoteCommands({ ...base, deviceConnected: false }), false);
  assert.equal(canUseRemoteCommands({ ...base, authorization: AUTHORIZATION_STATES.AUTHENTICATED }), false);
});

test('la demostración remota exige preparación y rechaza hardware conectado', () => {
  const base = {
    authorization: AUTHORIZATION_STATES.AUTHORIZED,
    authenticated: true,
    apiOk: true,
    rdsConnected: true,
    wssOpen: true,
    calibrated: true,
    catalogReal: true,
  };
  assert.equal(canUseRemoteDemo({ ...base, deviceConnected: false }), true);
  assert.equal(canUseRemoteDemo({ ...base, deviceConnected: true }), false);
  assert.equal(canUseRemoteDemo({ ...base, blocked: true }), false);
  assert.equal(canUseRemoteDemo({ ...base, calibrated: false }), false);
});

