/** Interfaz y accesibilidad. Sin innerHTML con datos remotos. */

import { CONTROL_STATES, LIMITS, MODES } from './config.js';
import { STATUS } from './connectivity.js';

const STATE_LABELS = Object.freeze({
  [CONTROL_STATES.DISARMED]: ['■', 'DESARMADO', 'off'],
  [CONTROL_STATES.CALIBRATING]: ['◐', 'CALIBRANDO', 'warn'],
  [CONTROL_STATES.ARMED]: ['▶', 'ARMADO', 'ok'],
  [CONTROL_STATES.CONFIRMING]: ['◔', 'CONFIRMANDO_GESTO', 'warn'],
  [CONTROL_STATES.PENDING]: ['↗', 'SOLICITUD_PENDIENTE', 'warn'],
  [CONTROL_STATES.EXECUTING]: ['●', 'EJECUTANDO', 'ok'],
  [CONTROL_STATES.STOPPING]: ['■', 'DETENIENDO', 'error'],
  [CONTROL_STATES.FAILED]: ['✖', 'FALLO', 'error'],
});

const MODE_LABELS = Object.freeze({
  [MODES.LOCAL_SIMULATION]: ['◆', 'Simulación local'],
  [MODES.REMOTE_DIAGNOSTIC]: ['◇', 'Diagnóstico (solo lectura)'],
  [MODES.REMOTE_COMMANDS]: ['▣', 'Pruebas remotas sin hardware'],
});

const INDICATOR_KEYS = Object.freeze({ api: 'api', rds: 'rds', wss: 'wss', device: 'device' });
const STATUS_SYMBOL = Object.freeze({
  [STATUS.UNKNOWN]: '○', [STATUS.OK]: '●', [STATUS.CONNECTED]: '●',
  [STATUS.DISCONNECTED]: '◌', [STATUS.ERROR]: '✖', [STATUS.AUTHENTICATED]: '◉',
});

