/**
 * Cliente WebSocket nativo del navegador. Sesión de navegador, nunca de dispositivo.
 * Contratos verificados en docs/contratos-wss.md.
 */

import { LIMITS, PROJECT_CONFIG, vehicleWsPath } from './config.js';
import { isRecord, redact } from './event-log.js';


export const KNOWN_EVENTS = Object.freeze([
  'estado_actual', 'nuevo_movimiento', 'device_connected', 'device_disconnected',
  'device_ready', 'estado_ack', 'telemetria_dispositivo', 'error',
  'auto_stop', 'demo_stop', 'demo_remota_comando', 'handshake_ack',
]);

function parseBoolean(value) {
  if (value === true || value === 'true' || value === 1 || value === '1') return true;
  if (value === false || value === 'false' || value === 0 || value === '0') return false;
  return null;
}

function integerNumber(value, { min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) return null;
  } else if (typeof value === 'string') {
    const text = value.trim();
    if (!/^-?\d+$/.test(text)) return null;
    value = Number(text);
    if (!Number.isSafeInteger(value)) return null;
  } else {
    return null;
  }
  return value >= min && value <= max ? value : null;
}

function positiveNumber(value) {
  return integerNumber(value, { min: 1 });
}

/** Normaliza el ACK del firmware sin conservar datos sensibles ni asumir tipos JSON. */
export function normalizeAckPayload(payload) {
  if (!isRecord(payload) || payload.event !== 'estado_ack') {
    return { accepted: false, reason: 'evento_no_es_estado_ack' };
  }
  const hasRegistro = Object.prototype.hasOwnProperty.call(payload, 'registro');
  const registro = isRecord(payload.registro) ? payload.registro : null;
  const nested = Boolean(registro);
  const source = registro ?? payload;
  const vehicleId = positiveNumber(payload.id_vehiculo);
  const commandId = positiveNumber(source.id_comando);
  const code = integerNumber(source.codigo, { min: 0, max: 13 });
  const valid = parseBoolean(payload.valido ?? source.valido);
  const state = typeof source.estado === 'string'
    ? source.estado.trim().toUpperCase() : null;
  const session = positiveNumber(source.sesion);
  const sequence = positiveNumber(source.secuencia);
  const acceptedState = state !== null && ['ACEPTADO', 'ACCEPTED', 'OK'].includes(state);
  let reason = 'aceptado';
  if (vehicleId === null) reason = 'vehiculo_invalido';
  else if (hasRegistro && !nested) reason = 'registro_invalido';
  else if (valid === false) reason = 'valido_false';
  else if (valid !== true) reason = 'valido_ausente_o_invalido';
  else if (state === null) reason = 'estado_ausente';
  else if (!acceptedState) reason = `estado_${state.toLowerCase()}`;
  else if (code === null) reason = 'codigo_ausente_o_invalido';
  else if (session === null) reason = 'sesion_ausente_o_invalida';
  else if (sequence === null) reason = 'secuencia_ausente_o_invalida';
  const accepted = reason === 'aceptado';
  return {
    accepted,
    messageValid: accepted,
    deviceAccepted: accepted,
    stopEligible: accepted && code === 0,
    reason,
    vehicleId,
    commandId,
    code,
    valid,
    state,
    session,
    sequence,
    nested,
  };
}

export function buildWsUrl({ baseUrl = PROJECT_CONFIG.wsBaseUrl, vehicleId, token, authMode = 'query' } = {}) {
  const url = new URL(`${vehicleWsPath(vehicleId)}`, baseUrl);
  if (authMode === 'query' && token) url.searchParams.set('token', token);
  return url.toString();
}

export class WsClient {
  constructor({
    baseUrl = PROJECT_CONFIG.wsBaseUrl,
    vehicleId = PROJECT_CONFIG.vehicleId,
    WebSocketImpl = globalThis.WebSocket,
    onEvent = () => {},
    onSessionChange = () => {},
    onState = () => {},
    log = { add() {} },
    authMode = 'query',
    reconnect = true,
  } = {}) {
    if (typeof WebSocketImpl !== 'function') throw new TypeError('WebSocket no disponible en este entorno');
    this.baseUrl = baseUrl;
    this.vehicleId = Number(vehicleId);
    this.WebSocketImpl = WebSocketImpl;
    this.onEvent = onEvent;
    this.onSessionChange = onSessionChange;
    this.onState = onState;
    this.log = log;
    this.authMode = authMode;
    this.reconnectEnabled = reconnect;
    this.socket = null;
    this.generation = 0;
    this.attempt = 0;
    this.reconnectTimer = null;
    this.closedByUser = false;
    this.token = null;
    this.lastValidEvent = null;
    this.lastValidEventAt = 0;
    this.lastValidEventSequence = 0;
    this.eventSequence = 0;
    this.ackWaiters = new Set();
    this.lastAck = null;
    this.lastAckDiagnostic = null;
    this.ackHistory = [];
    this.deviceSession = null;
    this.deviceSessionGeneration = 0;
    this.lastDeviceSequenceBySession = new Map();
  }

