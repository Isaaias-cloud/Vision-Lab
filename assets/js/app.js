/** Composición y coordinación de módulos del laboratorio. */

import {
  CONTROL_STATES, LIMITS, MEDIAPIPE, MODES, PROJECT_CONFIG,
} from './config.js';
import { EventLog, sanitizeObject } from './event-log.js';
import { LabUI } from './ui.js';
import { ApiClient, RemoteCommandAdapter, RemoteDemoAdapter } from './api-client.js';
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
  canUseRemoteDemo,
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
    returnToLogin('La sesión expiró. Inicia sesión nuevamente.', 'error');
  },
  onForbidden: () => {
    controller?.onHttpError(403);
    setAuthorizationState(AUTHORIZATION_STATES.DENIED);
    updateRemoteReadiness();
  },
  log,
});
const auth = new AuthSession({
  api,
  log,
  onExpired: () => {
    controller?.onSessionExpired();
    auth.clear();
    returnToLogin('La sesión expiró. Inicia sesión nuevamente.', 'error');
  },
});
const connectivity = new Connectivity({
  api,
  onChange: (state) => {
    ui.setIndicators(state);
    updateRemoteReadiness();
  },
});
let calibration = createCalibration();
let catalog = createCatalog(simulatedCatalog(0), { simulated: true });
let remoteCatalog = null;
let authorizedVehicles = [];
let selectedVehicle = null;
let vehicleGeneration = 0;
let loginInFlight = false;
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
let remoteDemoBlocked = false;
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
const videoElement = document.getElementById('video');
const videoStage = document.querySelector('.video-stage');
const cameraPanel = document.getElementById('panel-camara');
const cameraBody = document.querySelector('.camera-body');
const cameraToolbar = document.querySelector('.camera-toolbar');
const privacyNote = document.querySelector('.privacy-note');
const readoutGrid = document.querySelector('.readout-grid');
const fullscreenButton = document.getElementById('btn-camara-fullscreen');
const fullscreenBar = document.getElementById('camera-fullscreen-bar');
const fullscreenExitButton = document.getElementById('btn-camara-fullscreen-exit');
const stopButton = document.getElementById('btn-stop');
const controlActions = document.querySelector('.control-actions');
let fallbackFullscreen = false;

function currentVideoAspect() {
  if (videoElement.videoWidth > 0 && videoElement.videoHeight > 0) {
    return videoElement.videoWidth / videoElement.videoHeight;
  }
  return window.matchMedia?.('(max-width: 899.98px)').matches ? 4 / 3 : 16 / 9;
}

function isCameraFullscreen() {
  return document.fullscreenElement === cameraPanel || fallbackFullscreen;
}

function syncVideoCanvasRect() {
  const stageRect = videoStage.getBoundingClientRect();
  const videoRect = videoElement.getBoundingClientRect();
  if (!stageRect.width || !stageRect.height || !videoRect.width || !videoRect.height) return;
  const aspect = currentVideoAspect();
  const visibleWidth = Math.min(videoRect.width, videoRect.height * aspect);
  const visibleHeight = visibleWidth / aspect;
  const left = videoRect.left - stageRect.left + (videoRect.width - visibleWidth) / 2;
  const top = videoRect.top - stageRect.top + (videoRect.height - visibleHeight) / 2;
  Object.assign(document.getElementById('canvas').style, {
    left: `${left}px`,
    top: `${top}px`,
    width: `${visibleWidth}px`,
    height: `${visibleHeight}px`,
    right: 'auto',
    bottom: 'auto',
  });
}

function syncVideoStageLayout() {
  const aspect = currentVideoAspect();
  videoStage.style.aspectRatio = `${aspect}`;
  if (isCameraFullscreen()) {
    videoStage.style.width = '100%';
    videoStage.style.height = '100%';
    requestAnimationFrame(syncVideoCanvasRect);
    return;
  }
  const mobile = window.matchMedia?.('(max-width: 899.98px)').matches;
  if (mobile) {
    videoStage.style.width = '100%';
    videoStage.style.height = 'auto';
    videoStage.style.alignSelf = 'stretch';
    requestAnimationFrame(syncVideoCanvasRect);
    return;
  }
  const bodyRect = cameraBody.getBoundingClientRect();
  if (!bodyRect.width || !bodyRect.height) return;
  const bodyStyle = getComputedStyle(cameraBody);
  const gap = parseFloat(bodyStyle.rowGap || bodyStyle.gap) || 0;
  const paddingX = (parseFloat(bodyStyle.paddingLeft) || 0) + (parseFloat(bodyStyle.paddingRight) || 0);
  const paddingY = (parseFloat(bodyStyle.paddingTop) || 0) + (parseFloat(bodyStyle.paddingBottom) || 0);
  const fixedHeight = [cameraToolbar, privacyNote, readoutGrid]
    .reduce((total, element) => total + (element?.getBoundingClientRect().height ?? 0), 0);
  const availableWidth = Math.max(0, cameraBody.clientWidth - paddingX);
  const availableHeight = Math.max(0, bodyRect.height - paddingY - fixedHeight - gap * 3);
  const width = Math.max(0, Math.min(availableWidth, availableHeight * aspect));
  const height = width / aspect;
  videoStage.style.width = `${width}px`;
  videoStage.style.height = `${height}px`;
  videoStage.style.alignSelf = 'center';
  requestAnimationFrame(syncVideoCanvasRect);
}

