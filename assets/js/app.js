/** Composición y coordinación de módulos del laboratorio. */

import {
  CONTROL_STATES, LIMITS, MEDIAPIPE, MODES, PROJECT_CONFIG,
} from './config.js';
import { EventLog, sanitizeObject } from './event-log.js';
import { LabUI } from './ui.js';
import { ApiClient, RemoteCommandAdapter } from './api-client.js';
import { AuthSession } from './auth-session.js';
import { Connectivity, STATUS } from './connectivity.js';
import { createCatalog, simulatedCatalog } from './command-catalog.js';
import {
  calibrationHoldReady,
  createCalibration,
  captureNeutral,
  resetCalibration,
  isCalibrated,
  setParam,
} from './calibration.js';
import { classifyFrame } from './gesture-engine.js';
import { CommandController } from './command-controller.js';
import { SimulationAdapter } from './simulation-adapter.js';
import { CameraController } from './camera.js';
import { HandTracker } from './hand-tracker.js';
import { CanvasRenderer } from './canvas-renderer.js';
import { WsClient } from './ws-client.js';
import {
  AUTHORIZATION_STATES,
  authorizationFromHttpStatus,
  authorizationFromWsClose,
  canUseRemoteCommands,
} from './authorization.js';

const ui = new LabUI();
const log = new EventLog({ size: LIMITS.eventLogSize });
log.subscribe((entry) => ui.renderEvent(entry));
let authorizationState = AUTHORIZATION_STATES.UNAUTHENTICATED;

function setAuthorizationState(state, detail = '') {
  authorizationState = state;
  ui.setAuthorization(state, detail);
}

const api = new ApiClient({
  getAccessToken: () => auth.getAccessToken(),
  onUnauthorized: () => {
    controller?.onSessionExpired();
    auth.clear();
    ui.setAuth(false);
    setAuthorizationState(AUTHORIZATION_STATES.EXPIRED);
    ws?.disconnect({ silent: true });
  },
  onForbidden: () => {
    controller?.onHttpError(403);
    setAuthorizationState(AUTHORIZATION_STATES.DENIED);
    updateModeCAvailability();
  },
  log,
});
const auth = new AuthSession({
  api,
  log,
  onExpired: () => {
    controller?.onSessionExpired();
    ui.setAuth(false);
    setAuthorizationState(AUTHORIZATION_STATES.EXPIRED);
    ws?.disconnect({ silent: true });
    updateModeCAvailability();
  },
});
const connectivity = new Connectivity({
  api,
  onChange: (state) => ui.setIndicators(state),
});
let calibration = createCalibration();
let catalog = createCatalog(simulatedCatalog(), { simulated: true });
let interpretation = null;
let latestHands = [];
let autoCalibrationSince = null;
let autoCalibrationAttempted = false;
let frameHandle = null;
let lastInferenceAt = 0;
let lastUiAt = 0;
let cameraFrames = 0;
let inferenceFrames = 0;
let sessions = { camera: 0, ws: 0 };
let mode = MODES.LOCAL_SIMULATION;
let lastControllerSnapshot = null;

const camera = new CameraController({
  video: document.getElementById('video'),
  onError: (message) => log.add('error', message, null, 'camera'),
  onTrackEnded: () => {
    log.add('warn', 'Track de cámara finalizado', null, 'camera');
    cerrarCamara();
  },
});
const renderer = new CanvasRenderer({
  canvas: document.getElementById('canvas'),
  video: document.getElementById('video'),
});
const simulation = new SimulationAdapter({
  onEvent: (event) => {
    ui.setWs(`SIMULADO · ${event.event} · ${event.codigo}`);
    ui.setEntrega(`Simulado: ${event.estado_entrega}`);
  },
});
const remote = new RemoteCommandAdapter({
  api,
  vehicleId: PROJECT_CONFIG.vehicleId,
  connected: () => connectivity.state.device === STATUS.CONNECTED,
  onResponse: ({ origin, payload }) => {
    ui.setHttp(`HTTP 201 · ${origin} · entregado=${payload?.entregado ?? '—'}`);
    log.add('info', `Respuesta REST ${origin} (sanitizada)`, payload, 'api');
  },
});

