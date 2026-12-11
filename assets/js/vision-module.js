/**
 * Entry point reusable de Vision Lab.
 *
 * La aplicación independiente conserva su composición actual en app.js. Esta
 * fachada solamente se activa cuando el consumidor la monta explícitamente.
 * En modo integrado toda publicación pasa por el ControlBroker inyectado.
 */

import { CONTROL_STATES, GESTURE_DEFAULTS, MEDIAPIPE, MODES } from './config.js';
import { calibrationHoldReady, captureNeutral, createCalibration, isCalibrated, resetCalibration, setParam } from './calibration.js';
import { classifyFrame } from './gesture-engine.js';
import { CommandController } from './command-controller.js';
import { createCatalog } from './command-catalog.js';
import { CameraController } from './camera.js';
import { CanvasRenderer } from './canvas-renderer.js';
import { HandTracker } from './hand-tracker.js';

const MODES_ALLOWED = new Set(['independent', 'integrated']);

function assertMode(mode) {
  if (!MODES_ALLOWED.has(mode)) throw new TypeError(`Modo de Vision no soportado: ${mode}`);
}

function requireIntegratedServices(services) {
  for (const key of ['sessionContext', 'eventBus', 'controlBroker', 'catalogAdapter', 'modalityManager']) {
    if (!services?.[key]) throw new TypeError(`Vision integrado requiere services.${key}`);
  }
  return services;
}

function catalogFor(adapter, vehicleId) {
  const list = typeof adapter?.list === 'function' ? adapter.list() : [];
  return createCatalog(list.map((item) => ({
    id_comando: item.id_comando ?? item.id,
    codigo: item.codigo ?? item.code,
    nombre: item.nombre ?? item.name,
    activo: item.available !== false,
    id_vehiculo: vehicleId,
  })));
}

function createBrokerAdapter({ controlBroker, sessionContext }) {
  const publish = (command, vehicleId, extra = {}) => controlBroker.publish({
    source: 'VISION',
    vehicleId,
    commandId: command.id_comando,
    code: command.codigo,
    ...extra,
  });
  return {
    sendInitial: async ({ command, vehicleId }) => {
      const result = await publish(command, vehicleId);
      return { ok: result.published === true, id_comando: command.id_comando, codigo: command.codigo,
        entregado: result.delivered, idEjecucion: result.response?.id_ejecucion ?? null };
    },
    sendRenewal: async ({ command, token, vehicleId }) => {
      const result = await controlBroker.renew({ source: 'VISION', vehicleId, commandId: command.id_comando, code: command.codigo }, token);
      return { ok: result.published === true, id_comando: command.id_comando, codigo: command.codigo,
        entregado: result.delivered, idEjecucion: token };
    },
    sendStop: async ({ command, vehicleId }) => {
      const result = await controlBroker.stop({ vehicleId, source: 'VISION', reason: 'DETENER Vision' });
      return { ok: result.published === true, id_comando: command.id_comando, codigo: command.codigo,
        entregado: result.delivered, idEjecucion: null };
    },
    getVehicleId: () => sessionContext.getSelectedVehicleId(),
  };
}

function debugVisionEnabled(options) {
  if (options?.debugVision === true) return true;
  try {
    return new URLSearchParams(globalThis.location?.search ?? '').get('debugVision') === '1';
  } catch {
    return false;
  }
}

function createLocalContainer(documentRef, diagnosticsEnabled = false) {
  const root = documentRef.createElement('section');
  root.className = 'vision-module';
  root.innerHTML = `<div class="vision-module__stage"><video muted playsinline></video><canvas></canvas></div><p data-vision-status>Cámara apagada</p><details data-vision-diagnostics${diagnosticsEnabled ? '' : ' hidden'}><summary>Diagnóstico Vision</summary><pre data-vision-diagnostics-text>Inactivo</pre></details>`;
  return root;
}

function commandLabel(catalog, code, fallback = 'seña') {
  if (code === null || code === undefined) return fallback;
  return catalog?.resolveByCode?.(code)?.nombre ?? `código ${code}`;
}

function stateStatus(snapshot, catalog) {
  const activeCode = snapshot?.active?.code ?? snapshot?.pendingInitial?.code ?? null;
  const label = commandLabel(catalog, activeCode);
  if (snapshot?.runtimeDiagnostics?.wss === 'offline' || /WSS|conectividad/i.test(snapshot?.reason ?? '')) {
    return 'Sin conexión WSS';
  }
  switch (snapshot?.state) {
    case CONTROL_STATES.PENDING: return `Gesto reconocido · publicando ${label}`;
    case CONTROL_STATES.EXECUTING: return `Movimiento publicado · ${label} · ejecución física vía WSS/ESP`;
    case CONTROL_STATES.STOPPING: return 'Deteniendo · confirmación de transporte pendiente';
    case CONTROL_STATES.FAILED: return `Error de control · ${snapshot.reason ?? 'intención cancelada'}`;
    case CONTROL_STATES.CONFIRMING: return `Gesto reconocido · estabilizando ${label}`;
    case CONTROL_STATES.ARMED: return 'Buscando manos · control automático activo';
    case CONTROL_STATES.DISARMED: return 'Cámara activa · esperando reconocimiento';
    default: return snapshot?.reason ?? 'Cámara activa';
  }
}