function setFullscreenStopLocation(active) {
  if (active) {
    if (!fullscreenBar.contains(stopButton)) fullscreenBar.querySelector('.camera-fullscreen-actions').prepend(stopButton);
  } else if (!controlActions.contains(stopButton)) {
    controlActions.append(stopButton);
  }
}

function updateFullscreenState() {
  const active = isCameraFullscreen();
  cameraPanel.classList.toggle('is-camera-expanded', active);
  setFullscreenStopLocation(active);
  fullscreenButton.setAttribute('aria-label', active ? 'Salir de pantalla completa' : 'Ver cámara en pantalla completa');
  fullscreenButton.title = active ? 'Salir de pantalla completa' : 'Ver cámara en pantalla completa';
  fullscreenButton.querySelector('span').textContent = active ? '×' : '⛶';
  ui.setFullscreenActive(active);
  requestAnimationFrame(syncVideoStageLayout);
}

function stopForFullscreenTransition(reason) {
  controller.abortAll(reason, { sendStop: true });
  const [hint, status] = armHint();
  ui.setArmHint(hint, status);
}

async function enterCameraFullscreen() {
  if (!auth.isAuthenticated()) return;
  stopForFullscreenTransition('transición a pantalla completa');
  try {
    if (typeof cameraPanel.requestFullscreen === 'function' && document.fullscreenEnabled !== false) {
      await cameraPanel.requestFullscreen({ navigationUI: 'hide' });
    } else {
      fallbackFullscreen = true;
      updateFullscreenState();
    }
  } catch (error) {
    log.add('warn', 'Fullscreen API no disponible; se usa vista ampliada local', { detail: error?.message ?? 'error' }, 'ui');
    fallbackFullscreen = true;
    updateFullscreenState();
  }
}

async function exitCameraFullscreen() {
  stopForFullscreenTransition('salida de pantalla completa');
  if (document.fullscreenElement === cameraPanel && typeof document.exitFullscreen === 'function') {
    await document.exitFullscreen();
    return;
  }
  fallbackFullscreen = false;
  updateFullscreenState();
}

videoElement.addEventListener('loadedmetadata', syncVideoStageLayout);
window.addEventListener('resize', syncVideoStageLayout, { passive: true });
document.addEventListener('fullscreenchange', updateFullscreenState);
if (typeof ResizeObserver === 'function') new ResizeObserver(syncVideoStageLayout).observe(cameraBody);
setFullscreenStopLocation(false);
ui.setFullscreenActive(false);
syncVideoStageLayout();
const simulation = new SimulationAdapter({
  onEvent: (event) => {
    controller?.setRuntimeDiagnostics({
      rest: 'SIMULADO · sin REST',
      wss: `SIMULADO · ${event.event}`,
      delivery: event.estado_entrega ?? 'simulado',
      ack: 'No aplica · simulación',
    });
    ui.setWs(`SIMULADO · ${event.event} · ${event.codigo}`);
    ui.setHttp('SIMULADO · sin REST');
    ui.setAck('No aplica · simulación');
    ui.setEntrega(`Simulado: ${event.estado_entrega}`);
  },
});
const remote = new RemoteCommandAdapter({
  api,
  vehicleId: 0,
  connected: () => connectivity.state.device === STATUS.CONNECTED,
  onResponse: ({ origin, payload }) => {
    controller?.setRuntimeDiagnostics({
      rest: `HTTP 201 · ${origin}`,
      delivery: payload?.entregado === true ? 'entregado' : 'sin entrega confirmada',
    });
    ui.setHttp(`HTTP 201 · ${origin} · entregado=${payload?.entregado ?? '—'}`);
    if (!ui.isAckReceived()) ui.setAck('Pendiente de evento WSS');
    log.add('info', `Respuesta REST ${origin} (sanitizada)`, payload, 'api');
  },
});

const remoteDemo = new RemoteDemoAdapter({
  api,
  vehicleId: 0,
  onResponse: ({ payload }) => {
    controller?.setRuntimeDiagnostics({
      rest: 'HTTP 202 · DEMO_REMOTA',
      delivery: 'PUBLICADO_DEMO_REMOTA · sin movimiento físico',
      ack: 'NO_APLICA · demostración remota',
    });
    ui.setHttp('HTTP 202 · DEMO_REMOTA');
    ui.setEntrega('PUBLICADO_DEMO_REMOTA · sin movimiento físico');
    ui.setAck(`No aplica · clientes=${payload?.clientes_publicados ?? '—'}`);
  },
});