const controller = new CommandController({
  adapter: simulation,
  catalog,
  vehicleId: PROJECT_CONFIG.vehicleId,
  mode,
  log,
  onStateChange: (snapshot) => {
    lastControllerSnapshot = snapshot;
    ui.setState(snapshot);
    ui.setCandidate(snapshot);
    ui.setRequested(snapshot.active ? catalog.resolveByCode(snapshot.active.code) : null);
  },
});

controller.setCatalog(catalog, true);

const ws = new WsClient({
  onEvent: (event) => {
    if (event.kind === 'auth_failure') {
      controller?.onSessionExpired();
      auth.clear();
      ui.setAuth(false);
      setAuthorizationState(authorizationFromWsClose(event.code));
      ws.disconnect({ silent: true });
      updateModeCAvailability();
      return;
    }
    ui.setWs(`${event.event} · id_vehículo=${event.id_vehiculo}`);
    if (typeof event.entregado === 'boolean') {
      ui.setEntrega(`${event.estado_entrega ?? (event.entregado ? 'entregado' : 'sin dispositivo')}`);
    }
    // Un evento WSS nunca sustituye al resultado HTTP ni prueba ejecución física.
    connectivity.observeWsEvent(event);
    controller.onWsEvent(event);
    log.add('info', `Evento WSS ${event.event}`, sanitizeObject(event), 'wss');
    if (event.event === 'estado_actual') {
      connectivity.setWssAuthenticated();
      ui.setWs(`estado_actual · ${event.event}`);
    }
  },
  onState: ({ state, detail }) => {
    connectivity.setWssState(state);
    if (state === 'disconnected') controller?.onWsError();
    if (state === 'online') setAuthorizationState(AUTHORIZATION_STATES.AUTHORIZED);
    if (state === 'disconnected' && detail === 'Sesión duplicada') {
      setAuthorizationState(authorizationFromWsClose(4409));
    }
    log.add(state === 'online' ? 'info' : 'warn', `WSS: ${detail}`, null, 'wss');
    updateModeCAvailability();
  },
  log,
});

ui.setVehicle(PROJECT_CONFIG.vehicleId, PROJECT_CONFIG.vehicleName);
ui.setAuth(false);
ui.setAuthorization(AUTHORIZATION_STATES.UNAUTHENTICATED);
ui.setMode(mode);
ui.setCalibration(calibration, false);
ui.setIndicators(connectivity.state);
ui.renderGestureTable(catalog);
ui.setModeCEnabled(false);
ui.setDiagnosticEnabled(PROJECT_CONFIG.diagnosticsEnabled);
ui.setOverlay('Cámara apagada', 'off');

function setAdapterForMode(nextMode) {
  controller.adapter = nextMode === MODES.LOCAL_SIMULATION ? simulation : remote;
}

function isCalibratedBoth() {
  return isCalibrated(calibration, ['LEFT', 'RIGHT']);
}

