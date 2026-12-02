/**
 * Máquina de estados y arbitraje seguro. Sin DOM, sin red directa.
 * Todas las operaciones de red se delegan en un adaptador inyectado.
 * Las respuestas tardías se descartan mediante `generation`.
 */

import { CONTROL_STATES, GESTURE_DEFAULTS, PROJECT_CONFIG, MODES } from './config.js';
import { assertUsableCommand } from './command-catalog.js';

function isStringToken(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 128;
}

function isNeutralAfterEnable(interpretation) {
  if (!interpretation || interpretation.ambiguous || interpretation.conflict || interpretation.bothFists) return false;
  if (interpretation.reason === 'No hay gesto válido: DETENER') return true;
  return ![interpretation.hands?.left, interpretation.hands?.right]
    .some((hand) => hand?.valid === true);
}

export class CommandController {
  constructor(options = {}) {
    this.clock = options.clock ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
    this.schedule = options.schedule ?? ((fn, ms) => setTimeout(fn, ms));
    this.cancelSchedule = options.cancelSchedule ?? ((id) => clearTimeout(id));
    this.adapter = options.adapter ?? null;
    this.log = options.log ?? { add() {} };
    this.onStateChange = options.onStateChange ?? (() => {});
    this.vehicleId = Number(options.vehicleId ?? 1);
    this.mode = options.mode ?? MODES.LOCAL_SIMULATION;
    this.params = { ...GESTURE_DEFAULTS, ...(options.params ?? {}) };
    this.catalog = options.catalog ?? null;

    this.state = CONTROL_STATES.DISARMED;
    this.armed = false;
    this.generation = 0;
    this.candidate = null;
    this.active = null;
    this.renewalTimer = null;
    this.stopPending = false;
    this.awaitAck = options.awaitAck ?? null;
    this.getAckCursor = options.getAckCursor ?? (() => 0);
    this.ackTimeoutMs = Number(options.ackTimeoutMs ?? 0);
    this.manualDisabled = false;
    this.autoArmConsumed = false;
    this.awaitNeutral = false;
    this.lastStopGeneration = -1;
    this.lastObservationAt = this.clock();
    this.lastFrameAt = this.clock();
    this.lastResultHadHands = false;
    this.lastInferenceIntervalMs = null;
    this.inferenceFps = null;
    this.slowInferenceReportedAt = null;
    this.lastWsEvent = null;
    this.runtimeDiagnostics = {
      rest: '—',
      wss: '—',
      delivery: '—',
      ack: '—',
    };
    this.transitionSequence = 0;
    this.transitionLog = [];
    this.lastDisable = null;
    this.lastEmittedSnapshot = null;
    this.pendingStopContext = null;
    this.stabilizationMs = 0;
    this.stabilizationReason = 'Sin candidato';
    this.deviceConnected = options.deviceConnected ?? false;
    this.requirements = {
      catalog: false,
      catalogValid: false,
      authorization: false,
      api: false,
      ws: false,
      deviceConnected: false,
      calibrated: false,
    };
    this.closed = false;
    this.emitState('init');
  }

  emitState(reason) {
    const previous = this.lastEmittedSnapshot;
    const snapshot = {
      state: this.state,
      armed: this.armed,
      manualDisabled: this.manualDisabled,
      awaitNeutral: this.awaitNeutral,
      candidate: this.candidate ? { code: this.candidate.code, since: this.candidate.since } : null,
      active: this.active ? { code: this.active.command.codigo, renewable: Boolean(this.active.token) } : null,
      stabilizationMs: this.stabilizationMs,
      stabilizationReason: this.stabilizationReason,
      reason,
      vehicleId: this.vehicleId,
      mode: this.mode,
      at: this.clock(),
      lastDisable: this.lastDisable ? { ...this.lastDisable } : null,
      transitionLog: this.transitionLog.map((entry) => ({ ...entry })),
      frameAgeMs: Math.max(0, this.clock() - this.lastFrameAt),
      inferenceFps: this.inferenceFps,
      lastInferenceIntervalMs: this.lastInferenceIntervalMs,
      runtimeDiagnostics: { ...this.runtimeDiagnostics },
    };
    if (previous && previous.armed !== snapshot.armed) {
      this.recordEnableTransition({
        previous,
        next: snapshot,
        reason,
        origin: 'controller',
        commandCode: this.pendingStopContext?.commandCode ?? this.active?.command?.codigo ?? null,
        stopType: this.pendingStopContext?.stopType ?? 'none',
      });
      snapshot.lastDisable = this.lastDisable ? { ...this.lastDisable } : null;
      snapshot.transitionLog = this.transitionLog.map((entry) => ({ ...entry }));
    }
    this.lastEmittedSnapshot = snapshot;
    this.onStateChange(snapshot);
  }