const controller = new CommandController({
  adapter: simulation,
  catalog,
  vehicleId: 0,
  mode,
  log,
  ackTimeoutMs: LIMITS.requestTimeoutMs,
  getAckCursor: () => ws.getEventCursor(),
  getAckFrontier: () => ws.getAckFrontier(),
  awaitAck: ({ command, vehicleId, timeoutMs, afterAt, afterSequence, commandCode, frontier, onCorrelated }) => ws.waitForAck({
    commandId: command.id_comando,
    commandCode: commandCode ?? command.codigo,
    vehicleId,
    timeoutMs,
    afterAt,
    afterSequence,
    frontier,
    onCorrelated,
  }),
  onStateChange: (snapshot) => {
    lastControllerSnapshot = snapshot;
    ui.setState(snapshot);
    ui.setCandidate(snapshot);
    ui.setRequested(snapshot.active ? catalog.resolveByCode(snapshot.active.code) : null);
    if (snapshot.state === CONTROL_STATES.PENDING) ui.setAck('Pendiente de evento WSS');
    if (snapshot.state === CONTROL_STATES.ARMED) {
      ui.setArmHint(snapshot.awaitNeutral
        ? 'CONTROL HABILITADO — Esperando postura neutral o ausencia de manos.'
        : snapshot.reason?.startsWith('detenido')
        ? 'ARMADO — Movimiento detenido; esperando un gesto nuevo.'
        : 'ARMADO — Esperando gesto estable.', 'ok');
    } else if (snapshot.state === CONTROL_STATES.EXECUTING) {
      ui.setArmHint('ARMADO — Ejecutando comando.', 'ok');
    } else if (snapshot.state === CONTROL_STATES.CONFIRMING) {
      ui.setArmHint('ARMADO — Validando gesto estable.', 'ok');
    } else if (snapshot.state === CONTROL_STATES.DISARMED && snapshot.reason !== 'init') {
      ui.setArmHint(`DESARMADO — ${snapshot.reason ?? 'motivo no especificado'}.`, 'warning');
    }
  },
});

controller.setCatalog(catalog, true);

const ws = new WsClient({
  onSessionChange: (change) => controller.onDeviceSessionChanged(change),
  onEvent: (event) => {
    if (event.kind === 'auth_failure') {
      controller?.onSessionExpired();
      auth.clear();
      setAuthorizationState(authorizationFromWsClose(event.code));
      ws.disconnect({ silent: true });
      returnToLogin('La sesión WSS dejó de estar autorizada. Inicia sesión nuevamente.', 'error');
      updateRemoteReadiness();
      return;
    }
    const physicalDeviceDetected = event.event === 'device_connected'
      || event.event === 'device_ready'
      || (event.event === 'estado_actual' && event.device_conectado === true);
    if (mode === MODES.REMOTE_DEMO && physicalDeviceDetected) {
      remoteDemoBlocked = true;
      controller.disable('Dispositivo físico detectado: demostración remota bloqueada');
      ui.setVehicleAvailability('Demostración remota bloqueada: se detectó una conexión de hardware.', 'warning');
      ui.setEntrega('DEMO_REMOTA BLOQUEADA · hardware detectado');
      log.add('warn', 'Dispositivo físico detectado durante DEMO_REMOTA; publicación detenida', null, 'wss');
    }
    ui.setWs(`${event.event} · id_vehículo=${event.id_vehiculo}`);
    if (typeof event.entregado === 'boolean') {
      ui.setEntrega(`${event.estado_entrega ?? (event.entregado ? 'entregado' : 'sin dispositivo')}`);
      controller.setRuntimeDiagnostics({
        wss: event.event,
        delivery: event.estado_entrega ?? (event.entregado ? 'entregado' : 'sin dispositivo'),
      });
    }
    if (event.event === 'estado_ack') {
      const diagnostic = ws.getAckDiagnostic();
      const ackText = diagnostic?.accepted
        ? 'ACK recibido · no prueba movimiento físico'
        : `ACK rechazado · ${diagnostic?.reason ?? 'formato inválido'}`;
      ui.setAck(ackText);
      controller.setRuntimeDiagnostics({
        wss: 'estado_ack',
        ack: diagnostic?.accepted ? `ACK aceptado · ${diagnostic.correlation ?? 'pendiente de correlación'}` : ackText,
      });
    } else if (event.estado_entrega === 'ACK_RECIBIDO') {
      ui.setAck('ACK recibido · no prueba movimiento físico');
      controller.setRuntimeDiagnostics({ wss: event.event, ack: 'ACK recibido' });
    } else if (event.event === 'demo_remota_comando') {
      ui.setAck('No aplica · demostración remota sin ACK físico');
      controller.setRuntimeDiagnostics({
        wss: 'demo_remota_comando',
        delivery: 'PUBLICADO_DEMO_REMOTA · sin movimiento físico',
        ack: 'NO_APLICA · demostración remota',
      });
    }
    // Un evento WSS nunca sustituye al resultado HTTP ni prueba ejecución física.
    connectivity.observeWsEvent(event);
    controller.onWsEvent(event);
    updateRemoteReadiness();
    log.add('info', `Evento WSS ${event.event}`, sanitizeObject(event), 'wss');
    if (event.event === 'estado_actual') {
      connectivity.setWssAuthenticated();
      ui.setWs(`estado_actual · ${event.event}`);
    }
  },
  onState: ({ state, detail }) => {
    controller?.setRuntimeDiagnostics({ wss: `${state}: ${detail}` });
    connectivity.setWssState(state);
    if (state === 'disconnected') controller?.onWsError();
    if (mode === MODES.REMOTE_DEMO && state === 'disconnected') {
      remoteDemoBlocked = true;
      controller?.blockAutoArm(`WSS no disponible: ${detail}`);
    }
    if (state === 'online') setAuthorizationState(AUTHORIZATION_STATES.AUTHORIZED);
    if (state === 'disconnected' && detail === 'Sesión duplicada') {
      setAuthorizationState(authorizationFromWsClose(4409));
    }
    log.add(state === 'online' ? 'info' : 'warn', `WSS: ${detail}`, null, 'wss');
    updateRemoteReadiness();
  },
  log,
});