function updateModeCAvailability() {
  const checklist = [
    document.getElementById('chk-c-esp').checked,
    document.getElementById('chk-c-efectos').checked,
    document.getElementById('chk-c-aislado').checked,
  ].every(Boolean);
  const technical = canUseRemoteCommands({
    authorization: authorizationState,
    authenticated: auth.isAuthenticated(),
    apiOk: connectivity.state.api === STATUS.OK,
    rdsConnected: connectivity.state.rds === STATUS.CONNECTED,
    wssOpen: ws.isOpen(),
    deviceConnected: connectivity.state.device === STATUS.CONNECTED,
    calibrated: isCalibratedBoth(),
    catalogReal: Boolean(catalog && !catalog.simulated),
    confirmations: checklist,
  });
  const enabled = checklist && technical;
  const option = document.getElementById('sel-modo').querySelector('option[value="REMOTE_COMMANDS"]');
  option.disabled = !enabled;
  ui.setModeCEnabled(enabled, enabled
    ? 'Requisitos mínimos comprobados. El servidor sigue siendo la autoridad; el apagado físico solo lo confirma el usuario.'
    : 'Bloqueado: se requieren sesión, API/RDS, WSS abierto, ESP8266 conectado, calibración, catálogo real y confirmaciones del usuario.');
  controller.setRequirements({
    catalogValid: Boolean(catalog && !catalog.simulated),
    authorization: authorizationState === AUTHORIZATION_STATES.AUTHORIZED,
    api: connectivity.state.api === STATUS.OK,
    ws: ws.isOpen(),
    deviceConfirmed: document.getElementById('chk-c-esp').checked
      && connectivity.state.device === STATUS.CONNECTED,
    noOtherControllers: document.getElementById('chk-c-aislado').checked,
    noActiveDemo: document.getElementById('chk-c-aislado').checked,
    userConsent: document.getElementById('chk-c-efectos').checked,
    bothHands: Boolean(interpretation?.hands?.left?.valid && interpretation?.hands?.right?.valid),
  });
  return enabled;
}

function changeMode(next) {
  if (!Object.values(MODES).includes(next)) return;
  if (next === MODES.REMOTE_DIAGNOSTIC && !auth.isAuthenticated()) {
    log.add('warn', 'El diagnóstico remoto requiere una cuenta autorizada', null, 'ui');
    document.getElementById('sel-modo').value = mode;
    return;
  }
  if (next === MODES.REMOTE_COMMANDS && !updateModeCAvailability()) {
    log.add('warn', 'Control real sigue bloqueado; no se habilitó el envío', null, 'ui');
    document.getElementById('sel-modo').value = mode;
    return;
  }
  mode = next;
  setAdapterForMode(mode);
  controller.setMode(mode);
  ui.setMode(mode);
  if (mode === MODES.LOCAL_SIMULATION) {
    connectivity.stop();
    catalog = createCatalog(simulatedCatalog(), { simulated: true });
    controller.setCatalog(catalog, true);
    ui.renderGestureTable(catalog);
    ui.setEntrega('Simulación local');
    connectivity.resetRemote();
  } else {
    connectivity.start();
    void connectivity.checkOnce();
    if (!ws.isOpen() && auth.getAccessToken()) ws.connect(auth.getAccessToken());
  }
  log.add('info', `Modo cambiado a ${mode}`, null, 'ui');
}

async function iniciarCamara() {
  try {
    await camera.start();
    sessions.camera += 1;
    const tracker = await HandTracker.create({ config: MEDIAPIPE });
    trackerRef = tracker;
    lastInferenceAt = 0;
    log.add('info', `Cámara iniciada (sesión ${sessions.camera}) · ${tracker ? 'MediaPipe listo' : 'sin tracker'}`, null, 'cv');
    loop();
  } catch (error) {
    log.add('error', 'No se pudo iniciar el laboratorio de visión', { detail: error?.message ?? 'error' }, 'cv');
  }
}

let trackerRef = null;

function cerrarCamara() {
  if (frameHandle !== null) {
    cancelAnimationFrame(frameHandle);
    frameHandle = null;
  }
  trackerRef?.close();
  trackerRef = null;
  camera.stop();
  renderer.clear();
  interpretation = null;
  latestHands = [];
  autoCalibrationSince = null;
  autoCalibrationAttempted = false;
  ui.setReadout('left', {});
  ui.setReadout('right', {});
  ui.setInterpretation(null);
  ui.setOverlay('Cámara apagada', 'off');
  controller.onCameraClosed();
  log.add('info', 'Cámara cerrada: tracks detenidos, inferencia cancelada y control desarmado', null, 'cv');
}

