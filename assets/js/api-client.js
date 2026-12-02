/**
 * Cliente REST centralizado. Fetch + AbortController + timeout + validación.
 * Contratos verificados en docs/contratos-api.md. Sin secretos en el repositorio.
 */

import { LIMITS, PROJECT_CONFIG, commandPath, remoteDemoCommandPath } from './config.js';
import { sanitizeObject } from './event-log.js';

export class ApiError extends Error {
  constructor(message, { status = 0, details = null, cause = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.cause = cause;
  }
}

export function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function validateHealth(payload) {
  return isRecord(payload) && payload.status === 'ok' && typeof payload.version === 'string';
}

export function validateRdsHealth(payload) {
  return isRecord(payload) && payload.status === 'ok'
    && payload.rds === 'connected' && payload.database === 'mysql';
}

export function validateCommandList(payload) {
  return Array.isArray(payload) && payload.every((item) => isRecord(item)
    && Number.isInteger(item.id_comando) && Number.isInteger(item.codigo)
    && typeof item.nombre === 'string');
}

export function validateAuthorizedVehicleList(payload) {
  return Array.isArray(payload) && payload.every((item) => isRecord(item)
    && Number.isInteger(Number(item.id_vehiculo)) && Number(item.id_vehiculo) > 0
    && typeof item.vehiculo_nombre === 'string'
    && typeof item.estado === 'string');
}

export function validateCommandResponse(payload, expectedId) {
  return isRecord(payload)
    && Number(payload.id_comando) === Number(expectedId)
    && typeof payload.message === 'string'
    && (payload.entregado === undefined || typeof payload.entregado === 'boolean')
    && (payload.id_ejecucion === undefined || payload.id_ejecucion === null
        || typeof payload.id_ejecucion === 'string');
}

export function validateRemoteDemoResponse(payload, expectedId) {
  return isRecord(payload)
    && payload.modo === 'DEMO_REMOTA'
    && Number(payload.id_comando) === Number(expectedId)
    && Number.isInteger(Number(payload.id_vehiculo))
    && typeof payload.codigo === 'number'
    && typeof payload.comando === 'string'
    && payload.estado_entrega === 'PUBLICADO_DEMO_REMOTA'
    && payload.entregado === false
    && payload.ejecutado_fisico === false
    && payload.ack === 'NO_APLICA'
    && Number.isInteger(Number(payload.clientes_publicados));
}

export function buildCommandPayload(command, { connected = true, origin = 'MANUAL', idEjecucion = null } = {}) {
  if (!isRecord(command) || !Number.isInteger(command.id_comando)) {
    throw new TypeError('Comando inválido para construir el payload');
  }
  const payload = {
    id_comando: Number(command.id_comando),
    conectado: Boolean(connected),
    origen: String(origin).slice(0, 30),
  };
  // Solo se envía el token opaco emitido por el servidor. Nunca se inventa.
  if (typeof idEjecucion === 'string' && idEjecucion.length > 0) {
    payload.id_ejecucion = idEjecucion;
  }
  return payload;
}

export class ApiClient {
  constructor({
    baseUrl = PROJECT_CONFIG.apiBaseUrl,
    timeoutMs = LIMITS.requestTimeoutMs,
    fetchImpl = globalThis.fetch?.bind(globalThis),
    getAccessToken = () => null,
    onUnauthorized = () => {},
    onForbidden = () => {},
    log = { add() {} },
  } = {}) {
    if (typeof fetchImpl !== 'function') throw new TypeError('Fetch no disponible');
    this.baseUrl = String(baseUrl).replace(/\/$/, '');
    this.timeoutMs = timeoutMs;
    this.fetchImpl = fetchImpl;
    this.getAccessToken = getAccessToken;
    this.onUnauthorized = onUnauthorized;
    this.onForbidden = onForbidden;
    this.log = log;
  }

  friendly(status) {
    if (status === 401) return 'La sesión expiró o no es válida.';
    if (status === 403) return 'No tienes autorización para este recurso.';
    if (status === 404) return 'El recurso solicitado no existe.';
    if (status === 409) return 'Conflicto con el estado actual del servidor.';
    if (status === 422) return 'Los datos no cumplen el contrato de la API.';
    if (status === 429) return 'Demasiados intentos. Espera antes de volver a intentar.';
    if (status >= 500) return 'El servidor no pudo completar la operación.';
    return `La API respondió HTTP ${status}.`;
  }