ui.setVehicle(null);
ui.setAuth(false);
ui.setAuthenticatedView(false);
ui.setAuthorization(AUTHORIZATION_STATES.UNAUTHENTICATED);
ui.setMode(mode);
ui.setCalibration(calibration, false);
ui.setIndicators(connectivity.state);
ui.setAck('—');
ui.renderGestureTable(catalog);
ui.setArmHint('Inicia sesión para habilitar el armado explícito.', 'muted');
ui.setDiagnosticEnabled(PROJECT_CONFIG.diagnosticsEnabled);
ui.setOverlay('Cámara apagada', 'off');

function setAdapterForMode(nextMode) {
  controller.adapter = nextMode === MODES.LOCAL_SIMULATION
    ? simulation : nextMode === MODES.REMOTE_DEMO ? remoteDemo : remote;
}

function currentVehicleId() {
  return Number(selectedVehicle?.id_vehiculo ?? 0);
}

function currentVehicleLabel() {
  return selectedVehicle?.vehiculo_nombre
    ?? selectedVehicle?.modelo_nombre
    ?? `Vehículo ${currentVehicleId()}`;
}

function armHint() {
  if (!auth.isAuthenticated()) return ['Inicia sesión para habilitar el control.', 'muted'];
  if (!selectedVehicle) return ['No se puede armar: selecciona un vehículo autorizado.', 'warning'];
  if (mode === MODES.REMOTE_DIAGNOSTIC) return ['No se puede armar en diagnóstico remoto (solo lectura).', 'warning'];
  const required = [
    ['catálogo autorizado', controller.requirements.catalogValid],
    ['calibración de ambas manos', controller.requirements.calibrated],
  ];
  if (mode === MODES.REMOTE_COMMANDS) {
    required.push(
      ['autorización del vehículo', controller.requirements.authorization],
      ['API disponible', controller.requirements.api],
      ['RDS disponible', connectivity.state.rds === STATUS.CONNECTED],
      ['WSS conectado', controller.requirements.ws],
      ['ESP8266 conectado', controller.requirements.deviceConnected],
    );
  } else if (mode === MODES.REMOTE_DEMO) {
    required.push(
      ['autorización del vehículo', controller.requirements.authorization],
      ['API disponible', controller.requirements.api],
      ['RDS disponible', controller.requirements.rdsConnected],
      ['WSS conectado', controller.requirements.ws],
      ['demostración remota disponible', controller.requirements.remoteDemoAvailable],
    );
  }
  const missing = required.filter(([, ready]) => !ready).map(([label]) => label);
  if (missing.length > 0) return [`Control bloqueado: falta ${missing.join(' y ')}.`, 'warning'];
  if (controller.manualDisabled) return ['Control deshabilitado por el usuario: pulsa Habilitar control.', 'warning'];
  if (controller.awaitNeutral) return ['Control habilitado: mantén una postura neutral o retira las manos.', 'ok'];
  if (controller.armed) return ['Control habilitado; esperando un gesto nuevo. DETENER permanece disponible.', 'ok'];
  return ['Control listo para habilitar.', 'ok'];
}

function authErrorMessage(error) {
  if (error?.status === 401) return 'Correo o contraseña incorrectos.';
  if (error?.status === 403) return 'La cuenta no tiene autorización para acceder al laboratorio.';
  if (error?.status === 409) return 'La sesión no pudo establecerse porque ya existe otra sesión activa.';
  return 'No se pudo conectar con el servicio de autenticación. Intenta nuevamente.';
}

