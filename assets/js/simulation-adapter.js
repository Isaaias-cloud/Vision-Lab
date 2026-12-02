/**
 * Adaptador local explícito. Nunca realiza Fetch ni WebSocket.
 * Todos los eventos emitidos llevan simulated: true.
 */

import { PROJECT_CONFIG } from './config.js';

export class SimulationAdapter {
  constructor({ onEvent = () => {}, simulatedDeviceConnected = true } = {}) {
    this.onEvent = onEvent;
    this.simulatedDeviceConnected = Boolean(simulatedDeviceConnected);
    this.counts = { initial: 0, renewal: 0, stop: 0 };
    this.inFlight = false;
    this.active = null;
    this.sequence = 0;
    this.lastEvent = null;
  }

  setSimulatedDeviceConnected(value) {
    this.simulatedDeviceConnected = Boolean(value);
  }

  async _perform(kind, payload) {
    if (this.inFlight) throw new Error('Simulación: solicitud superpuesta');
    this.inFlight = true;
    this.counts[kind] += 1;
    try {
      await Promise.resolve();
      const sentAt = Date.now();
      const ackBoundary = kind === 'stop' && typeof payload.beforeSend === 'function'
        ? payload.beforeSend({ sentAt, vehicleId: payload.vehicleId, operationId: payload.operationId })
        : null;
      this.sequence += 1;
      const simulated = true;
      if (kind === 'initial') {
        this.active = {
          command: payload.command,
          idEjecucion: `SIM-EXEC-${this.sequence}`,
          simulated,
        };
      }
      if (kind === 'stop') this.active = null;
      const event = {
        event: kind === 'stop' ? 'simulado_stop' : 'simulado_nuevo_movimiento',
        id_vehiculo: payload.vehicleId,
        id_comando: payload.command.id_comando,
        codigo: payload.command.codigo,
        origen: 'SIMULADO',
        timestamp: new Date().toISOString(),
        simulated: true,
        entregado: this.simulatedDeviceConnected,
        estado_entrega: this.simulatedDeviceConnected ? 'SIMULADO_ENVIADO' : 'SIMULADO_SIN_DISPOSITIVO',
      };
      this.lastEvent = event;
      this.onEvent(event);
      return {
        ok: true,
        simulated: true,
        id_comando: payload.command.id_comando,
        codigo: payload.command.codigo,
        entregado: this.simulatedDeviceConnected,
        idEjecucion: kind === 'initial' ? this.active.idEjecucion : null,
        httpStatus: 201,
        sentAt,
        completedAt: Date.now(),
        ackBoundary,
      };
    } finally {
      this.inFlight = false;
    }
  }

  async sendInitial(payload) {
    return this._perform('initial', payload);
  }

  async sendRenewal(payload) {
    if (!this.active || payload.token !== this.active.idEjecucion) {
      return { ok: false, simulated: true, reason: 'SIMULACION_EJECUCION_INEXISTENTE' };
    }
    this.sequence += 1;
    this.counts.renewal += 1;
    await Promise.resolve();
    return {
      ok: true,
      simulated: true,
      id_comando: payload.command.id_comando,
      entregado: this.simulatedDeviceConnected,
    };
  }

  async sendStop(payload) {
    return this._perform('stop', payload);
  }

  get stopCode() {
    return PROJECT_CONFIG.stopCode;
  }
}