  setState(next, reason) {
    if (this.state === next) {
      this.emitState(reason);
      return;
    }
    this.state = next;
    this.emitState(reason);
  }

  setRuntimeDiagnostics(patch = {}) {
    this.runtimeDiagnostics = { ...this.runtimeDiagnostics, ...patch };
    this.emitState('diagnóstico de transporte');
  }

  recordEnableTransition({ previous, next, reason, origin, commandCode, stopType }) {
    const entry = {
      at: new Date().toISOString(),
      previousState: previous.state,
      nextState: next.state,
      previousArmed: Boolean(previous.armed),
      nextArmed: Boolean(next.armed),
      reason: String(reason ?? 'motivo no especificado'),
      origin: String(origin ?? 'controller'),
      commandCode: Number.isInteger(commandCode) ? commandCode : null,
      stopType: String(stopType ?? 'none'),
      rest: this.runtimeDiagnostics.rest,
      wss: this.runtimeDiagnostics.wss,
      delivery: this.runtimeDiagnostics.delivery,
      ack: this.runtimeDiagnostics.ack,
      correlationId: `ctl-${++this.transitionSequence}`,
      frameAgeMs: Math.round(Math.max(0, this.clock() - this.lastFrameAt)),
      inferenceFps: Number.isFinite(this.inferenceFps) ? Number(this.inferenceFps.toFixed(2)) : null,
    };
    this.transitionLog.push(Object.freeze(entry));
    while (this.transitionLog.length > 80) this.transitionLog.shift();
    if (!entry.nextArmed) this.lastDisable = entry;
  }

  logEvent(level, message, details) {
    this.log.add(level, message, details, 'controller');
  }

  setMode(mode) {
    if (!Object.values(MODES).includes(mode)) throw new TypeError('Modo desconocido');
    if (mode !== this.mode) this.abortAll(`Cambio de modo a ${mode}`, { sendStop: true });
    this.mode = mode;
    this.emitState('mode');
  }

  setCatalog(catalog, valid = true) {
    this.catalog = catalog;
    this.requirements.catalog = Boolean(catalog);
    this.requirements.catalogValid = Boolean(valid && catalog);
    if (!valid) this.abortAll('Catálogo inválido', { sendStop: true });
  }

  setParams(params) {
    this.params = { ...this.params, ...params };
    this.abortAll('Parámetros de calibración modificados', { sendStop: true });
  }

  setVehicle(vehicleId) {
    const next = Number(vehicleId);
    if (next !== this.vehicleId) {
      this.vehicleId = next;
      this.abortAll('Cambio de vehículo', { sendStop: true });
    }
  }

  setDeviceConnected(value) {
    const next = Boolean(value);
    this.requirements.deviceConnected = next;
    if (this.deviceConnected && !next) {
      this.abortAll('Dispositivo desconectado', { sendStop: true });
    }
    this.deviceConnected = next;
  }

  setRequirements(patch) {
    Object.assign(this.requirements, patch);
  }

  canArm() {
    if (this.mode === MODES.REMOTE_DIAGNOSTIC) return false;
    const base = ['catalogValid', 'calibrated'];
    if (this.mode === MODES.REMOTE_COMMANDS) {
      return [...base, 'authorization', 'api', 'ws', 'deviceConnected']
        .every((key) => this.requirements[key] === true);
    }
    return base.every((key) => this.requirements[key] === true);
  }

  /** Habilitación explícita; exige una postura neutral antes del primer gesto. */
  arm() {
    if (this.state === CONTROL_STATES.CALIBRATING) return false;
    this.manualDisabled = false;
    if (!this.canArm()) {
      this.logEvent('warn', 'Armado denegado: requisitos no satisfechos', { ...this.requirements });
      return false;
    }
    this.autoArmConsumed = true;
    this.armed = true;
    this.awaitNeutral = false;
    this.candidate = null;
    this.lastObservationAt = this.clock();
    this.setState(CONTROL_STATES.ARMED, 'arm');
    this.logEvent('info', 'Control habilitado explícitamente');
    return true;
  }