function returnToLogin(message = '', status = '') {
  controller?.abortAll('Sesión no autorizada', { sendStop: false });
  cerrarCamara();
  ws?.disconnect({ silent: true });
  connectivity.stop();
  authorizedVehicles = [];
  selectedVehicle = null;
  remoteCatalog = null;
  remoteDemoBlocked = false;
  calibration = resetCalibration(calibration);
  autoCalibrationSince = null;
  autoCalibrationAttempted = false;
  vehicleGeneration += 1;
  catalog = createCatalog(simulatedCatalog(0), { simulated: true });
  controller?.setVehicle(0);
  controller?.setCatalog(catalog, true);
  controller?.setMode(MODES.LOCAL_SIMULATION);
  setAdapterForMode(MODES.LOCAL_SIMULATION);
  mode = MODES.LOCAL_SIMULATION;
  ui.setMode(mode);
  ui.setAuth(false);
  ui.setAuthenticatedView(false);
  ui.setCalibration(calibration, false);
  ui.renderVehicles([], 0);
  ui.setVehicleAvailability('Inicia sesión para consultar tus vehículos.', 'muted');
  ui.resetVehicleReadouts();
  ui.renderGestureTable(catalog);
  setAuthorizationState(status === 'error' ? AUTHORIZATION_STATES.EXPIRED : AUTHORIZATION_STATES.UNAUTHENTICATED);
  ui.setLoginFeedback(message, status);
  updateRemoteReadiness();
}

async function selectAuthorizedVehicle(vehicle) {
  const generation = ++vehicleGeneration;
  const nextId = Number(vehicle?.id_vehiculo ?? 0);
  controller.setVehicle(nextId);
  ws.disconnect({ silent: true });
  if (camera.active) cerrarCamara();
  selectedVehicle = vehicle ?? null;
  remoteDemoBlocked = false;
  remoteCatalog = null;
  controller.setVehicle(nextId);
  if (nextId > 0) remote.setVehicle(nextId);
  calibration = resetCalibration(calibration);
  autoCalibrationSince = null;
  autoCalibrationAttempted = false;
  ui.setCalibration(calibration, false);
  ui.resetVehicleReadouts();
  ui.setVehicle(nextId > 0 ? nextId : null, currentVehicleLabel(), vehicle?.modelo_nombre);
  ui.renderVehicles(authorizedVehicles, nextId);

  if (!vehicle || nextId <= 0) {
    mode = MODES.LOCAL_SIMULATION;
    controller.setMode(mode);
    setAdapterForMode(mode);
    catalog = createCatalog(simulatedCatalog(nextId), { simulated: true });
    controller.setCatalog(catalog, true);
    ui.setMode(mode);
    ui.renderGestureTable(catalog);
    ui.setEntrega('Simulación local');
    updateRemoteReadiness();
    ui.setVehicleAvailability('No hay vehículos autorizados disponibles.', 'warning');
    return;
  }
  mode = MODES.REMOTE_COMMANDS;
  controller.setMode(mode);
  setAdapterForMode(mode);
  catalog = null;
  controller.setCatalog(null, false);
  ui.setMode(mode);
  if (mode === MODES.REMOTE_DEMO) ui.setEntrega('Demostración remota — Sin movimiento físico');
  ui.renderGestureTable(null);
  ui.setEntrega('Sin catálogo real');
  connectivity.start();
  void connectivity.checkOnce();
  ui.setVehicleAvailability(`Vehículo seleccionado: ${currentVehicleLabel()}. Cargando catálogo real…`, 'muted');
  try {
    const payload = await api.getCommands(nextId);
    if (generation !== vehicleGeneration || !auth.isAuthenticated()) return;
    remoteCatalog = createCatalog(payload, { simulated: false });
    catalog = remoteCatalog;
    controller.setCatalog(catalog, true);
    ui.renderGestureTable(catalog);
    if (auth.getAccessToken()) {
      ws.setVehicle(nextId);
      ws.connect(auth.getAccessToken());
      sessions.ws += 1;
    }
    ui.setVehicleAvailability(`Vehículo autorizado preparado. Conectando WSS y ESP8266…`, 'ok');
    log.add('info', `Vehículo autorizado preparado: ${currentVehicleLabel()}`, {
      idVehiculo: nextId,
      comandos: remoteCatalog.list().length,
    }, 'auth');
    updateRemoteReadiness();
  } catch (error) {
    if (generation !== vehicleGeneration || !auth.isAuthenticated()) return;
    ui.setVehicleAvailability('No se pudo cargar el catálogo real; el modo local no se activa automáticamente.', 'error');
    setAuthorizationState(authorizationFromHttpStatus(error?.status));
    log.add('error', 'No se pudo cargar el catálogo autorizado', { detail: error?.message ?? 'error' }, 'api');
    updateRemoteReadiness();
  }
}