function loop() {
  frameHandle = requestAnimationFrame(loop);
  const now = performance.now();
  if (camera.active) cameraFrames += 1;
  if (!trackerRef || !camera.active) {
    controller.onSupervisionTick(now);
    return;
  }
  if (now - lastInferenceAt < 1000 / MEDIAPIPE.maxInferenceFps) return;
  lastInferenceAt = now;
  const result = trackerRef.detect(document.getElementById('video'), now);
  if (result) {
    inferenceFrames += 1;
    latestHands = result.hands;
    maybeAutoCalibrate(now);
    interpretation = classifyFrame({
      hands: latestHands,
      calibration,
      previous: previousInterpretation?.nextPrevious ?? null,
    });
    previousInterpretation = interpretation;
    controller.onInterpretation(interpretation, now);
    ui.setInterpretation(interpretation);
    ui.setDiagnostic(interpretation, lastControllerSnapshot, now);
    ui.setReadout('left', interpretation.hands.left);
    ui.setReadout('right', interpretation.hands.right);
    renderer.draw({
      hands: latestHands,
      interpretation,
      mirrored: true,
      showCalibration: isCalibratedBoth(),
    });
  }
  controller.onSupervisionTick(now);
  if (now - lastUiAt > 500) {
    const elapsed = (now - startTime) / 1000;
    ui.setPerformance(
      `FPS cámara: ${(cameraFrames / elapsed).toFixed(1)} · FPS inferencia: ${(inferenceFrames / elapsed).toFixed(1)} · latencia interpretación: ${Math.max(0, now - (result?.timestampMs ?? now)).toFixed(1)} ms`,
    );
    lastUiAt = now;
    if (mode !== MODES.LOCAL_SIMULATION) updateModeCAvailability();
  }
}
let previousInterpretation = null;
const startTime = performance.now();

function attemptCalibration(source = 'manual') {
  if (controller.state === 'EJECUTANDO' || controller.state === 'PENDIENTE') {
    log.add('warn', 'No se puede calibrar durante una ejecución', { source }, 'cv');
    return;
  }
  controller.disarm('calibración');
  controller.setState('CALIBRANDO', 'captura neutral');
  const left = latestHands.find((h) => h.handedness === 'LEFT');
  const right = latestHands.find((h) => h.handedness === 'RIGHT');
  if (!left && !right) {
    log.add('warn', 'La calibración requiere seguimiento válido de al menos una mano', {
      manosDetectadas: latestHands.length,
      lateralidades: latestHands.map((hand) => hand.handedness),
      source,
    }, 'cv');
    controller.disarm('calibración incompleta');
    return;
  }
  let nextCalibration = calibration;
  for (const hand of [left, right].filter(Boolean)) {
    nextCalibration = captureNeutral(nextCalibration, hand.handedness, hand.landmarks, hand.worldLandmarks);
  }
  if (!isCalibrated(nextCalibration, [left ? 'LEFT' : null, right ? 'RIGHT' : null].filter(Boolean))) {
    log.add('warn', 'La calibración no pudo extraer una referencia geométrica válida', {
      source,
      manosDetectadas: latestHands.length,
      lateralidades: latestHands.map((hand) => hand.handedness),
    }, 'cv');
    controller.disarm('calibración inválida');
    return;
  }
  calibration = nextCalibration;
  ui.setCalibration(calibration, true);
  controller.disarm('calibración completada');
  log.add('info', `Calibración ${source}: referencia neutral, escala de palma y orientación`, {
    manosCalibradas: Object.keys(nextCalibration.neutral).filter((key) => nextCalibration.neutral[key]),
  }, 'cv');
}

