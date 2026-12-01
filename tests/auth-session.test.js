import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthSession } from '../assets/js/auth-session.js';

function scheduler() {
  const timers = [];
  return {
    timers,
    schedule(fn, ms) {
      const timer = { fn, ms, cancelled: false };
      timers.push(timer);
      return timer;
    },
    cancel(timer) {
      if (timer) timer.cancelled = true;
    },
  };
}

function tokens(access = 'access-a', refresh = 'refresh-a', expiresIn = 900) {
  return { access_token: access, refresh_token: refresh, token_type: 'bearer', expires_in: expiresIn };
}

test('login obtiene perfil y programa renovación automática', async () => {
  const clock = scheduler();
  const calls = [];
  const api = {
    async login() { calls.push('login'); return tokens(); },
    async me() { calls.push('me'); return { id: 5, roles: ['USUARIO'] }; },
    async refresh() { calls.push('refresh'); return tokens('access-b', 'refresh-b'); },
  };
  const session = new AuthSession({ api, schedule: clock.schedule, cancelSchedule: clock.cancel, refreshLeadMs: 30000 });
  const profile = await session.login('cliente@example.test', 'password-de-prueba');
  assert.deepEqual(profile.roles, ['USUARIO']);
  assert.deepEqual(calls, ['login', 'me']);
  assert.equal(clock.timers.length, 1);
  assert.equal(clock.timers[0].ms, 870000);
  session.clear();
  assert.equal(clock.timers[0].cancelled, true);
});
test('renovación automática es secuencial y evita solicitudes concurrentes', async () => {
  const clock = scheduler();
  let refreshCalls = 0;
  let resolveRefresh;
  const api = {
    async refresh() {
      refreshCalls += 1;
      return new Promise((resolve) => { resolveRefresh = resolve; });
    },
  };
  const session = new AuthSession({ api, schedule: clock.schedule, cancelSchedule: clock.cancel });
  session.setTokens(tokens());
  const first = session.refresh();
  const second = session.refresh();
  assert.equal(refreshCalls, 1);
  resolveRefresh(tokens('access-b', 'refresh-b'));
  await Promise.all([first, second]);
  assert.equal(session.getAccessToken(), 'access-b');
});

test('respuesta tardía de renovación no revive una sesión limpiada', async () => {
  let resolveRefresh;
  const api = {
    async refresh() {
      return new Promise((resolve) => { resolveRefresh = resolve; });
    },
  };
  const session = new AuthSession({ api });
  session.setTokens(tokens());
  const pending = session.refresh();
  session.clear();
  resolveRefresh(tokens('late-access', 'late-refresh'));
  await pending;
  assert.equal(session.isAuthenticated(), false);
  assert.equal(session.getAccessToken(), null);
});

test('fallo de renovación automática limpia tokens y notifica expiración', async () => {
  const clock = scheduler();
  let expired = 0;
  const session = new AuthSession({
    api: { async refresh() { throw new Error('revocada'); } },
    schedule: clock.schedule,
    cancelSchedule: clock.cancel,
    onExpired: () => { expired += 1; },
  });
  session.setTokens(tokens('access-a', 'refresh-a', 1));
  await clock.timers[0].fn();
  assert.equal(session.isAuthenticated(), false);
  assert.equal(expired, 1);
});