async function loadAuthorizedVehicles() {
  const generation = ++vehicleGeneration;
  ui.setVehicleAvailability('Consultando vehículos autorizados…', 'muted');
  try {
    const vehicles = await api.getAuthorizedVehicles();
    if (generation !== vehicleGeneration || !auth.isAuthenticated()) return;
    authorizedVehicles = vehicles;
    ui.renderVehicles(authorizedVehicles, 0);
    if (authorizedVehicles.length === 0) {
      await selectAuthorizedVehicle(null);
      return;
    }
    await selectAuthorizedVehicle(authorizedVehicles[0]);
  } catch (error) {
    if (generation !== vehicleGeneration || !auth.isAuthenticated()) return;
    authorizedVehicles = [];
    ui.renderVehicles([], 0);
    ui.setVehicleAvailability('No se pudo consultar la autorización de vehículos.', 'error');
    setAuthorizationState(authorizationFromHttpStatus(error?.status));
    log.add('error', 'No se pudo consultar /me/vehiculos', { detail: error?.message ?? 'error' }, 'api');
    await selectAuthorizedVehicle(null);
  }
}

async function completeLogin(profile) {
  controller.resetPreparation();
  ui.setAuthenticatedView(true);
  requestAnimationFrame(syncVideoStageLayout);
  ui.setAuth(true, profile);
  setAuthorizationState(AUTHORIZATION_STATES.AUTHENTICATED);
  ui.setLoginFeedback('Sesión iniciada. Consultando vehículos autorizados…', 'ok');
  await connectivity.checkOnce();
  await loadAuthorizedVehicles();
  ui.setLoginFeedback('', '');
  updateRemoteReadiness();
}

function isCalibratedBoth() {
  return isCalibrated(calibration, ['LEFT', 'RIGHT']);
}

function updateRemoteReadiness() {
  const transportReady = canUseRemoteCommands({
    authorization: authorizationState,
    authenticated: auth.isAuthenticated(),
    apiOk: connectivity.state.api === STATUS.OK,
    rdsConnected: connectivity.state.rds === STATUS.CONNECTED,
    wssOpen: ws.isOpen(),
    deviceConnected: connectivity.state.device === STATUS.CONNECTED,
    catalogReal: Boolean(remoteCatalog && !remoteCatalog.simulated),
  });
  const remoteDemoReady = canUseRemoteDemo({
    authorization: authorizationState,
    authenticated: auth.isAuthenticated(),
    apiOk: connectivity.state.api === STATUS.OK,
    rdsConnected: connectivity.state.rds === STATUS.CONNECTED,
    wssOpen: ws.isOpen(),
    deviceConnected: connectivity.state.device === STATUS.CONNECTED,
    calibrated: isCalibratedBoth(),
    catalogReal: Boolean(remoteCatalog && !remoteCatalog.simulated),
    blocked: remoteDemoBlocked,
  });
  controller.setRequirements({
    catalogValid: Boolean(remoteCatalog && !remoteCatalog.simulated),
    authorization: authorizationState === AUTHORIZATION_STATES.AUTHORIZED,
    api: connectivity.state.api === STATUS.OK,
    ws: ws.isOpen(),
    rdsConnected: connectivity.state.rds === STATUS.CONNECTED,
    deviceConnected: connectivity.state.device === STATUS.CONNECTED,
    remoteDemoAvailable: remoteDemoReady,
    calibrated: isCalibratedBoth(),
  });
  if (isCalibratedBoth()) controller.autoArm('calibración completada');
  const [hint, status] = armHint();
  ui.setArmHint(hint, status);
  return transportReady;
}

function changeMode(next) {
  if (!Object.values(MODES).includes(next)) return;
  if ((next === MODES.REMOTE_DIAGNOSTIC || next === MODES.REMOTE_DEMO) && !auth.isAuthenticated()) {
    log.add('warn', 'El diagnóstico remoto requiere una cuenta autorizada', null, 'ui');
    document.getElementById('sel-modo').value = mode;
    return;
  }
  if ((next === MODES.REMOTE_COMMANDS || next === MODES.REMOTE_DEMO) && !remoteCatalog) {
    log.add('warn', 'Control real no disponible: primero debe cargarse el catálogo autorizado.', null, 'ui');
    document.getElementById('sel-modo').value = mode;
    ui.setVehicleAvailability('Control real pendiente: catálogo autorizado no disponible.', 'warning');
    return;
  }
  if (next === MODES.REMOTE_DEMO && connectivity.state.device === STATUS.CONNECTED) {
    ui.setVehicleAvailability('Demostración remota bloqueada: primero debe desconectarse el hardware.', 'warning');
    document.getElementById('sel-modo').value = mode;
    return;
  }
  if (next === MODES.REMOTE_DEMO) remoteDemoBlocked = false;
  if (next !== MODES.LOCAL_SIMULATION && remoteCatalog) {
    catalog = remoteCatalog;
    controller.setCatalog(catalog, true);
    ui.renderGestureTable(catalog);
  }
  mode = next;
  controller.setMode(mode);
  setAdapterForMode(mode);
  ui.setMode(mode);
  if (mode === MODES.LOCAL_SIMULATION) {
    ws.disconnect({ silent: true });
    connectivity.stop();
    catalog = createCatalog(simulatedCatalog(currentVehicleId()), { simulated: true });
    controller.setCatalog(catalog, true);
    ui.renderGestureTable(catalog);
    ui.setEntrega('Simulación local');
    connectivity.resetRemote();
  } else {
    connectivity.start();
    void connectivity.checkOnce();
    if (!ws.isOpen() && auth.getAccessToken()) ws.connect(auth.getAccessToken());
    if (mode === MODES.REMOTE_DEMO) ui.setEntrega('Demostración remota — Sin movimiento físico');
  }
  log.add('info', `Modo cambiado a ${mode}`, null, 'ui');
  updateRemoteReadiness();
}