function el(id) {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Elemento de interfaz no encontrado: ${id}`);
  return node;
}

export class LabUI {
  constructor() {
    this.refs = {
      badgeModo: el('badge-modo'), badgeAuth: el('badge-auth'),
      badgeAutorizacion: el('badge-autorizacion'),
      badgeVehiculo: el('badge-vehiculo'), badgeEstado: el('badge-estado'),
      overlay: el('overlay-estado'), rendimiento: el('rendimiento'),
      calibracion: el('valor-calibracion'), gesto: el('valor-gesto'),
      candidato: el('valor-candidato'), solicitado: el('valor-solicitado'),
      http: el('valor-http'), wss: el('valor-wss'), entrega: el('valor-entrega'),
      izquierda: el('readout-izquierda'), derecha: el('readout-derecha'),
      consola: el('consola'), tabla: el('tabla-gestos').querySelector('tbody'),
      selModo: el('sel-modo'), optC: el('sel-modo').querySelector('option[value="REMOTE_COMMANDS"]'),
      estadoModoC: el('estado-modo-c'), btnHabilitarC: el('btn-habilitar-c'),
    };
    this.indicadores = {};
    for (const [key, id] of Object.entries(INDICATOR_KEYS)) {
      this.indicadores[key] = { dot: el(`ind-${id}`), text: el(`txt-${id}`) };
    }
  }

  setMode(mode) {
    const [symbol, label] = MODE_LABELS[mode] ?? ['?', String(mode)];
    const node = this.refs.badgeModo;
    node.dataset.status = mode === MODES.LOCAL_SIMULATION ? 'ok' : mode === MODES.REMOTE_COMMANDS ? 'error' : 'warn';
    node.textContent = '';
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = `${symbol} `;
    node.append(icon, document.createTextNode(`Modo: ${label}`));
    this.refs.selModo.value = mode;
  }

  setAuth(authenticated, profile = null) {
    const node = this.refs.badgeAuth;
    node.dataset.status = authenticated ? 'ok' : 'off';
    node.textContent = authenticated
      ? `◇ Autenticación: ${Array.isArray(profile?.roles) ? profile.roles.join(', ') : 'sesión activa'}`
      : '◇ Autenticación: Sin sesión';
  }

  setAuthorization(state, detail = '') {
    const labels = {
      SIN_AUTENTICAR: ['◇', 'Sin autenticar', 'off'],
      AUTENTICADO: ['◇', 'Autenticado', 'warn'],
      SIN_VERIFICAR: ['◇', 'Sin verificar', 'warn'],
      AUTORIZADO: ['●', 'Acceso autorizado', 'ok'],
      DENEGADO: ['✖', 'Acceso denegado', 'error'],
      EXPIRADA: ['✖', 'Sesión expirada', 'error'],
      CONFLICTO: ['⚠', 'Conflicto de conexión', 'error'],
    };
    const [symbol, label, status] = labels[state] ?? ['?', String(state), 'off'];
    this.refs.badgeAutorizacion.dataset.status = status;
    this.refs.badgeAutorizacion.textContent = `${symbol} Autorización: ${label}${detail ? ` · ${detail}` : ''}`;
  }

  setVehicle(id, name = '') {
    this.refs.badgeVehiculo.textContent = `▣ Vehículo: ${id}${name ? ` · ${name}` : ''}`;
  }

  setState(snapshot) {
    const [symbol, label, status] = STATE_LABELS[snapshot.state] ?? ['?', String(snapshot.state), 'off'];
    const node = this.refs.badgeEstado;
    node.dataset.status = status;
    node.textContent = `${symbol} Estado: ${label}`;
    this.setOverlay(label, status, snapshot.reason);
  }

  setOverlay(label, status, reason = '') {
    this.refs.overlay.textContent = `${label}${reason ? ` · ${reason}` : ''}`;
    this.refs.overlay.dataset.status = status;
  }

  setCalibration(calibration, isCalibrated) {
    this.refs.calibracion.textContent = isCalibrated
      ? `Calibrada (${Object.keys(calibration?.neutral ?? {}).filter((k) => calibration.neutral[k]).length}/2 manos)`
      : 'Sin calibrar';
  }

  setInterpretation(interpretation) {
    this.refs.gesto.textContent = interpretation
      ? `${interpretation.interpretation ?? '—'}${interpretation.reason ? ` · ${interpretation.reason}` : ''}`
      : '—';
  }

  setCandidate(snapshot) {
    this.refs.candidato.textContent = snapshot?.candidate
      ? `${snapshot.candidate.code} (estabilizando)`
      : '—';
  }

  setRequested(command) {
    this.refs.solicitado.textContent = command ? `${command.nombre} · id=${command.id_comando}` : '—';
  }

  setHttp(text) { this.refs.http.textContent = String(text ?? '—'); }
  setWs(text) { this.refs.wss.textContent = String(text ?? '—'); }
  setEntrega(text) { this.refs.entrega.textContent = String(text ?? 'Sin verificar'); }

  setReadout(side, { handedness, valid, gesture, code } = {}) {
    const node = side === 'left' ? this.refs.izquierda : this.refs.derecha;
    const title = handedness === 'LEFT' ? 'Izquierda' : handedness === 'RIGHT' ? 'Derecha' : side === 'left' ? 'Izquierda' : 'Derecha';
    node.textContent = '';
    const strong = document.createElement('strong');
    strong.textContent = title;
    const status = document.createElement('span');
    status.textContent = valid ? 'Seguimiento OK · 21 landmarks' : 'Sin seguimiento';
    const detail = document.createElement('small');
    detail.textContent = `Gesto: ${gesture ?? '—'}${code !== null && code !== undefined ? ` · código ${code}` : ''}`;
    node.append(strong, status, detail);
  }

  setIndicators(state) {
    for (const [key, refs] of Object.entries(this.indicadores)) {
      const value = state[key] ?? STATUS.UNKNOWN;
      refs.dot.dataset.status = String(value).toLowerCase();
      refs.dot.textContent = STATUS_SYMBOL[value] ?? '○';
      refs.text.textContent = String(value);
    }
  }

  setPerformance(text) { this.refs.rendimiento.textContent = text; }

  setModeCEnabled(enabled, message = '') {
    this.refs.optC.disabled = !enabled;
    this.refs.btnHabilitarC.disabled = !enabled;
    this.refs.estadoModoC.textContent = message || (enabled
      ? 'Requisitos comprobados por el usuario; el servidor sigue siendo la autoridad.'
      : 'Bloqueado. Verificación de hardware pendiente; la aplicación no puede comprobar el apagado físico por sí sola.');
  }

  renderGestureTable(catalog) {
    const body = this.refs.tabla;
    body.textContent = '';
    if (!catalog) return;
    const rows = [
      ['Derecha', 'Cinco dedos, palma hacia cámara', 'AVANZAR', 1],
      ['Izquierda', 'Pulgar user-left, palma arriba', 'GIRAR_IZQUIERDA', 2],
      ['Izquierda', 'Cinco dedos, palma hacia cámara', 'RETROCEDER', 3],
      ['Izquierda', 'Pulgar user-right, palma abajo', 'GIRAR_DERECHA', 4],
      ['Derecha', 'Índice arriba', 'ACTIVAR_RUIDO', 5],
      ['Izquierda', 'Índice arriba', 'VELOCIDAD', 6],
      ['Izquierda', 'Pulgar arriba', 'LUZ', 8],
      ['Derecha', 'Pulgar user-left, palma abajo', 'GIRAR_PALA_IZQUIERDA', 9],
      ['Derecha', 'Pulgar user-right, palma arriba', 'GIRAR_PALA_DERECHA', 10],
      ['Ambas', 'Señal Spider-Man en ambas manos', 'APAGAR (solo local)', 11],
      ['Derecha', 'Palma abierta hacia techo / suelo', 'MIRAR_ARRIBA / MIRAR_ABAJO', '12 / 13'],
      ['Sistema', 'Puño, ausencia, pérdida, conflicto o botón', 'DETENER', 0],
      ['Sistema', 'DEMO', 'Deshabilitado', 7],
    ];
    for (const [hand, gesture, command, code] of rows) {
      const tr = document.createElement('tr');
      for (const value of [hand, gesture, command, code]) {
        const td = document.createElement('td');
        td.textContent = String(value);
        tr.appendChild(td);
      }
      body.appendChild(tr);
    }
  }

  renderEvent(entry) {
    if (entry === null) {
      this.refs.consola.textContent = '';
      return;
    }
    const li = document.createElement('li');
    const time = document.createElement('time');
    time.dateTime = new Date(entry.at).toISOString();
    time.textContent = new Date(entry.at).toLocaleTimeString('es-MX', { hour12: false });
    const level = document.createElement('span');
    level.dataset.level = entry.level;
    level.textContent = `[${entry.level.toUpperCase()}/${entry.origin}] `;
    const message = document.createElement('span');
    message.textContent = entry.message;
    li.append(time, level, message);
    if (entry.details !== null && entry.details !== undefined) {
      const pre = document.createElement('small');
      pre.textContent = ` ${JSON.stringify(entry.details)}`;
      li.appendChild(pre);
    }
    this.refs.consola.appendChild(li);
    while (this.refs.consola.children.length > LIMITS.eventLogSize) {
      this.refs.consola.removeChild(this.refs.consola.firstChild);
    }
  }
}