function maybeAutoCalibrate(now) {
  if (mode !== MODES.LOCAL_SIMULATION || isCalibratedBoth() || autoCalibrationAttempted) return;
  if (![CONTROL_STATES.DISARMED, CONTROL_STATES.CALIBRATING].includes(controller.state)) {
    autoCalibrationSince = null;
    return;
  }
  const left = latestHands.find((hand) => hand.handedness === 'LEFT');
  const right = latestHands.find((hand) => hand.handedness === 'RIGHT');
  if (!left || !right) {
    autoCalibrationSince = null;
    autoCalibrationAttempted = false;
    if (controller.state === CONTROL_STATES.CALIBRATING) controller.disarm('calibración automática cancelada');
    return;
  }
  if (autoCalibrationSince === null) {
    autoCalibrationSince = now;
    controller.setState(CONTROL_STATES.CALIBRATING, 'esperando neutral');
    log.add('info', 'Calibración automática iniciada: mantén ambas manos neutrales', {
      esperaMs: calibration.params.stableMs,
    }, 'cv');
    return;
  }
  if (!calibrationHoldReady(autoCalibrationSince, now, calibration.params.stableMs)) return;
  autoCalibrationAttempted = true;
  autoCalibrationSince = null;
  attemptCalibration('automática');
}

function calibrar() {
  autoCalibrationAttempted = true;
  autoCalibrationSince = null;
  attemptCalibration('manual');
}

function aplicarParametros(event) {
  event.preventDefault();
  const values = {
    stableMs: Number(document.getElementById('p-stable').value),
    trackingLostMs: Number(document.getElementById('p-track').value),
    deadZoneDegrees: Number(document.getElementById('p-dead').value),
    hysteresisDegrees: Number(document.getElementById('p-hyst').value),
    pinchEnterRatio: Number(document.getElementById('p-pinch-enter').value),
    pinchExitRatio: Number(document.getElementById('p-pinch-exit').value),
  };
  try {
    for (const [key, value] of Object.entries(values)) calibration = setParam(calibration, key, value);
    controller.setParams(values);
    log.add('info', 'Parámetros actualizados; ejecución cancelada y control desarmado', values, 'ui');
  } catch (error) {
    log.add('error', 'Parámetros rechazados', { detail: error.message }, 'ui');
  }
}