async function iniciarCamara() {
  if (!auth.isAuthenticated()) {
    ui.setLoginFeedback('Inicia sesión antes de abrir la cámara.', 'error');
    return;
  }
  if (!selectedVehicle) {
    ui.setVehicleAvailability('Selecciona un vehículo autorizado antes de abrir la cámara.', 'warning');
    return;
  }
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
    if (mode !== MODES.LOCAL_SIMULATION) updateRemoteReadiness();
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
  controller.setRequirements({ calibrated: isCalibratedBoth() });
  controller.disarm('calibración completada');
  log.add('info', `Calibración ${source}: referencia neutral, escala de palma y orientación`, {
    manosCalibradas: Object.keys(nextCalibration.neutral).filter((key) => nextCalibration.neutral[key]),
  }, 'cv');
  updateRemoteReadiness();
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
fullscreenButton.addEventListener('click', () => {
  void (isCameraFullscreen() ? exitCameraFullscreen() : enterCameraFullscreen());
});
fullscreenExitButton.addEventListener('click', () => { void exitCameraFullscreen(); });
document.getElementById('btn-calibrar').addEventListener('click', calibrar);
document.getElementById('btn-calibrar-reset').addEventListener('click', () => {
  calibration = resetCalibration(calibration);
  autoCalibrationSince = null;
  autoCalibrationAttempted = false;
  controller.abortAll('calibración restablecida', { sendStop: true });
  controller.setRequirements({ calibrated: false });
  controller.blockAutoArm('calibración restablecida');
  ui.setCalibration(calibration, false);
  updateRemoteReadiness();
  log.add('info', 'Calibración eliminada', null, 'ui');
});
document.getElementById('form-parametros').addEventListener('submit', aplicarParametros);
document.getElementById('chk-diagnostico').addEventListener('change', (event) => {
  ui.setDiagnosticEnabled(event.target.checked);
  log.add('info', `Diagnóstico CV ${event.target.checked ? 'activado' : 'desactivado'}`, null, 'ui');
});
document.addEventListener('keydown', (event) => {
  const tag = event.target?.tagName;
  const key = typeof event.key === 'string' ? event.key.toLowerCase() : '';
  if (key !== 'c' || ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
  event.preventDefault();
  calibrar();
});
document.getElementById('sel-modo').addEventListener('change', (event) => changeMode(event.target.value));
document.getElementById('btn-armar').addEventListener('click', () => {
  const ok = controller.arm();
  const [hint, status] = armHint();
  ui.setArmHint(hint, status);
  log.add(ok ? 'info' : 'warn', ok ? 'Control habilitado por acción explícita' : 'No se pudo habilitar el control: requisitos insuficientes', null, 'ui');
});
document.getElementById('btn-desarmar').addEventListener('click', () => {
  controller.disable('control deshabilitado por el usuario');
  const [hint, status] = armHint();
  ui.setArmHint(hint, status);
  log.add('info', 'Control deshabilitado', null, 'ui');
});
document.getElementById('btn-stop').addEventListener('click', () => {
  controller.manualStop();
  log.add('warn', 'DETENER explícito solicitado', null, 'ui');
});
document.getElementById('btn-limpiar-log').addEventListener('click', () => log.clear());
document.getElementById('btn-copiar-diagnostico').addEventListener('click', async () => {
  const text = ui.diagnosticText();
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Portapapeles no disponible');
    await navigator.clipboard.writeText(text);
    log.add('info', 'Diagnóstico sanitizado copiado', null, 'ui');
  } catch (error) {
    log.add('warn', 'No se pudo copiar el diagnóstico sanitizado', { detail: error?.message ?? 'error' }, 'ui');
  }
});
document.addEventListener('keydown', (event) => {
  const tag = event.target?.tagName ?? '';
  if (event.key === 'Escape' && fallbackFullscreen) {
    void exitCameraFullscreen();
    return;
  }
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

document.getElementById('btn-toggle-password').addEventListener('click', () => {
  const visible = document.getElementById('input-password').type === 'text';
  document.getElementById('input-password').type = visible ? 'password' : 'text';
  document.getElementById('btn-toggle-password').textContent = visible ? 'Mostrar' : 'Ocultar';
  document.getElementById('btn-toggle-password').setAttribute('aria-pressed', String(!visible));
});
document.getElementById('form-login').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (loginInFlight) return;
  const email = document.getElementById('input-email').value;
  const password = document.getElementById('input-password').value;
  loginInFlight = true;
  ui.setLoginBusy(true);
  ui.setLoginFeedback('Autenticando…', 'pending');
  try {
    const profile = await auth.login(email, password);
    document.getElementById('input-password').value = '';
    log.add('info', 'Inicio de sesión completado; el control permanece desarmado', null, 'auth');
    await completeLogin(profile ?? auth.profile);
  } catch (error) {
    if (auth.isAuthenticated()) {
      auth.clear();
      returnToLogin(authErrorMessage(error), 'error');
    } else {
      ui.setAuthenticatedView(false);
    }
    ui.setLoginFeedback(authErrorMessage(error), 'error');
    setAuthorizationState(authorizationFromHttpStatus(error?.status));
    log.add('error', 'Inicio de sesión fallido', { detail: error?.message ?? 'error' }, 'auth');
  } finally {
    loginInFlight = false;
    ui.setLoginBusy(false);
  }
});
document.getElementById('btn-logout').addEventListener('click', async () => {
  controller.abortAll('Cierre de sesión', { sendStop: true });
  ws.disconnect({ silent: true });
  cerrarCamara();
  try {
    await auth.logout();
  } catch (error) {
    log.add('warn', 'Sesión local cerrada; el cierre remoto no fue confirmado', { detail: error?.message ?? 'error' }, 'auth');
  } finally {
    returnToLogin('Sesión cerrada.', 'ok');
    log.add('info', 'Sesión cerrada', null, 'auth');
  }
});
document.getElementById('btn-verificar-api').addEventListener('click', async () => {
  await connectivity.checkOnce();
  log.add('info', 'Verificación de API/RDS completada', sanitizeObject(connectivity.state), 'api');
});
document.getElementById('btn-catalogo').addEventListener('click', async () => {
  const vehicleId = currentVehicleId();
  if (!auth.isAuthenticated() || vehicleId <= 0) return;
  try {
    const payload = await api.getCommands(vehicleId);
    remoteCatalog = createCatalog(payload, { simulated: false });
    if (mode !== MODES.LOCAL_SIMULATION) catalog = remoteCatalog;
    controller.setCatalog(mode === MODES.LOCAL_SIMULATION ? catalog : remoteCatalog, true);
    ui.renderGestureTable(mode === MODES.LOCAL_SIMULATION ? catalog : remoteCatalog);
    ui.setRequested(null);
    setAuthorizationState(AUTHORIZATION_STATES.AUTHORIZED);
    log.add('info', `Catálogo remoto cargado: ${remoteCatalog.list().length} comandos permitidos`, null, 'api');
    updateRemoteReadiness();
  } catch (error) {
    setAuthorizationState(authorizationFromHttpStatus(error?.status));
    log.add('error', 'No se pudo cargar el catálogo autorizado', { detail: error?.message ?? 'error' }, 'api');
    updateRemoteReadiness();
  }
});
document.getElementById('btn-wss-conectar').addEventListener('click', () => {
  const token = auth.getAccessToken();
  if (!token || currentVehicleId() <= 0) {
    setAuthorizationState(AUTHORIZATION_STATES.UNVERIFIED, 'requiere sesión');
    log.add('warn', 'Se requiere sesión y vehículo autorizado para abrir WSS', null, 'wss');
    return;
  }
  ws.setVehicle(currentVehicleId());
  ws.connect(token);
  sessions.ws += 1;
  log.add('info', `Intento de conexión WSS #${sessions.ws} (URL autenticada no registrada)`, null, 'wss');
});
document.getElementById('btn-wss-cerrar').addEventListener('click', () => {
  ws.disconnect({ silent: true });
  log.add('info', 'WSS cerrado por el usuario', null, 'wss');
});
document.getElementById('sel-vehiculo').addEventListener('change', async (event) => {
  const vehicleId = Number(event.target.value);
  const vehicle = authorizedVehicles.find((item) => Number(item.id_vehiculo) === vehicleId) ?? null;
  await selectAuthorizedVehicle(vehicle);
});
document.querySelectorAll('[data-tool-dialog]').forEach((button) => {
  button.addEventListener('click', () => {
    const target = document.getElementById(button.dataset.toolDialog);
    if (!target || typeof target.showModal !== 'function') return;
    if (controller.active || controller.state === CONTROL_STATES.PENDING) controller.explicitStop();
    else controller.disarm('herramienta secundaria abierta');
    target.showModal();
    target.querySelector('button, input, select')?.focus?.();
  });
});
document.querySelectorAll('[data-close-dialog]').forEach((button) => {
  button.addEventListener('click', () => button.closest('dialog')?.close('cancel'));
});
log.add('info', 'IoT Vision Lab iniciado en modo local; la cámara no se abre automáticamente', {
  version: PROJECT_CONFIG.expectedApiVersion,
  modo: PROJECT_CONFIG.defaultMode,
}, 'app');