  async request(path, {
    method = 'GET',
    body,
    auth = true,
    signal,
    timeoutMs = this.timeoutMs,
    retryAuth = false,
  } = {}) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const forwardAbort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    signal?.addEventListener?.('abort', forwardAbort, { once: true });
    try {
      const headers = { Accept: 'application/json' };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const token = auth ? this.getAccessToken() : null;
      if (token) headers.Authorization = `Bearer ${token}`;
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
        mode: 'cors',
        credentials: 'omit',
      });
      const payload = await this.parse(response);
      if (!response.ok) {
        if (response.status === 401) this.onUnauthorized(response.status);
        if (response.status === 403) this.onForbidden(response.status);
        if (response.status === 401 && retryAuth) {
          throw new ApiError(this.friendly(401), { status: 401, details: payload });
        }
        throw new ApiError(this.friendly(response.status), {
          status: response.status,
          details: sanitizeObject(payload),
        });
      }
      return payload;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error?.name === 'AbortError') {
        throw new ApiError('La solicitud tardó demasiado o fue cancelada.', { cause: error });
      }
      throw new ApiError('No se pudo contactar al servidor. Revisa conexión y CORS.', {
        cause: sanitizeObject(error?.message ?? error),
      });
    } finally {
      clearTimeout(timeoutId);
      signal?.removeEventListener?.('abort', forwardAbort);
    }
  }

  async parse(response) {
    const contentType = response.headers?.get?.('content-type') ?? '';
    if (!contentType.includes('application/json')) return null;
    try {
      return await response.json();
    } catch (error) {
      throw new ApiError('El servidor devolvió JSON inválido.', { status: response.status, cause: error });
    }
  }

  async health() {
    const payload = await this.request(PROJECT_CONFIG.healthPath, { auth: false });
    if (!validateHealth(payload)) throw new ApiError('La respuesta de /health no tiene el contrato esperado.');
    return payload;
  }

  async healthDb() {
    return this.request(PROJECT_CONFIG.databaseHealthPath, { auth: false });
  }

  async login(email, password) {
    return this.request('/auth/login', {
      method: 'POST', body: { email, password }, auth: false, retryAuth: false,
    });
  }

  async refresh(refreshToken) {
    return this.request('/auth/refresh', {
      method: 'POST', body: { refresh_token: refreshToken }, auth: false, retryAuth: false,
    });
  }

  async logout(refreshToken) {
    const body = refreshToken ? { refresh_token: refreshToken } : {};
    return this.request('/auth/logout', { method: 'POST', body, auth: true, retryAuth: false });
  }

  async me() {
    return this.request('/auth/me', { auth: true, retryAuth: false });
  }

  async getVehicle(id) {
    return this.request(`/vehiculos/${encodeURIComponent(id)}`);
  }

  async getAuthorizedVehicles() {
    const payload = await this.request('/me/vehiculos');
    if (!validateAuthorizedVehicleList(payload)) {
      throw new ApiError('La respuesta de vehículos autorizados tiene un formato inválido.');
    }
    return payload;
  }

  async getCommands(vehicleId) {
    const payload = await this.request(`/comandos/vehiculo/${encodeURIComponent(vehicleId)}`);
    if (!validateCommandList(payload)) throw new ApiError('Catálogo remoto con formato inválido.');
    return payload;
  }

  async getState(vehicleId) {
    return this.request(`/estado/vehiculo/${encodeURIComponent(vehicleId)}`);
  }

  async getHistory(vehicleId) {
    return this.request(`/vehiculos/${encodeURIComponent(vehicleId)}/historial`);
  }

  async sendCommand(vehicleId, command, { connected = true, origin = 'MANUAL', idEjecucion = null, signal } = {}) {
    const body = buildCommandPayload(command, { connected, origin, idEjecucion });
    const payload = await this.request(commandPath(vehicleId), { method: 'POST', body, signal });
    if (!validateCommandResponse(payload, command.id_comando)) {
      throw new ApiError('La respuesta del comando no coincide con la solicitud.');
    }
    return payload;
  }

  async sendRemoteDemoCommand(vehicleId, command, { signal } = {}) {
    if (!isRecord(command) || !Number.isInteger(command.id_comando)) {
      throw new TypeError('Comando inválido para demostración remota');
    }
    const payload = await this.request(remoteDemoCommandPath(vehicleId), {
      method: 'POST',
      body: { id_comando: Number(command.id_comando) },
      signal,
    });
    if (!validateRemoteDemoResponse(payload, command.id_comando)) {
      throw new ApiError('La respuesta de demostración remota no coincide con la solicitud.');
    }
    return payload;
  }
}

/**
 * Adaptador remoto: traduce la intención del controlador al contrato real.
 * El token id_ejecucion nunca se genera aquí: solo se reenvía si el servidor lo emitió.
 */
export class RemoteCommandAdapter {
  constructor({ api, vehicleId, connected = () => true, onResponse = () => {} } = {}) {
    this.api = api;
    this.vehicleId = Number(vehicleId);
    this.connected = connected;
    this.onResponse = onResponse;
    this.inFlight = false;
    this.pendingRequest = null;
    this.pendingStops = new Map();
  }

  setVehicle(vehicleId) {
    const next = Number(vehicleId);
    if (!Number.isInteger(next) || next <= 0) throw new TypeError('Vehículo remoto inválido');
    this.vehicleId = next;
  }