  /** Habilitación automática única al completar la preparación autorizada. */
  autoArm(reason = 'calibración completada') {
    if (this.autoArmConsumed || this.manualDisabled || this.armed || !this.canArm()) return false;
    this.autoArmConsumed = true;
    this.armed = true;
    this.awaitNeutral = true;
    this.candidate = null;
    this.lastObservationAt = this.clock();
    this.setState(CONTROL_STATES.ARMED, `auto: ${reason}`);
    this.logEvent('info', 'Control habilitado automáticamente; espera postura neutral', { reason });
    return true;
  }

  /** Bloquea el autoarmado posterior a una deshabilitación o pérdida de calibración. */
  blockAutoArm(reason = 'control bloqueado') {
    this.autoArmConsumed = true;
    this.manualDisabled = true;
    this.awaitNeutral = false;
    this.logEvent('warn', `Autoarmado bloqueado: ${reason}`);
  }

  /** Inicia una preparación nueva después de una sesión autorizada nueva. */
  resetPreparation() {
    this.autoArmConsumed = false;
    this.manualDisabled = false;
    this.awaitNeutral = false;
  }

  disarm(reason = 'desarmado explícito') {
    this.armed = false;
    this.awaitNeutral = false;
    this.candidate = null;
    this.setState(CONTROL_STATES.DISARMED, reason);
  }

  /** Deshabilitación voluntaria persistente; no se revierte con nuevos fotogramas. */
  disable(reason = 'control deshabilitado por el usuario') {
    this.manualDisabled = true;
    this.autoArmConsumed = true;
    this.abortAll(reason, { sendStop: true, stopType: 'manual' });
  }

  clearRenewal() {
    if (this.renewalTimer !== null) {
      this.cancelSchedule(this.renewalTimer);
      this.renewalTimer = null;
    }
  }

  clearCandidate() {
    this.candidate = null;
  }

  /** Llamado con la interpretación del motor de gestos (datos puros). */
  onInterpretation(interpretation, now = this.clock()) {
    if (this.closed) return;
    if (Number.isFinite(this.lastFrameAt) && now > this.lastFrameAt) {
      this.lastInferenceIntervalMs = now - this.lastFrameAt;
      this.inferenceFps = this.lastInferenceIntervalMs > 0 ? 1000 / this.lastInferenceIntervalMs : null;
    }
    this.lastFrameAt = now;
    const handsValid = interpretation?.hands
      ? [interpretation.hands.left, interpretation.hands.right].some((h) => h?.valid === true)
      : false;
    this.lastResultHadHands = handsValid;
    if (handsValid) this.slowInferenceReportedAt = null;
    if (handsValid) this.lastObservationAt = now;
    if (interpretation?.stop || interpretation?.ambiguous || interpretation?.conflict) {
      if (this.awaitNeutral && isNeutralAfterEnable(interpretation)) {
        this.awaitNeutral = false;
        this.stabilizationReason = 'Neutral posterior a la habilitación';
        this.setState(CONTROL_STATES.ARMED, 'neutral posterior a la habilitación');
        return;
      }
      this.immediateStop(interpretation?.reason ?? 'STOP por gesto', { sendStop: true, keepArmed: this.armed });
      return;
    }

    if (this.stopPending) return;

    if (this.awaitNeutral) {
      this.stabilizationReason = 'Espera postura neutral o ausencia de manos';
      this.emitState('neutral pendiente');
      return;
    }

    if (!this.armed) {
      this.clearCandidate();
      this.stabilizationMs = 0;
      this.stabilizationReason = 'Control desarmado';
      return;
    }

    const code = interpretation?.code ?? null;
    if (code === null) {
      if (this.candidate) {
        this.stabilizationMs = Math.max(0, now - this.candidate.since);
        this.stabilizationReason = 'Reinicio: gesto perdido o neutral';
      } else {
        this.stabilizationReason = 'Sin candidato';
      }
      this.clearCandidate();
      if (this.active) {
        this.cancelActive('Gesto perdido o neutral', { sendStop: true, keepArmed: true });
      } else if (this.state === CONTROL_STATES.CONFIRMING) {
        this.setState(CONTROL_STATES.ARMED, 'candidato cancelado');
      }
      return;
    }

    if (this.active && this.active.command.codigo !== code) {
      this.cancelActive(`Cambio de comando ${this.active.command.codigo} → ${code}`, { sendStop: true, keepArmed: true });
      return;
    }
    if (this.active) return; // Un único comando activo; no se encolan movimientos.

    if (!this.candidate || this.candidate.code !== code) {
      this.candidate = { code, since: now };
      this.stabilizationMs = 0;
      this.stabilizationReason = 'Candidato nuevo';
      this.setState(CONTROL_STATES.CONFIRMING, 'nuevo candidato');
      return;
    }
    this.stabilizationMs = Math.max(0, now - this.candidate.since);
    this.stabilizationReason = 'Estabilización en curso';
    this.emitState('estabilización');
    if (this.stabilizationMs >= this.params.stableMs) {
      this.stabilizationReason = 'Gesto confirmado';
      this.candidate = null;
      this.startCommand(code);
    }
  }

