/* Respuestas simuladas de navegador para la regresión CV-06.3.6. */
const testState = {
  errors: [],
  unhandled: [],
  cspViolations: [],
  fetches: [],
  websocketConnections: 0,
  remoteCommands: [],
  ackSequence: 0,
  lastWebSocket: null,
};
window.__cv0636 = testState;
window.__cv06310 = testState;
window.addEventListener('error', (event) => {
  const detail = String(event.error?.stack ?? event.message);
  testState.errors.push(detail);
  console.error(`CV-06.3.6 runtime error: ${detail}`);
});
window.addEventListener('unhandledrejection', (event) => {
  const detail = String(event.reason?.stack ?? event.reason);
  testState.unhandled.push(detail);
  console.error(`CV-06.3.6 unhandled rejection: ${detail}`);
});
window.addEventListener('securitypolicyviolation', (event) => {
  if (event.target?.id === 'codex-browser-sidebar-comments-root') return;
  const detail = {
    directive: event.effectiveDirective,
    blockedURI: event.blockedURI,
    sourceFile: event.sourceFile,
    line: event.lineNumber,
    column: event.columnNumber,
    sample: event.sample,
    target: event.target?.outerHTML?.slice(0, 180) ?? null,
  };
  testState.cspViolations.push(detail);
  console.error(`CV-06.3.6 CSP violation: ${JSON.stringify(detail)}`);
});

const realFetch = window.fetch.bind(window);
const jsonResponse = (payload, status = 200) => new Response(JSON.stringify(payload), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

window.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url, window.location.href);
  if (!url.hostname.includes('api-iot-26.duckdns.org')) return realFetch(input, init);
  testState.fetches.push({ path: url.pathname, method: init.method ?? 'GET' });
  if (url.pathname === '/auth/login') {
    const body = JSON.parse(init.body ?? '{}');
    if (body.email !== 'simulated@example.invalid') return jsonResponse({ detail: 'invalid' }, 401);
    return jsonResponse({ access_token: 'simulated-access-token', refresh_token: 'simulated-refresh-token', token_type: 'bearer', expires_in: 3600 });
  }
  if (url.pathname === '/auth/me') return jsonResponse({ id_usuario: 42, email: 'simulated@example.invalid', nombre: 'Usuario simulado', roles: ['USUARIO'] });
  if (url.pathname === '/auth/logout') return jsonResponse({ ok: true });
  if (url.pathname === '/health') return jsonResponse({ status: 'ok', version: '2.1.0' });
  if (url.pathname === '/health/db') return jsonResponse({ status: 'ok', rds: 'connected', database: 'mysql' });
  if (url.pathname === '/me/vehiculos') return jsonResponse([{ id_vehiculo: 1, vehiculo_nombre: 'Excavadora simulada', modelo_nombre: 'Modelo local', estado: 'disponible' }]);
  if (url.pathname === '/comandos/vehiculo/1') return jsonResponse([
    { id_comando: 100, id_vehiculo: 1, codigo: 0, nombre: 'DETENER', activo: true },
    { id_comando: 101, id_vehiculo: 1, codigo: 1, nombre: 'AVANZAR', activo: true },
  ]);
  if (url.pathname === '/vehiculos/1/comando' && (init.method ?? 'GET') === 'POST') {
    const body = JSON.parse(init.body ?? '{}');
    testState.remoteCommands.push(body);
    setTimeout(() => testState.lastWebSocket?.emit('message', {
      data: JSON.stringify({
        event: 'estado_ack', id_vehiculo: 1, id_comando: body.id_comando,
        valido: true,
        registro: {
          sesion: 1,
          secuencia: ++testState.ackSequence,
          codigo: body.id_comando === 100 ? 0 : 1,
          estado: 'ACEPTADO',
        },
        estado_entrega: 'ACK_RECIBIDO', entregado: true,
      }),
    }), 0);
    return jsonResponse({
      id_comando: body.id_comando, codigo: body.id_comando === 100 ? 0 : 1,
      message: 'accepted', entregado: true, id_ejecucion: `simulated-execution-${testState.remoteCommands.length}`,
    }, 201);
  }
  return jsonResponse({ detail: 'not found' }, 404);
};

class SimulatedWebSocket {
  static OPEN = 1;
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.listeners = new Map();
    testState.websocketConnections += 1;
    testState.lastWebSocket = this;
    setTimeout(() => {
      this.readyState = SimulatedWebSocket.OPEN;
      this.emit('open', {});
      const vehicleId = Number(new URL(this.url).pathname.split('/').pop());
      this.emit('message', { data: JSON.stringify({ event: 'estado_actual', id_vehiculo: vehicleId, device_conectado: true }) });
      this.emit('message', { data: JSON.stringify({ event: 'handshake_ack', id_vehiculo: vehicleId, sesion: 1 }) });
      this.emit('message', { data: JSON.stringify({ event: 'device_connected', id_vehiculo: vehicleId }) });
    }, 0);
  }

  addEventListener(type, listener) {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  emit(type, event) {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }

  close() {
    this.readyState = 3;
    this.emit('close', { code: 1000 });
  }
}

window.WebSocket = SimulatedWebSocket;

if (new URLSearchParams(window.location.search).has('cv639')) {
  const video = document.getElementById('video');
  const aspect = new URLSearchParams(window.location.search).get('aspect') === '4x3'
    ? { width: 640, height: 480 }
    : { width: 1280, height: 720 };
  Object.defineProperties(video, {
    videoWidth: { configurable: true, value: aspect.width },
    videoHeight: { configurable: true, value: aspect.height },
  });
  let fullscreenElement = null;
  window.__cv0639 = { video: aspect, fullscreenRequests: 0, fullscreenExits: 0 };
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
  Object.defineProperty(document, 'fullscreenElement', {
    configurable: true,
    get: () => fullscreenElement,
  });
  Element.prototype.requestFullscreen = async function requestFullscreen() {
    fullscreenElement = this;
    window.__cv0639.fullscreenRequests += 1;
    document.dispatchEvent(new Event('fullscreenchange'));
  };
  document.exitFullscreen = async () => {
    fullscreenElement = null;
    window.__cv0639.fullscreenExits += 1;
    document.dispatchEvent(new Event('fullscreenchange'));
  };
  setTimeout(() => video.dispatchEvent(new Event('loadedmetadata')), 0);
}
