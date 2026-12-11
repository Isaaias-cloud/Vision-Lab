import test from 'node:test';
import assert from 'node:assert/strict';
import { createVisionModule } from '../assets/js/vision-module.js';

function services() {
  const context = {
    getSelectedVehicleId: () => 4,
    isAuthenticated: () => true,
    getConnectivity: () => ({ wss: 'online', device: 'offline' }),
  };
  return {
    sessionContext: context,
    eventBus: { subscribe: () => () => {} },
    catalogAdapter: { list: () => [
      { id: 1, code: 0, name: 'DETENER' },
      { id: 2, code: 12, name: 'MIRAR_ARRIBA' },
    ] },
    controlBroker: { publish: async (intent) => ({ published: true, delivered: false, response: {}, intent }) },
    modalityManager: { activate: async () => {}, deactivate: async () => {}, getState: () => ({ active: 'VISION' }) },
  };
}

test('Vision entrypoint is side-effect free and exposes explicit modes', () => {
  const module = createVisionModule({ mode: 'integrated', services: services() });
  assert.equal(module.mode, 'integrated');
  assert.equal(module.mounted, false);
  assert.equal(module.camera, null);
  assert.equal(module.tracker, null);
});

test('Vision integrated intentions are delegated to ControlBroker', async () => {
  const calls = [];
  const injected = services();
  injected.controlBroker.publish = async (intent) => { calls.push(intent); return { published: true, delivered: false, response: {} }; };
  const module = createVisionModule({ mode: 'integrated', services: injected });
  await module.publishIntent({ code: 12, reason: 'gesto' });
  assert.deepEqual(calls[0], { source: 'VISION', code: 12, reason: 'gesto', vehicleId: 4 });
});