  resolveCommand(code) {
    if (!this.catalog?.resolveByCode) throw new Error('Catálogo no disponible');
    const command = assertUsableCommand(this.catalog.resolveByCode(code), this.vehicleId, {
      simulated: this.mode === MODES.LOCAL_SIMULATION,
    });
    if (command.codigo === 0) throw new Error('DETENER se resuelve por separado');
    return command;
  }

  async startCommand(code) {
    if (!this.armed || this.mode === MODES.REMOTE_DIAGNOSTIC || !this.adapter?.sendInitial) {
      this.logEvent('warn', 'Comando confirmado sin canal autorizado; no se envía');
      return false;
    }
    let command;
    try {
      command = this.resolveCommand(code);
    } catch (error) {
      this.logEvent('error', 'Comando no resoluble desde el catálogo', { detail: error.message });
      this.setState(CONTROL_STATES.FAILED, 'catálogo');
      this.disarm('catálogo inválido');
      return false;
    }
    const generation = ++this.generation;
    this.setState(CONTROL_STATES.PENDING, `solicitud ${command.nombre}`);
    this.logEvent('info', `Solicitud inicial ${command.nombre}`, { code: command.codigo });
    let response;
    try {
      response = await this.adapter.sendInitial({
        command,
        vehicleId: this.vehicleId,
        generation,
        mode: this.mode,
      });
    } catch (error) {
      if (generation !== this.generation) return false;
      this.logEvent('error', 'Error HTTP en solicitud inicial', { detail: error?.message ?? 'error' });
      this.setState(CONTROL_STATES.FAILED, 'http');
      this.disarm('error HTTP');
      return false;
    }
    if (generation !== this.generation || !this.armed) {
      this.logEvent('info', 'Respuesta tardía descartada', { generation });
      return false;
    }
    if (!response || response.ok !== true || Number(response.id_comando) !== Number(command.id_comando)) {
      this.logEvent('error', 'Respuesta inicial rechazada', { entregado: response?.entregado ?? null });
      this.setState(CONTROL_STATES.FAILED, 'respuesta');
      this.disarm('respuesta inválida');
      return false;
    }
    const token = isStringToken(response.idEjecucion) ? response.idEjecucion : null;
    this.active = {
      command,
      generation,
      token,
      renewable: Boolean(token) && this.mode === MODES.REMOTE_COMMANDS,
      startedAt: this.clock(),
    };
    this.setState(CONTROL_STATES.EXECUTING, `aceptado ${command.nombre}`);
    this.logEvent('info', `Comando ${command.nombre} aceptado`, {
      entregado: response.entregado ?? null,
      renovable: this.active.renewable,
    });
    if (this.active.renewable) this.scheduleRenewal();
    return true;
  }

  scheduleRenewal() {
    this.clearRenewal();
    this.renewalTimer = this.schedule(() => {
      this.renewalTimer = null;
      void this.renew();
    }, this.params.manualRenewalMs ?? PROJECT_CONFIG.manualRenewalMs);
  }