  async _send(command, origin, idEjecucion, { vehicleId = this.vehicleId, beforeSend = null, operationId = null } = {}) {
    if (this.inFlight) throw new Error('Solicitud remota superpuesta');
    this.inFlight = true;
    const request = (async () => {
      const sentAt = Date.now();
      const ackBoundary = typeof beforeSend === 'function' ? beforeSend({ sentAt, vehicleId, operationId }) : null;
      const payload = await this.api.sendCommand(vehicleId, command, {
        connected: Boolean(this.connected()),
        origin,
        idEjecucion,
      });
      this.onResponse({ origin, vehicleId, payload: sanitizeObject(payload) });
      return {
        ok: true,
        id_comando: payload.id_comando,
        codigo: payload.codigo ?? command.codigo,
        entregado: payload.entregado ?? null,
        idEjecucion: typeof payload.id_ejecucion === 'string' ? payload.id_ejecucion : null,
        httpStatus: 201,
        sentAt,
        completedAt: Date.now(),
        ackBoundary,
      };
    })();
    this.pendingRequest = request;
    try {
      return await request;
    } finally {
      if (this.pendingRequest === request) this.pendingRequest = null;
      this.inFlight = false;
    }
  }

  sendInitial({ command, vehicleId = this.vehicleId, operationId = null }) {
    return this._send(command, 'MANUAL', null, { vehicleId, operationId });
  }

  sendRenewal({ command, token, vehicleId = this.vehicleId, operationId = null }) {
    if (typeof token !== 'string' || !token) {
      return Promise.resolve({ ok: false, reason: 'Sin identificador de ejecución emitido por el servidor' });
    }
    return this._send(command, 'RENOVACION_MANUAL', token, { vehicleId, operationId });
  }

  sendStop({ command, vehicleId = this.vehicleId, beforeSend = null, operationId = null }) {
    // DETENER: origen MANUAL, sin id_ejecucion. No se renueva.
    // Si una renovación está en vuelo, esperar su resultado evita que la
    // exclusión de solicitudes convierta una parada normal en un desarmado.
    const fixedVehicleId = Number(vehicleId);
    const stopKey = String(fixedVehicleId);
    const existingStop = this.pendingStops.get(stopKey);
    if (existingStop) return existingStop;
    const pending = this.pendingRequest;
    const request = (pending ? pending.catch(() => null) : Promise.resolve())
      .then(() => this._send(command, 'MANUAL', null, {
        vehicleId: fixedVehicleId,
        beforeSend,
        operationId,
      }));
    this.pendingStops.set(stopKey, request);
    request.finally(() => {
      if (this.pendingStops.get(stopKey) === request) this.pendingStops.delete(stopKey);
    }).catch(() => {});
    return request;
  }
}

/** Adaptador efímero: publica solo a clientes autorizados, nunca renueva. */
export class RemoteDemoAdapter {
  constructor({ api, vehicleId, onResponse = () => {} } = {}) {
    this.api = api;
    this.vehicleId = Number(vehicleId);
    this.onResponse = onResponse;
    this.inFlight = false;
    this.pendingRequest = null;
    this.pendingStops = new Map();
  }

  setVehicle(vehicleId) {
    const next = Number(vehicleId);
    if (!Number.isInteger(next) || next <= 0) throw new TypeError('Vehículo remoto inválido');
    this.vehicleId = next;
  }

  async _send(command, { vehicleId = this.vehicleId, operationId = null } = {}) {
    if (this.inFlight) throw new Error('Solicitud de demostración remota superpuesta');
    this.inFlight = true;
    const request = (async () => {
      const sentAt = Date.now();
      const payload = await this.api.sendRemoteDemoCommand(vehicleId, command);
      this.onResponse({ origin: 'DEMO_REMOTA', vehicleId, payload: sanitizeObject(payload) });
      return {
        ok: true,
        id_comando: payload.id_comando,
        codigo: payload.codigo ?? command.codigo,
        entregado: false,
        idEjecucion: null,
        remoteDemo: true,
        httpStatus: 202,
        sentAt,
        completedAt: Date.now(),
        operationId,
      };
    })();
    this.pendingRequest = request;
    try {
      return await request;
    } finally {
      if (this.pendingRequest === request) this.pendingRequest = null;
      this.inFlight = false;
    }
  }

  sendInitial({ command, vehicleId = this.vehicleId, operationId = null }) {
    return this._send(command, { vehicleId, operationId });
  }

  sendRenewal() {
    return Promise.resolve({ ok: false, remoteDemo: true, reason: 'DEMO_REMOTA no admite renovaciones físicas' });
  }

  sendStop({ command, vehicleId = this.vehicleId, operationId = null }) {
    const stopKey = String(Number(vehicleId));
    const existingStop = this.pendingStops.get(stopKey);
    if (existingStop) return existingStop;
    const pending = this.pendingRequest;
    const request = (pending ? pending.catch(() => null) : Promise.resolve())
      .then(() => this._send(command, { vehicleId: Number(vehicleId), operationId }));
    this.pendingStops.set(stopKey, request);
    request.finally(() => {
      if (this.pendingStops.get(stopKey) === request) this.pendingStops.delete(stopKey);
    }).catch(() => {});
    return request;
  }
}