  setState(state, detail) {
    this.onState({ state, detail, vehicleId: this.vehicleId, at: Date.now() });
  }

  connect(token) {
    if (typeof token !== 'string' || !token) throw new Error('Se requiere JWT de navegador para WSS');
    this.disconnect({ silent: true });
    this.token = token;
    this.closedByUser = false;
    this.generation += 1;
    this.deviceSession = null;
    this.deviceSessionGeneration = 0;
    this.lastDeviceSequenceBySession.clear();
    this.lastAck = null;
    this.lastAckDiagnostic = null;
    this.ackHistory = [];
    const generation = this.generation;
    const url = buildWsUrl({
      baseUrl: this.baseUrl,
      vehicleId: this.vehicleId,
      token: this.authMode === 'query' ? token : null,
      authMode: this.authMode,
    });
    this.setState('connecting', 'Abriendo WSS (URL autenticada no registrada)');
    let socket;
    try {
      const protocols = this.authMode === 'subprotocol' ? ['bearer', token] : undefined;
      socket = protocols ? new this.WebSocketImpl(url, protocols) : new this.WebSocketImpl(url);
    } catch (error) {
      this.log.add('error', 'No se pudo crear el WebSocket', { detail: error?.message ?? 'error' });
      this.setState('disconnected', 'No disponible');
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;
    socket.addEventListener?.('open', () => {
      if (generation !== this.generation || this.socket !== socket) return;
      this.attempt = 0;
      this.setState('online', 'Transporte abierto');
      this.log.add('info', 'WSS abierto; autenticación confirmada por el servidor');
      // No se reproducen comandos ni se reenvía estado al reconectar.
    });
    socket.addEventListener?.('message', (message) => {
      if (generation !== this.generation || this.socket !== socket) return;
      this.handleMessage(message?.data ?? message);
    });
    socket.addEventListener?.('error', () => {
      if (generation !== this.generation) return;
      this.log.add('warn', 'Error de transporte WSS (detalles redactados)');
      this.setState('disconnected', 'Error de transporte');
    });
    socket.addEventListener?.('close', (event) => {
      if (generation !== this.generation) return;
      this.socket = null;
      const code = Number(event?.code ?? 0);
      if ([4401, 4403].includes(code)) {
        this.closedByUser = true;
        this.setState('disconnected', 'No autorizado');
        this.onEvent({ kind: 'auth_failure', code, simulated: false });
        this.log.add('warn', `WSS cerrado por autorización (${code})`);
        return;
      }
      if (code === 4409) {
        this.closedByUser = true;
        this.setState('disconnected', 'Sesión duplicada');
        return;
      }
      this.setState('disconnected', `Cerrado (${code})`);
      this.scheduleReconnect();
    });
  }

  setVehicle(vehicleId) {
    const next = Number(vehicleId);
    if (!Number.isInteger(next) || next <= 0) throw new TypeError('Vehículo WSS inválido');
    if (next === this.vehicleId) return;
    this.disconnect({ silent: true });
    this.vehicleId = next;
  }

  updateDeviceSession(session) {
    if (session === null) return;
    if (this.deviceSession === null) {
      this.deviceSession = session;
      return;
    }
    if (session === this.deviceSession) return;
    const previousSession = this.deviceSession;
    this.deviceSession = session;
    this.deviceSessionGeneration += 1;
    for (const waiter of [...this.ackWaiters]) {
      this.ackWaiters.delete(waiter);
      clearTimeout(waiter.timer);
      waiter.resolve(false);
    }
    for (const record of this.ackHistory) {
      if (record.session === previousSession) record.invalidatedReason = 'cambio_sesion_dispositivo';
    }
    this.lastAckDiagnostic = {
      accepted: false,
      reason: 'cambio_sesion_dispositivo',
      previousSession,
      session,
      sessionGeneration: this.deviceSessionGeneration,
      at: Date.now(),
    };
    this.onSessionChange({
      vehicleId: this.vehicleId,
      previousSession,
      session,
      sessionGeneration: this.deviceSessionGeneration,
      generation: this.generation,
      at: Date.now(),
    });
  }

  handleMessage(raw) {
    let payload;
    try {
      payload = typeof raw === 'string' ? JSON.parse(raw) : null;
    } catch {
      this.log.add('warn', 'Mensaje WSS no JSON descartado');
      return;
    }
    if (!isRecord(payload) || typeof payload.event !== 'string') {
      this.log.add('warn', 'Mensaje WSS sin event válido descartado');
      return;
    }
    if (Number(payload.id_vehiculo) !== Number(this.vehicleId)) {
      this.log.add('warn', 'Evento WSS de otro vehículo descartado');
      return;
    }
    if (!KNOWN_EVENTS.includes(payload.event) && payload.event !== 'error') {
      this.log.add('warn', 'Tipo de evento WSS desconocido descartado', { event: payload.event });
      return;
    }
    this.lastValidEvent = payload;
    this.lastValidEventAt = Date.now();
    this.lastValidEventSequence = ++this.eventSequence;
    if (payload.event === 'handshake_ack' || payload.event === 'device_ready') {
      const session = positiveNumber(payload.sesion ?? payload.registro?.sesion);
      this.updateDeviceSession(session);
    }
    if (payload.event === 'estado_ack') {
      const ack = normalizeAckPayload(payload);
      this.lastAck = ack;
      const sessionKey = ack.session === null ? 'unknown' : String(ack.session);
      const previousDeviceSequence = this.lastDeviceSequenceBySession.get(sessionKey) ?? 0;
      const duplicate = ack.sequence !== null && ack.sequence <= previousDeviceSequence;
      if (ack.sequence !== null && ack.sequence > previousDeviceSequence) {
        this.lastDeviceSequenceBySession.set(sessionKey, ack.sequence);
      }
      const record = {
        ...ack,
        receivedAt: this.lastValidEventAt,
        eventSequence: this.lastValidEventSequence,
        generation: this.generation,
        sessionGeneration: this.deviceSessionGeneration,
        duplicate,
        waitResolution: 'pending',
        consumed: false,
        previousDeviceSequence,
      };
      this.ackHistory.push(record);
      while (this.ackHistory.length > 32) this.ackHistory.shift();
      this.lastAckDiagnostic = { ...record };
      for (const waiter of [...this.ackWaiters]) {
        if (!this.isAckEligible(record, waiter)) continue;
        this.ackWaiters.delete(waiter);
        clearTimeout(waiter.timer);
        record.consumed = true;
        this.lastAckDiagnostic = {
          ...record,
          waitResolution: 'resolved',
          correlation: ack.commandId !== null ? 'vehiculo+id_comando+cursor' : 'vehiculo+codigo+sesion+secuencia+cursor',
        };
        waiter.onCorrelated?.({
          receivedAt: record.receivedAt,
          correlatedAt: Date.now(),
        });
        waiter.resolve(true);
      }
    }
    this.onEvent(payload);
  }

  isAckEligible(record, waiter) {
    if (!record || record.consumed || !record.accepted || record.duplicate || record.invalidatedReason) return false;
    if (record.vehicleId !== waiter.vehicleId || record.generation !== waiter.generation) return false;
    if (record.sessionGeneration !== waiter.sessionGeneration) return false;
    if (waiter.expectedSession === null || record.session !== waiter.expectedSession) return false;
    if (waiter.commandCode === 0 && !record.stopEligible) return false;
    const idMatches = record.commandId === null || waiter.commandId === null
      || Number(waiter.commandId) === record.commandId;
    const codeMatches = waiter.commandCode === null || record.code === waiter.commandCode;
    if (!idMatches || !codeMatches) return false;
    if (record.receivedAt < waiter.afterAt || record.eventSequence <= waiter.afterSequence) return false;
    const deviceSequenceAtRequest = waiter.deviceSequences.get(record.session === null ? 'unknown' : String(record.session)) ?? 0;
    return record.sequence === null || record.sequence > deviceSequenceAtRequest;
  }

  waitForAck({ commandId, commandCode = null, vehicleId = this.vehicleId, timeoutMs = LIMITS.requestTimeoutMs, afterAt = 0, afterSequence = 0, frontier = null, onCorrelated = null } = {}) {
    const boundary = frontier && typeof frontier === 'object' ? frontier : null;
    const hasSessionBoundary = Boolean(
      boundary && Object.prototype.hasOwnProperty.call(boundary, 'session'),
    );
    const expectedSession = hasSessionBoundary ? boundary.session : this.deviceSession;
    const expectedSessionGeneration = Number(boundary?.sessionGeneration ?? this.deviceSessionGeneration);
    const expectedGeneration = Number(boundary?.generation ?? this.generation);
    const deviceSequences = boundary?.lastSequence !== undefined
      ? new Map([[expectedSession === null ? 'unknown' : String(expectedSession), Number(boundary.lastSequence) || 0]])
      : new Map(this.lastDeviceSequenceBySession);
    const waiterOptions = {
      commandId: Number(commandId),
      commandCode: commandCode === null ? null : Number(commandCode),
      vehicleId: Number(vehicleId),
      expectedSession,
      sessionGeneration: expectedSessionGeneration,
      generation: expectedGeneration,
      deviceSequences,
      afterAt: Number(boundary?.capturedAt ?? afterAt ?? 0),
      afterSequence: Number(boundary?.cursor ?? afterSequence ?? 0),
    };
    const early = [...this.ackHistory].reverse().find((record) => this.isAckEligible(record, waiterOptions));
    if (early) {
      early.consumed = true;
      this.lastAckDiagnostic = {
        ...early,
        waitResolution: 'resolved',
        correlation: early.commandId !== null ? 'vehiculo+id_comando+cursor' : 'vehiculo+codigo+sesion+secuencia+cursor',
      };
      onCorrelated?.({
        receivedAt: early.receivedAt,
        correlatedAt: Date.now(),
      });
      return Promise.resolve(true);
    }
    if (!this.isOpen()) return Promise.resolve(false);
    return new Promise((resolve) => {
      const waiter = {
        ...waiterOptions,
        timer: setTimeout(() => {
          this.ackWaiters.delete(waiter);
          resolve(false);
        }, Math.max(1, Number(timeoutMs) || LIMITS.requestTimeoutMs)),
        resolve,
        onCorrelated,
      };
      this.ackWaiters.add(waiter);
    });
  }

  scheduleReconnect() {
    if (!this.reconnectEnabled || this.closedByUser || this.reconnectTimer !== null) return;
    if (this.attempt >= LIMITS.wsReconnectMaxAttempts) {
      this.setState('disconnected', 'Límite de reintentos alcanzado');
      this.log.add('warn', 'Límite de reintentos WSS alcanzado');
      return;
    }
    const delay = Math.min(
      LIMITS.wsReconnectBaseMs * (2 ** this.attempt),
      LIMITS.wsReconnectMaxMs,
    );
    this.attempt += 1;
    this.setState('connecting', `Reconectando en ${delay} ms`);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.closedByUser && this.token) this.connect(this.token);
    }, delay);
  }

  disconnect({ silent = false } = {}) {
    this.closedByUser = true;
    this.generation += 1;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    for (const waiter of this.ackWaiters) {
      clearTimeout(waiter.timer);
      waiter.resolve(false);
    }
    this.ackWaiters.clear();
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      try { socket.close(1000, 'cierre del laboratorio'); } catch { /* no-op */ }
    }
    if (!silent) this.setState('disconnected', 'Desconectado por el usuario');
  }

  isOpen() {
    return this.socket?.readyState === 1;
  }

  getEventCursor() {
    return this.eventSequence;
  }

  getAckFrontier() {
    const session = this.deviceSession;
    const key = session === null ? 'unknown' : String(session);
    return Object.freeze({
      generation: this.generation,
      session,
      sessionGeneration: this.deviceSessionGeneration,
      cursor: this.eventSequence,
      lastSequence: this.lastDeviceSequenceBySession.get(key) ?? 0,
      capturedAt: Date.now(),
    });
  }

  getAckDiagnostic() {
    return this.lastAckDiagnostic ? { ...this.lastAckDiagnostic } : null;
  }

  describe() {
    return redact({ vehicleId: this.vehicleId, open: this.isOpen(), attempt: this.attempt });
  }
}
