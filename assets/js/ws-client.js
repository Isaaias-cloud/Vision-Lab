/**
 * Cliente WebSocket nativo del navegador. Sesión de navegador, nunca de dispositivo.
 * Contratos verificados en docs/contratos-wss.md.
 */

import { LIMITS, PROJECT_CONFIG, vehicleWsPath } from './config.js';
import { isRecord, redact } from './event-log.js';


export const KNOWN_EVENTS = Object.freeze([
  'estado_actual', 'nuevo_movimiento', 'device_connected', 'device_disconnected',
  'device_ready', 'estado_ack', 'telemetria_dispositivo', 'error',
  'auto_stop', 'demo_stop', 'handshake_ack',
]);

function parseBoolean(value) {
  if (value === true || value === 'true' || value === 1 || value === '1') return true;
  if (value === false || value === 'false' || value === 0 || value === '0') return false;
  return null;
}

function positiveNumber(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

/** Normaliza el ACK del firmware sin conservar datos sensibles ni asumir tipos JSON. */
export function normalizeAckPayload(payload) {
  if (!isRecord(payload) || payload.event !== 'estado_ack') {
    return { accepted: false, reason: 'evento_no_es_estado_ack' };
  }
  const hasRegistro = Object.prototype.hasOwnProperty.call(payload, 'registro');
  const registro = isRecord(payload.registro) ? payload.registro : null;
  const nested = Boolean(registro);
  const vehicleId = positiveNumber(payload.id_vehiculo);
  const commandId = positiveNumber(registro?.id_comando ?? payload.id_comando);
  const code = Number.isInteger(Number(registro?.codigo ?? payload.codigo))
    ? Number(registro?.codigo ?? payload.codigo) : null;
  const valid = parseBoolean(payload.valido ?? registro?.valido);
  const state = typeof (registro?.estado ?? payload.estado) === 'string'
    ? String(registro?.estado ?? payload.estado).trim().toUpperCase() : null;
  const session = positiveNumber(registro?.sesion ?? payload.sesion);
  const sequence = positiveNumber(registro?.secuencia ?? payload.secuencia);
  const acceptedState = state === null || ['ACEPTADO', 'ACCEPTED', 'OK'].includes(state);
  let reason = 'aceptado';
  if (vehicleId === null) reason = 'vehiculo_invalido';
  else if (hasRegistro && !nested) reason = 'registro_invalido';
  else if (valid === false) reason = 'valido_false';
  else if (nested && valid !== true) reason = 'valido_ausente_o_invalido';
  else if (nested && state === null) reason = 'estado_ausente';
  else if (!acceptedState) reason = `estado_${state.toLowerCase()}`;
  else if (nested && code === null) reason = 'codigo_ausente_o_invalido';
  else if (nested && code !== 0) reason = 'codigo_no_stop';
  else if (nested && session === null) reason = 'sesion_ausente_o_invalida';
  else if (nested && sequence === null) reason = 'secuencia_ausente_o_invalida';
  return {
    accepted: reason === 'aceptado',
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
    this.deviceSession = null;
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
    this.lastDeviceSequenceBySession.clear();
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
      if (session !== null) this.deviceSession = session;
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
      this.lastAckDiagnostic = {
        ...ack,
        receivedAt: this.lastValidEventAt,
        eventSequence: this.lastValidEventSequence,
        generation: this.generation,
        duplicate,
        waitResolution: 'pending',
      };
      for (const waiter of [...this.ackWaiters]) {
        const expectedSession = waiter.expectedSession;
        const sessionMatches = ack.nested
          ? expectedSession !== null && ack.session === expectedSession
          : expectedSession === null || ack.session === expectedSession;
        const commandMatches = (ack.commandId !== null && Number(waiter.commandId) === ack.commandId)
          || (ack.commandId === null && waiter.commandCode !== null && ack.code === waiter.commandCode);
        const deviceSequenceAtRequest = waiter.deviceSequences.get(sessionKey) ?? 0;
        if (!ack.accepted || !sessionMatches || !commandMatches
          || ack.vehicleId !== waiter.vehicleId
          || this.generation !== waiter.generation
          || duplicate || (ack.sequence !== null && ack.sequence <= deviceSequenceAtRequest)
          || this.lastValidEventAt < waiter.afterAt
          || this.lastValidEventSequence <= waiter.afterSequence) continue;
        this.ackWaiters.delete(waiter);
        clearTimeout(waiter.timer);
        this.lastAckDiagnostic = {
          ...this.lastAckDiagnostic,
          waitResolution: 'resolved',
          correlation: ack.commandId !== null ? 'vehiculo+id_comando+cursor' : 'vehiculo+codigo+sesion+secuencia+cursor',
        };
        waiter.resolve(true);
      }
    }
    this.onEvent(payload);
  }

  waitForAck({ commandId, commandCode = null, vehicleId = this.vehicleId, timeoutMs = LIMITS.requestTimeoutMs, afterAt = 0, afterSequence = 0 } = {}) {
    const expectedSession = this.deviceSession;
    const deviceSequences = new Map(this.lastDeviceSequenceBySession);
    const currentAck = this.lastAck;
    if (currentAck?.accepted
      && currentAck.vehicleId === Number(vehicleId)
      && (currentAck.commandId === Number(commandId)
        || (currentAck.commandId === null && commandCode !== null && currentAck.code === Number(commandCode)))
      && (currentAck.nested
        ? expectedSession !== null && currentAck.session === expectedSession
        : expectedSession === null || currentAck.session === expectedSession)
      && this.lastValidEventAt >= Number(afterAt || 0)
      && this.lastValidEventSequence > Number(afterSequence || 0)
      && (currentAck.sequence === null
        || currentAck.sequence > (deviceSequences.get(currentAck.session === null ? 'unknown' : String(currentAck.session)) ?? 0))) {
      return Promise.resolve(true);
    }
    if (!this.isOpen()) return Promise.resolve(false);
    return new Promise((resolve) => {
      const waiter = {
        commandId: Number(commandId),
        commandCode: commandCode === null ? null : Number(commandCode),
        vehicleId: Number(vehicleId),
        expectedSession,
        generation: this.generation,
        deviceSequences,
        afterAt: Number(afterAt || 0),
        afterSequence: Number(afterSequence || 0),
        timer: setTimeout(() => {
          this.ackWaiters.delete(waiter);
          resolve(false);
        }, Math.max(1, Number(timeoutMs) || LIMITS.requestTimeoutMs)),
        resolve,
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

  getAckDiagnostic() {
    return this.lastAckDiagnostic ? { ...this.lastAckDiagnostic } : null;
  }

  describe() {
    return redact({ vehicleId: this.vehicleId, open: this.isOpen(), attempt: this.attempt });
  }
}
