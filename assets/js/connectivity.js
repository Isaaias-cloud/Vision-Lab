/** Indicadores independientes: API, RDS, WSS y dispositivo. */

import { LIMITS } from './config.js';
import { validateHealth, validateRdsHealth } from './api-client.js';

export const STATUS = Object.freeze({
  UNKNOWN: 'Sin verificar',
  OK: 'Disponible',
  ERROR: 'No disponible',
  CONNECTED: 'Conectado',
  DISCONNECTED: 'Desconectado',
  AUTHENTICATED: 'Autenticado',
});

export class Connectivity {
  constructor({
    api,
    intervalMs = LIMITS.connectivityIntervalMs,
    maxBackoffMs = LIMITS.connectivityBackoffMaxMs,
    setTimer = (fn, ms) => setTimeout(fn, ms),
    clearTimer = (id) => clearTimeout(id),
    onChange = () => {},
  } = {}) {
    this.api = api;
    this.intervalMs = intervalMs;
    this.maxBackoffMs = maxBackoffMs;
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
    this.onChange = onChange;
    this.state = {
      api: STATUS.UNKNOWN,
      rds: STATUS.UNKNOWN,
      wss: STATUS.UNKNOWN,
      device: STATUS.UNKNOWN,
      apiVersion: null,
    };
    this.timer = null;
    this.inFlight = false;
    this.backoff = intervalMs;
    this.stopped = false;
  }

  patch(patch) {
    this.state = { ...this.state, ...patch };
    this.onChange({ ...this.state });
    return this.state;
  }

  async checkOnce() {
    if (this.inFlight || this.stopped) return this.state;
    this.inFlight = true;
    try {
      let apiOk = false;
      try {
        const health = await this.api.health();
        apiOk = validateHealth(health);
        this.patch({
          api: apiOk ? STATUS.OK : STATUS.ERROR,
          apiVersion: health?.version ?? null,
        });
      } catch {
        this.patch({ api: STATUS.ERROR });
      }
      if (!apiOk) {
        this.patch({ rds: STATUS.UNKNOWN });
      } else {
        try {
          const db = await this.api.healthDb();
          this.patch({ rds: validateRdsHealth(db) ? STATUS.CONNECTED : STATUS.DISCONNECTED });
        } catch {
          this.patch({ rds: STATUS.DISCONNECTED });
        }
      }
      this.backoff = apiOk ? this.intervalMs : Math.min(this.backoff * 2, this.maxBackoffMs);
      return this.state;
    } finally {
      this.inFlight = false;
    }
  }

  start() {
    this.stopped = false;
    this.clearTimer(this.timer);
    const loop = async () => {
      await this.checkOnce();
      if (this.stopped) return;
      this.timer = this.setTimer(loop, this.backoff);
    };
    this.timer = this.setTimer(loop, this.intervalMs);
  }

  stop() {
    this.stopped = true;
    this.clearTimer(this.timer);
    this.timer = null;
  }

  setWssState(state) {
    if (state === 'online') this.patch({ wss: STATUS.CONNECTED });
    else if (state === 'connecting') this.patch({ wss: STATUS.UNKNOWN });
    else this.patch({ wss: STATUS.DISCONNECTED, device: STATUS.UNKNOWN });
  }

  setWssAuthenticated() {
    this.patch({ wss: STATUS.AUTHENTICATED });
  }

  observeWsEvent(event) {
    if (event?.event === 'device_connected' || event?.event === 'device_ready') {
      this.patch({ device: STATUS.CONNECTED });
    } else if (event?.event === 'device_disconnected') {
      this.patch({ device: STATUS.DISCONNECTED });
    }
    if (event?.event === 'estado_actual' && typeof event.device_conectado === 'boolean') {
      this.patch({ device: event.device_conectado ? STATUS.CONNECTED : STATUS.DISCONNECTED });
    }
  }

  resetRemote() {
    this.patch({ api: STATUS.UNKNOWN, rds: STATUS.UNKNOWN, wss: STATUS.UNKNOWN, device: STATUS.UNKNOWN });
  }
}