  async renew() {
    const active = this.active;
    if (!active || !active.token || !this.armed || this.closed) return;
    const generation = active.generation;
    let response;
    try {
      // Renovación secuencial: esta función solo se agenda cuando la anterior terminó.
      response = await this.adapter.sendRenewal({
        command: active.command,
        token: active.token,
        vehicleId: this.vehicleId,
        generation,
      });
    } catch (error) {
      if (generation !== this.generation) return;
      this.logEvent('error', 'Error en renovación', { detail: error?.message ?? 'error' });
      this.cancelActive('error en renovación', { sendStop: true, keepArmed: false });
      return;
    }
    if (generation !== this.generation || this.active !== active) return;
    if (!response || response.ok !== true) {
      this.logEvent('warn', 'Renovación rechazada: se cancela la ejecución');
      this.cancelActive('renovación rechazada', { sendStop: true });
      return;
    }
    this.scheduleRenewal();
  }

  cancelActive(reason, { sendStop = true, keepArmed = false } = {}) {
    if (!this.active) {
      this.clearRenewal();
      return;
    }
    const previous = this.active;
    this.active = null;
    this.clearRenewal();
    this.generation += 1;
    this.logEvent('info', `Ejecución cancelada: ${reason}`, { code: previous.command.codigo });
    if (sendStop) {
      this.pendingStopContext = {
        commandCode: previous.command.codigo,
        stopType: keepArmed ? 'gestural' : 'critical',
      };
      void this.sendStopInternal(reason, false, { keepArmed, stopType: keepArmed ? 'gestural' : 'critical' });
    }
    else if (keepArmed) this.setState(CONTROL_STATES.ARMED, reason);
    else this.disarm(reason);
  }

  /** DETENER inmediato; la parada gestual/manual no desarma por sí sola. */
  immediateStop(reason, { explicit = false, keepArmed = false } = {}) {
    if (this.stopPending) return false;
    if (!explicit && this.lastStopGeneration === this.generation && !this.active) return false;
    this.generation += 1;
    this.lastStopGeneration = this.generation;
    this.clearRenewal();
    this.clearCandidate();
    const hadWork = explicit || Boolean(this.active) || this.state === CONTROL_STATES.PENDING;
    const commandCode = this.active?.command?.codigo ?? this.candidate?.code ?? null;
    this.active = null;
    if (!hadWork && !explicit) {
      if (keepArmed) {
        this.armed = true;
        this.setState(CONTROL_STATES.ARMED, reason);
      } else this.disarm(reason);
      return false;
    }
    this.pendingStopContext = {
      commandCode,
      stopType: explicit ? 'manual' : 'gestural',
    };
    void this.sendStopInternal(reason, explicit, { keepArmed, stopType: explicit ? 'manual' : 'gestural' });
    return true;
  }

  async sendStopInternal(reason, explicit, { keepArmed = false, stopType = 'critical' } = {}) {
    if (this.stopPending) return false;
    this.stopPending = true;
    this.setState(CONTROL_STATES.STOPPING, reason);
    const generation = this.generation;
    const stopRequestedAt = Date.now();
    const stopAckCursor = Number(this.getAckCursor?.() ?? 0);
    let stopCommand = null;
    let safeToRemainArmed = Boolean(keepArmed);
    try {
      stopCommand = this.catalog?.resolveByCode?.(0) ?? null;
      if (!stopCommand) throw new Error('DETENER no disponible en el catálogo');
      if (!this.adapter?.sendStop) throw new Error('Transporte de DETENER no disponible');
      const response = await this.adapter.sendStop({ command: stopCommand, vehicleId: this.vehicleId, generation, explicit, reason });
      if (!response || response.ok !== true) throw new Error('DETENER no fue aceptado por el transporte');
      if (safeToRemainArmed && this.mode === MODES.REMOTE_COMMANDS && typeof this.awaitAck === 'function') {
        const acknowledged = await this.awaitAck({
          command: stopCommand,
          vehicleId: this.vehicleId,
          generation,
          reason,
          timeoutMs: this.ackTimeoutMs,
          afterAt: stopRequestedAt,
          afterSequence: stopAckCursor,
          commandCode: stopCommand.codigo,
        });
        if (!acknowledged) throw new Error('ACK de DETENER no recibido dentro del plazo');
      }
    } catch (error) {
      this.logEvent('error', 'No se pudo solicitar DETENER', { detail: error?.message ?? 'error' });
      safeToRemainArmed = false;
    } finally {
      if (generation === this.generation) {
        this.stopPending = false;
        this.armed = safeToRemainArmed;
        this.setState(safeToRemainArmed ? CONTROL_STATES.ARMED : CONTROL_STATES.DISARMED,
          safeToRemainArmed ? `detenido: ${reason}` : `stop: ${reason}`);
      }
      if (generation === this.generation) this.pendingStopContext = null;
    }
    return true;
  }