document.getElementById('btn-camara-iniciar').addEventListener('click', iniciarCamara);
document.getElementById('btn-camara-cerrar').addEventListener('click', cerrarCamara);
document.getElementById('btn-calibrar').addEventListener('click', calibrar);
document.getElementById('btn-calibrar-reset').addEventListener('click', () => {
  calibration = resetCalibration(calibration);
  autoCalibrationSince = null;
  autoCalibrationAttempted = false;
  ui.setCalibration(calibration, false);
  log.add('info', 'Calibración eliminada', null, 'ui');
});
document.getElementById('form-parametros').addEventListener('submit', aplicarParametros);
document.getElementById('chk-diagnostico').addEventListener('change', (event) => {
  ui.setDiagnosticEnabled(event.target.checked);
  log.add('info', `Diagnóstico CV ${event.target.checked ? 'activado' : 'desactivado'}`, null, 'ui');
});
document.addEventListener('keydown', (event) => {
  const tag = event.target?.tagName;
  if (event.key.toLowerCase() !== 'c' || ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
  event.preventDefault();
  calibrar();
});
document.getElementById('sel-modo').addEventListener('change', (event) => changeMode(event.target.value));
document.getElementById('btn-armar').addEventListener('click', () => {
  const ok = controller.arm();
  log.add(ok ? 'info' : 'warn', ok ? 'Envío habilitado por acción explícita' : 'No se pudo armar: requisitos insuficientes', null, 'ui');
});
document.getElementById('btn-desarmar').addEventListener('click', () => {
  controller.disarm('desarmado por el usuario');
  log.add('info', 'Envío deshabilitado', null, 'ui');
});
document.getElementById('btn-stop').addEventListener('click', () => {
  controller.explicitStop();
  log.add('warn', 'DETENER explícito solicitado', null, 'ui');
});
document.getElementById('btn-limpiar-log').addEventListener('click', () => log.clear());
document.addEventListener('keydown', (event) => {
  const tag = event.target?.tagName ?? '';
  if (event.key === 'Escape' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) {
    controller.explicitStop();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    controller.onVisibilityHidden();
    log.add('warn', 'Página oculta: operación cancelada', null, 'ui');
  }
});
window.addEventListener('beforeunload', () => {
  controller.dispose();
  cerrarCamara();
});

document.getElementById('form-login').addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = document.getElementById('input-email').value;
  const password = document.getElementById('input-password').value;
  try {
    await auth.login(email, password);
    ui.setAuth(true, auth.profile);
    setAuthorizationState(AUTHORIZATION_STATES.AUTHENTICATED);
    document.getElementById('input-password').value = '';
    log.add('info', 'Inicio de sesión completado; el control permanece desarmado', null, 'auth');
    await connectivity.checkOnce();
    updateModeCAvailability();
  } catch (error) {
    setAuthorizationState(authorizationFromHttpStatus(error?.status));
    log.add('error', 'Inicio de sesión fallido', { detail: error?.message ?? 'error' }, 'auth');
  }
});
document.getElementById('btn-logout').addEventListener('click', async () => {
  controller.abortAll('Cierre de sesión', { sendStop: true });
  ws.disconnect();
  try {
    await auth.logout();
  } catch (error) {
    log.add('warn', 'Sesión local cerrada; el cierre remoto no fue confirmado', { detail: error?.message ?? 'error' }, 'auth');
  } finally {
    ui.setAuth(false);
    setAuthorizationState(AUTHORIZATION_STATES.UNAUTHENTICATED);
    connectivity.resetRemote();
    updateModeCAvailability();
    log.add('info', 'Sesión cerrada', null, 'auth');
  }
});
document.getElementById('btn-verificar-api').addEventListener('click', async () => {
  await connectivity.checkOnce();
  log.add('info', 'Verificación de API/RDS completada', sanitizeObject(connectivity.state), 'api');
});
document.getElementById('btn-catalogo').addEventListener('click', async () => {
  try {
    const payload = await api.getCommands(PROJECT_CONFIG.vehicleId);
    catalog = createCatalog(payload, { simulated: false });
    controller.setCatalog(catalog, true);
    ui.renderGestureTable(catalog);
    ui.setRequested(null);
    setAuthorizationState(AUTHORIZATION_STATES.AUTHORIZED);
    log.add('info', `Catálogo remoto cargado: ${catalog.list().length} comandos permitidos`, null, 'api');
    updateModeCAvailability();
  } catch (error) {
    setAuthorizationState(authorizationFromHttpStatus(error?.status));
    log.add('error', 'No se pudo cargar el catálogo autorizado', { detail: error?.message ?? 'error' }, 'api');
    updateModeCAvailability();
  }
});
document.getElementById('btn-wss-conectar').addEventListener('click', () => {
  const token = auth.getAccessToken();
  if (!token) {
    setAuthorizationState(AUTHORIZATION_STATES.UNVERIFIED, 'requiere sesión');
    log.add('warn', 'Se requiere sesión para abrir WSS', null, 'wss');
    return;
  }
  ws.connect(token);
  sessions.ws += 1;
  log.add('info', `Intento de conexión WSS #${sessions.ws} (URL autenticada no registrada)`, null, 'wss');
});
document.getElementById('btn-wss-cerrar').addEventListener('click', () => {
  ws.disconnect();
  log.add('info', 'WSS cerrado por el usuario', null, 'wss');
});
for (const id of ['chk-c-esp', 'chk-c-efectos', 'chk-c-aislado']) {
  document.getElementById(id).addEventListener('change', updateModeCAvailability);
}
document.getElementById('btn-habilitar-c').addEventListener('click', () => {
  if (!updateModeCAvailability()) {
    log.add('warn', 'Mode C continúa bloqueado', null, 'ui');
    return;
  }
  document.getElementById('sel-modo').value = MODES.REMOTE_COMMANDS;
  changeMode(MODES.REMOTE_COMMANDS);
});

log.add('info', 'IoT Vision Lab iniciado en modo local; la cámara no se abre automáticamente', {
  version: PROJECT_CONFIG.expectedApiVersion,
  modo: PROJECT_CONFIG.defaultMode,
}, 'app');