export function createVisionModule({ mode = 'independent', services = null, independent = {}, options = {} } = {}) {
  assertMode(mode);
  if (mode === 'integrated') requireIntegratedServices(services);
  const automaticActivation = mode === 'integrated' && options.automaticActivation !== false;
  const requireCalibration = options.requireCalibration ?? !automaticActivation;
  const requireDeviceConnected = options.requireDeviceConnected ?? !automaticActivation;
  const diagnosticsEnabled = debugVisionEnabled(options);

  const module = {
    mode,
    mounted: false,
    active: false,
    container: null,
    root: null,
    frameHandle: null,
    tracker: null,
    camera: null,
    renderer: null,
    controller: null,
    eventUnsubscribe: null,
    modalityRegistered: false,
    calibration: createCalibration(),
    catalog: null,
    vehicleId: null,
    generation: 0,
    cameraStopRequiresNeutral: false,
    diagnosticsEnabled,
    lastInterpretation: null,
    async mount(container) {
      if (this.mounted) return this;
      if (!container?.appendChild || !container?.ownerDocument) throw new TypeError('Vision requiere un contenedor DOM del host.');
      this.container = container;
      this.root = createLocalContainer(container.ownerDocument, diagnosticsEnabled);
      container.appendChild(this.root);
      const video = this.root.querySelector('video');
      const canvas = this.root.querySelector('canvas');
      const status = this.root.querySelector('[data-vision-status]');
      this.camera = new CameraController({
        video,
        onError: (message) => this.setStatus(message),
        onTrackEnded: () => this.handleCameraClosed(),
      });
      this.renderer = new CanvasRenderer({ video, canvas });
      this.vehicleId = mode === 'integrated' ? services.sessionContext.getSelectedVehicleId() : Number(independent.vehicleId ?? 1);
      this.catalog = mode === 'integrated' ? catalogFor(services.catalogAdapter, this.vehicleId) : independent.catalog ?? null;
      if (mode === 'integrated' && !this.catalog) throw new Error('Vision integrado requiere catálogo vigente.');
      const adapter = mode === 'integrated' ? createBrokerAdapter(services) : independent.adapter;
      if (mode === 'integrated' && !adapter) throw new Error('Vision integrado requiere el adaptador ControlBroker.');
      this.controller = new CommandController({
        adapter,
        catalog: this.catalog,
        vehicleId: this.vehicleId,
        mode: mode === 'integrated' ? MODES.REMOTE_COMMANDS : (independent.controllerMode ?? MODES.LOCAL_SIMULATION),
        params: options.params ?? GESTURE_DEFAULTS,
        automaticActivation,
        requireCalibration,
        requireDeviceConnected,
        onStateChange: (snapshot) => {
          this.lastState = snapshot;
          this.setStatus(stateStatus(snapshot, this.catalog));
          this.updateDiagnostics();
          options.onStateChange?.(snapshot);
        },
        log: independent.log,
      });
      this.controller.setRequirements({
        catalog: Boolean(this.catalog), catalogValid: Boolean(this.catalog),
        authorization: mode !== 'integrated' || services.sessionContext.isAuthenticated(),
        api: mode !== 'integrated' || true,
        ws: mode !== 'integrated' || services.sessionContext.getConnectivity().wss === 'online',
        deviceConnected: mode !== 'integrated' || services.sessionContext.getConnectivity().device === 'online',
      });
      status.textContent = 'Montado';
      if (mode === 'integrated') {
        this.eventUnsubscribe = services.eventBus.subscribe('*', (event) => this.handleHostEvent(event));
      }
      this.mounted = true;
      return this;
    },
    setStatus(text) { this.root?.querySelector('[data-vision-status]')?.replaceChildren(String(text)); },
    updateDiagnostics() {
      if (!this.diagnosticsEnabled) return;
      const output = this.root?.querySelector('[data-vision-diagnostics-text]');
      if (!output) return;
      const interpretation = this.lastInterpretation;
      const hands = [
        ['LEFT', interpretation?.hands?.left, interpretation?.diagnostic?.hands?.left],
        ['RIGHT', interpretation?.hands?.right, interpretation?.diagnostic?.hands?.right],
      ].filter(([, hand]) => Boolean(hand));
      const handLines = hands.map(([, hand, diagnostic]) => [
        `${hand.handedness ?? 'UNKNOWN'} conf=${hand.handednessScore ?? '—'}`,
        `válida=${hand.valid === true ? 'sí' : 'no'}`,
        `gesto=${hand.gesture ?? '—'}`,
        `orientación=${hand.orientation ?? '—'}`,
        `normalSim=${Number.isFinite(diagnostic?.palmNormalSimilarity) ? diagnostic.palmNormalSimilarity.toFixed(2) : '—'}`,
        `pulgar=${diagnostic?.thumbDirection ?? '—'}/${diagnostic?.thumbVerticalDirection ?? '—'}`,
        `dedos=${['index', 'middle', 'ring', 'pinky'].map((key) => diagnostic?.fingers?.[key]?.status ?? '—').join(',')}`,
        `código=${hand.code ?? '—'}`,
        `rechazo=${diagnostic?.rejectionReason ?? hand.reason ?? '—'}`,
      ].join(' · '));
      const calibratedHands = Object.keys(this.calibration?.neutral ?? {}).filter((key) => this.calibration.neutral[key]);
      const candidate = this.lastState?.candidate?.code ?? '—';
      const publication = this.lastState?.state ?? '—';
      output.textContent = [
        `manos: ${handLines.length ? handLines.join(' | ') : 'ninguna'}`,
        `calibración: ${calibratedHands.length ? calibratedHands.join(',') : 'predeterminada integrada'}`,
        `candidato: ${candidate} · estable=${this.lastState?.stabilizationMs ?? 0} ms`,
        `interpretación: ${interpretation?.name ?? '—'} · código=${interpretation?.code ?? '—'}`,
        `publicación: ${publication} · motivo=${this.lastState?.reason ?? '—'}`,
        `transporte: REST=${this.lastState?.runtimeDiagnostics?.rest ?? '—'} · WSS=${this.lastState?.runtimeDiagnostics?.wss ?? '—'} · entrega=${this.lastState?.runtimeDiagnostics?.delivery ?? '—'}`,
      ].join('\n');
    },
    async activate(input = {}) {
      if (!this.mounted) throw new Error('Vision debe montarse antes de activarse.');
      if (this.active) return this;
      if (mode === 'integrated' && input?.fromManager !== true) await services.modalityManager.activate('VISION', { requestedBy: this });
      if (this.active) return this;
      this.controller.resetPreparation();
      this.cameraStopRequiresNeutral = false;
      this.active = true;
      this.setStatus('Cámara apagada · pulsa Activar cámara');
      return this;
    },
    async startCamera() {
      if (!this.active) throw new Error('Vision no está activo.');
      if (this.tracker || this.camera?.active) return;
      try {
        await this.camera.start();
        const base = new URL('./', import.meta.url);
        this.tracker = await HandTracker.create({
          bundleUrl: options.bundleUrl ?? new URL('./vendor/vision_bundle.mjs', base).href,
          wasmFileset: options.wasmFileset ?? { wasmLoaderPath: new URL('../../wasm/vision_wasm_internal.js', base).href },
          modelAssetPath: options.modelAssetPath ?? new URL('../../models/hand_landmarker.task', base).href,
        });
        if (automaticActivation) {
          this.controller.resetPreparation();
          this.controller.autoArm('cámara y MediaPipe listos', { awaitNeutral: this.cameraStopRequiresNeutral });
          this.cameraStopRequiresNeutral = false;
        }
        this.loop();
        this.setStatus('Buscando manos');
      } catch (error) {
        this.stopCamera({ notifyController: false });
        this.controller?.abortAll?.('Error de cámara o reconocimiento', { sendStop: true });
        this.setStatus(`Error de cámara o reconocimiento · ${error?.message ?? 'inicio fallido'}`);
        throw error;
      }
    },
    stopCamera({ notifyController = true } = {}) {
      if (this.frameHandle !== null) cancelAnimationFrame(this.frameHandle);
      this.frameHandle = null;
      this.tracker?.close(); this.tracker = null;
      this.camera?.stop(); this.renderer?.clear();
      if (notifyController) {
        this.cameraStopRequiresNeutral = true;
        this.controller?.onCameraClosed?.();
      }
      if (this.active) this.setStatus('Cámara apagada');
    },
    handleCameraClosed() {
      this.stopCamera({ notifyController: false });
      this.cameraStopRequiresNeutral = true;
      this.controller?.onCameraClosed?.();
      this.setStatus('Cámara cerrada · control detenido');
    },
    loop() {
      if (!this.active || !this.tracker || !this.camera?.active) return;
      this.frameHandle = requestAnimationFrame(() => this.loop());
      try {
        const now = performance.now();
        const result = this.tracker.detect(this.root.querySelector('video'), now);
        if (!result) return;
        const interpretation = classifyFrame({ hands: result.hands, calibration: this.calibration, previous: this.previousInterpretation?.nextPrevious ?? null });
        this.lastInterpretation = interpretation;
        this.previousInterpretation = interpretation;
        this.controller.onInterpretation(interpretation, now);
        this.updateDiagnostics();
        this.renderer.draw({ hands: result.hands, interpretation, mirrored: true });
        const hasValidHand = [interpretation.hands?.left, interpretation.hands?.right].some((hand) => hand?.valid === true);
        const transportState = [CONTROL_STATES.PENDING, CONTROL_STATES.EXECUTING, CONTROL_STATES.STOPPING, CONTROL_STATES.FAILED]
          .includes(this.lastState?.state);
        if (transportState) {
          this.setStatus(stateStatus(this.lastState, this.catalog));
        } else if (interpretation.code !== null && interpretation.code !== 0) {
          this.setStatus(`Gesto reconocido · ${interpretation.name ?? commandLabel(this.catalog, interpretation.code)} · código ${interpretation.code}`);
        } else if (hasValidHand) {
          this.setStatus('Mano detectada · esperando seña válida');
        } else {
          this.setStatus('Buscando manos');
        }
        options.onInterpretation?.(interpretation, result);
      } catch (error) {
        this.frameHandle = null;
        this.stopCamera({ notifyController: false });
        this.cameraStopRequiresNeutral = true;
        this.controller?.abortAll?.('Error de reconocimiento', { sendStop: true });
        this.setStatus(`Error de reconocimiento · ${error?.message ?? 'inferencia fallida'}`);
        options.onError?.(error);
      }
    },
    calibrate(handedness, landmarks, worldLandmarks = null) {
      this.calibration = captureNeutral(this.calibration, handedness, landmarks, worldLandmarks);
      this.controller?.setRequirements({ calibrated: isCalibrated(this.calibration, ['LEFT', 'RIGHT']) });
      return this.calibration;
    },
    calibrationReady(now = performance.now()) {
      return calibrationHoldReady(this.calibration.calibratedAt, now, this.calibration.params.stableMs);
    },
    setCalibrationParam(key, value) { this.calibration = setParam(this.calibration, key, value); this.controller?.setParams(this.calibration.params ?? this.calibration); return this.calibration; },
    resetCalibration() { this.calibration = resetCalibration(this.calibration); this.controller?.setRequirements({ calibrated: false }); return this.calibration; },
    publishIntent(input) {
      if (mode !== 'integrated') throw new Error('publishIntent solo está disponible en modo integrado.');
      const vehicleId = Number(input.vehicleId ?? services.sessionContext.getSelectedVehicleId());
      return services.controlBroker.publish({ source: 'VISION', ...input, vehicleId });
    },
    handleHostEvent(event) {
      if (!event) return;
      const eventName = event.event ?? event.type ?? event.payload?.type;
      if (eventName === 'connectivity_changed') {
        const state = event.payload?.payload ?? event.payload ?? {};
        this.controller?.setRequirements({ ws: state.state === 'online', deviceConnected: services.sessionContext.getConnectivity().device === 'online' });
        if (state.state === 'disconnected') this.controller?.onWsError?.();
      }
      if (['logout', 'invalidated', 'vehicle_changed'].includes(eventName)) {
        void this.deactivate(`Host: ${eventName}`).catch(() => {});
      }
      const payload = event.payload;
      if (!automaticActivation && (payload?.event === 'device_connected' || payload?.event === 'device_ready')) this.controller?.setDeviceConnected(true);
      if (!automaticActivation && payload?.event === 'device_disconnected') this.controller?.setDeviceConnected(false);
    },
    async deactivate(input = 'Vision desactivado') {
      const reason = typeof input === 'object' ? input.reason ?? 'Vision desactivado' : input;
      if (mode === 'integrated' && input?.fromManager !== true) {
        await services.modalityManager.deactivate('VISION', reason);
        if (!this.active) return;
      }
      if (!this.active) return;
      this.generation += 1; this.stopCamera({ notifyController: false }); this.controller?.disable(reason);
      this.active = false; this.setStatus('Desactivado');
    },
    async dispose() {
      if (this.active) await this.deactivate('Vision liberado');
      this.eventUnsubscribe?.(); this.eventUnsubscribe = null;
      this.controller?.dispose?.(); this.stopCamera();
      if (this.root?.parentNode) this.root.parentNode.removeChild(this.root);
      this.root = null; this.container = null; this.mounted = false;
    },
  };
  return module;
}

export const createVisionModuleEntry = createVisionModule;