  /** El botón DETENER explícito conserva prioridad aunque no haya seguimiento. */
  explicitStop() {
    return this.manualStop();
  }

  /** DETENER manual de seguridad: detiene y deshabilita el control. */
  manualStop() {
    this.disable('DETENER explícito (botón/teclado)');
    return true;
  }

  /** Supervisión temporal independiente del flujo de inferencia. */
  onSupervisionTick(now = this.clock()) {
    if (this.closed) return;
    if (now - this.lastFrameAt > Math.max(this.params.trackingLostMs * 4, 1000)) {
      this.logEvent('warn', 'Inferencia detenida o fotogramas obsoletos');
      if (this.active || this.candidate) this.cancelActive('inferencia detenida', { sendStop: true });
      this.disarm('inferencia detenida');
      return;
    }
    if (now - this.lastObservationAt > this.params.trackingLostMs && !this.lastResultHadHands) {
      if (this.active || this.candidate) {
        this.immediateStop('Pérdida de seguimiento persistente', { sendStop: true, keepArmed: true });
      } else if (this.state === CONTROL_STATES.CONFIRMING) {
        this.setState(CONTROL_STATES.ARMED, 'seguimiento perdido');
      }
    } else if (now - this.lastObservationAt > this.params.trackingLostMs
      && this.lastResultHadHands
      && this.slowInferenceReportedAt !== this.lastFrameAt) {
      this.slowInferenceReportedAt = this.lastFrameAt;
      this.logEvent('warn', 'Inferencia lenta pero funcional; no se clasifica como pérdida de seguimiento', {
        frameAgeMs: Math.round(now - this.lastFrameAt),
        inferenceFps: Number.isFinite(this.inferenceFps) ? Number(this.inferenceFps.toFixed(2)) : null,
      });
    }
  }

  onHttpError(status) {
    this.abortAll(`Error HTTP ${status}`, { sendStop: true });
  }

  onWsError() {
    this.abortAll('Error WSS', { sendStop: true });
  }

  onSessionExpired() {
    this.abortAll('Sesión expirada', { sendStop: true });
  }

  onCatalogInvalid() {
    this.abortAll('Catálogo inválido', { sendStop: true });
  }

  onVisibilityHidden() {
    this.abortAll('Página oculta', { sendStop: true });
  }

  onCameraClosed() {
    this.abortAll('Cámara cerrada o track finalizado', { sendStop: true });
  }

  onDeviceDetected() {
    this.abortAll('Dispositivo físico detectado durante la prueba', { sendStop: true });
  }

  onWsEvent(event) {
    this.lastWsEvent = event;
    if (event?.event === 'device_connected' || event?.event === 'device_ready') {
      this.setDeviceConnected(true);
      // In real-control mode the ESP8266 is an expected prerequisite.
      // Diagnostic mode remains deliberately hardware-free.
      if (this.mode === MODES.REMOTE_DIAGNOSTIC) this.onDeviceDetected();
    } else if (event?.event === 'device_disconnected'
      || (event?.event === 'estado_actual' && event.device_conectado === false)) {
      this.setDeviceConnected(false);
    }
  }

  /** Cancela todo, desarma y solicita DETENER si existía trabajo remoto. */
  abortAll(reason, { sendStop = true, stopType = 'critical' } = {}) {
    this.clearRenewal();
    this.clearCandidate();
    const hadWork = Boolean(this.active) || this.state === CONTROL_STATES.PENDING;
    const commandCode = this.active?.command?.codigo ?? this.candidate?.code ?? null;
    this.active = null;
    this.generation += 1;
    this.armed = false;
    this.awaitNeutral = false;
    this.pendingStopContext = { commandCode, stopType };
    if (hadWork && sendStop) {
      void this.sendStopInternal(reason, false, { stopType });
    } else {
      this.setState(CONTROL_STATES.DISARMED, reason);
      this.pendingStopContext = null;
    }
    this.logEvent('warn', `Operación abortada: ${reason}`);
  }

  dispose() {
    this.closed = true;
    this.clearRenewal();
    this.generation += 1;
    this.active = null;
    this.candidate = null;
    this.armed = false;
    this.setState(CONTROL_STATES.DISARMED, 'dispose');
  }
}
