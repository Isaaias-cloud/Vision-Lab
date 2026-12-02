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
  [MODES.REMOTE_DEMO]: ['◎', 'Demostración remota'],
  [MODES.REMOTE_COMMANDS]: ['▣', 'Control real supervisado'],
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
      authScreen: el('auth-screen'), appShell: el('app-shell'), loginButton: el('btn-login'),
      loginFeedback: el('login-feedback'), passwordInput: el('input-password'),
      passwordToggle: el('btn-toggle-password'), vehicleSelect: el('sel-vehiculo'),
      vehicleState: el('estado-vehiculos'), user: el('auth-user'), headerDevice: el('header-device-state'),
      activeMode: el('active-mode'), codigo: el('valor-codigo'), ack: el('valor-ack'),
      badgeModo: el('badge-modo'), badgeAuth: el('badge-auth'),
      badgeAutorizacion: el('badge-autorizacion'),
      badgeVehiculo: el('badge-vehiculo'), badgeEstado: el('badge-estado'),
      overlay: el('overlay-estado'), rendimiento: el('rendimiento'),
      calibracion: el('valor-calibracion'), gesto: el('valor-gesto'),
      candidato: el('valor-candidato'), solicitado: el('valor-solicitado'),
      http: el('valor-http'), wss: el('valor-wss'), entrega: el('valor-entrega'),
      entregaDetalle: el('valor-entrega-detalle'), armHint: el('estado-armado'),
      izquierda: el('readout-izquierda'), derecha: el('readout-derecha'),
      consola: el('consola'), tabla: el('tabla-gestos').querySelector('tbody'),
      diagnosticoCheck: el('chk-diagnostico'), diagnosticoPanel: el('panel-diagnostico'),
      diagManos: el('diag-manos'), diagDedosIzquierda: el('diag-dedos-izquierda'),
      diagDedosDerecha: el('diag-dedos-derecha'), diagPalmaIzquierda: el('diag-palma-izquierda'),
      diagPalmaDerecha: el('diag-palma-derecha'), diagCandidato: el('diag-candidato'),
      diagPulgarIzquierda: el('diag-pulgar-izquierda'), diagPulgarDerecha: el('diag-pulgar-derecha'),
      diagEstabilidad: el('diag-estabilidad'), diagTemporal: el('diag-temporal'), diagRechazo: el('diag-rechazo'),
      diagIntencion: el('diag-intencion'), diagEjecucion: el('diag-ejecucion'), diagInicial: el('diag-inicial'),
      diagParada: el('diag-parada'), diagFrontera: el('diag-frontera'), diagTiempos: el('diag-tiempos'),
      diagTardias: el('diag-tardias'),
      ultimaDeshabilitacion: el('diag-ultima-deshabilitacion'), transiciones: el('diag-transiciones'),
      selModo: el('sel-modo'),
      fullscreenBar: el('camera-fullscreen-bar'), fullscreenActiveCommand: el('fullscreen-active-command'),
      fullscreenRequestedCommand: el('fullscreen-requested-command'), fullscreenGesture: el('fullscreen-gesture'),
      fullscreenCode: el('fullscreen-code'), fullscreenDelivery: el('fullscreen-delivery'),
      fullscreenAck: el('fullscreen-ack'), fullscreenMode: el('fullscreen-mode'),
      fullscreenDevice: el('fullscreen-device'), fullscreenArmState: el('fullscreen-arm-state'),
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
    this.refs.activeMode.textContent = `Modo activo: ${label}`;
    this.refs.selModo.value = mode;
    this.refs.fullscreenMode.textContent = `Modo: ${label}`;
  }

  setAuth(authenticated, profile = null) {
    const node = this.refs.badgeAuth;
    node.dataset.status = authenticated ? 'ok' : 'off';
    node.textContent = authenticated
      ? `◇ Autenticación: ${Array.isArray(profile?.roles) ? profile.roles.join(', ') : 'sesión activa'}`
      : '◇ Autenticación: Sin sesión';
    this.refs.user.textContent = authenticated
      ? `${profile?.nombre ?? profile?.email ?? 'Sesión activa'} · ${Array.isArray(profile?.roles) ? profile.roles.join(', ') : '—'}`
      : 'Sin sesión';
  }

  setAuthenticatedView(authenticated) {
    const value = Boolean(authenticated);
    this.refs.authScreen.hidden = value;
    this.refs.appShell.hidden = !value;
    if (!value) this.refs.loginButton?.focus?.();
  }

  setLoginBusy(busy) {
    const value = Boolean(busy);
    this.refs.loginButton.disabled = value;
    this.refs.loginButton.textContent = value ? 'Autenticando…' : 'Iniciar sesión';
  }

  setLoginFeedback(message = '', status = '') {
    this.refs.loginFeedback.textContent = String(message ?? '');
    this.refs.loginFeedback.dataset.status = status;
  }

  setPasswordVisible(visible) {
    const value = Boolean(visible);
    this.refs.passwordInput.type = value ? 'text' : 'password';
    this.refs.passwordToggle.textContent = value ? 'Ocultar' : 'Mostrar';
    this.refs.passwordToggle.setAttribute('aria-label', `${value ? 'Ocultar' : 'Mostrar'} contraseña`);
    this.refs.passwordToggle.setAttribute('aria-pressed', String(value));
  }

  renderVehicles(vehicles, selectedId = null) {
    const select = this.refs.vehicleSelect;
    select.textContent = '';
    if (!Array.isArray(vehicles) || vehicles.length === 0) {
      const option = document.createElement('option');
      option.value = '';
      option.textContent = 'Sin vehículos autorizados';
      select.append(option);
      select.disabled = true;
      return;
    }
    for (const vehicle of vehicles) {
      const option = document.createElement('option');
      option.value = String(vehicle.id_vehiculo);
      option.textContent = `${vehicle.vehiculo_nombre} · ${vehicle.modelo_nombre ?? vehicle.modelo_clave ?? 'modelo'} · ${vehicle.estado}`;
      option.title = vehicle.identificador_unico ?? '';
      option.selected = Number(vehicle.id_vehiculo) === Number(selectedId);
      select.append(option);
    }
    select.disabled = false;
  }

  setVehicleAvailability(message, status = '') {
    this.refs.vehicleState.textContent = String(message ?? '');
    this.refs.vehicleState.dataset.status = status;
  }

  resetVehicleReadouts() {
    this.setVehicle(null);
    this.setInterpretation(null);
    this.setRequested(null);
    this.setHttp('—');
    this.setWs('—');
    this.setAck('—');
    this.setEntrega('Sin verificar');
    this.setReadout('left', {});
    this.setReadout('right', {});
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

  setVehicle(id, name = '', detail = '') {
    this.refs.badgeVehiculo.textContent = id
      ? `▣ Vehículo: ${id}${name ? ` · ${name}` : ''}${detail ? ` · ${detail}` : ''}`
      : '▣ Vehículo: sin selección';
  }

  setState(snapshot) {
    const [symbol, label, status] = STATE_LABELS[snapshot.state] ?? ['?', String(snapshot.state), 'off'];
    const node = this.refs.badgeEstado;
    node.dataset.status = status;
    node.textContent = `${symbol} Estado: ${label}`;
    this.setOverlay(label, status, snapshot.reason);
    this.refs.fullscreenArmState.textContent = `Estado: ${label}`;
    const lastDisable = snapshot?.lastDisable;
    this.refs.ultimaDeshabilitacion.textContent = lastDisable
      ? `${lastDisable.at} · ${lastDisable.reason} · ${lastDisable.stopType}`
      : '—';
    const transitions = snapshot?.transitionLog ?? [];
    this.refs.transiciones.textContent = transitions.length
      ? transitions.map((entry) => JSON.stringify(entry)).join('\n')
      : '—';
    this.refs.diagIntencion.textContent = snapshot?.manualDisabled
      ? 'DESHABILITADA explícitamente'
      : snapshot?.armed ? 'HABILITADA' : 'NO HABILITADA';
    this.refs.diagEjecucion.textContent = `${snapshot?.state ?? '—'} · ${snapshot?.reason ?? '—'}`;
    this.refs.diagInicial.textContent = snapshot?.pendingInitial
      ? `#${snapshot.pendingInitial.id} · código ${snapshot.pendingInitial.code} · vehículo ${snapshot.pendingInitial.vehicleId}`
      : 'Ninguna';
    this.refs.diagParada.textContent = snapshot?.pendingStop
      ? `#${snapshot.pendingStop.id} · vehículo ${snapshot.pendingStop.vehicleId} · código ${snapshot.pendingStop.code}`
      : snapshot?.lastStopCompleted
        ? `Última #${snapshot.lastStopCompleted.id} · REST ${snapshot.lastStopCompleted.transportAccepted ? 'aceptado' : 'no aceptado'} · ${snapshot.lastStopCompleted.confirmation ?? 'sin confirmación'}`
        : 'Ninguna';
    this.refs.diagFrontera.textContent = snapshot?.runtimeDiagnostics?.ackBoundary ?? '—';
    this.refs.diagTiempos.textContent = snapshot?.runtimeDiagnostics?.stopDuration ?? '—';
    this.refs.diagTardias.textContent = String(snapshot?.runtimeDiagnostics?.lateResponses ?? 0);
  }

  diagnosticText() {
    return [
      `Última deshabilitación: ${this.refs.ultimaDeshabilitacion.textContent}`,
      'Transiciones:',
      this.refs.transiciones.textContent,
      `Intención: ${this.refs.diagIntencion.textContent}`,
      `Ejecución: ${this.refs.diagEjecucion.textContent}`,
      `Solicitud inicial: ${this.refs.diagInicial.textContent}`,
      `Parada: ${this.refs.diagParada.textContent}`,
      `Frontera ACK: ${this.refs.diagFrontera.textContent}`,
      `Duración de parada: ${this.refs.diagTiempos.textContent}`,
      `Respuestas tardías: ${this.refs.diagTardias.textContent}`,
    ].join('\n');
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
    this.refs.fullscreenGesture.textContent = `Gesto detectado: ${interpretation?.interpretation ?? '—'}`;
  }

  setDiagnosticEnabled(enabled) {
    const value = Boolean(enabled);
    this.refs.diagnosticoPanel.hidden = !value;
    this.refs.diagnosticoCheck.checked = value;
    this.refs.diagnosticoCheck.setAttribute('aria-expanded', String(value));
  }

  setDiagnostic(interpretation, controllerSnapshot = null, now = 0) {
    const diagnostic = interpretation?.diagnostic;
    if (!diagnostic) return;
    const handText = (hand) => {
      if (!hand?.detected) return 'sin seguimiento';
      return `${hand.handedness} · ${hand.orientationBand ?? hand.orientation} · ${hand.gesture} · código ${hand.code ?? '—'}`;
    };
    const fingersText = (hand) => {
      if (!hand?.detected) return '—';
      return Object.entries(hand.fingers ?? {}).map(([key, value]) => {
        const ratio = Number.isFinite(value.ratio) ? value.ratio.toFixed(2) : '—';
        const angle = Number.isFinite(value.proximalAngle) && Number.isFinite(value.distalAngle)
          ? `${value.proximalAngle.toFixed(0)}/${value.distalAngle.toFixed(0)}°` : '—';
        const dorsalBand = hand.orientation === 'DORSO' || hand.dorsalOblique;
        const world = dorsalBand && Number.isFinite(value.worldRatio)
          ? ` · 3D=${value.worldCurled ? 'FLEXIONADO' : 'NO FLEXIONADO'} r3=${value.worldRatio.toFixed(2)}` : '';
        const dorsal = dorsalBand
          ? ` · dorsal=${hand.dorsalFingerEvidence?.find((finger) => finger.key === key)?.evidence ? 'OK' : 'NO'}` : '';
        return `${key}:${value.status} r=${ratio} a=${angle}${world}${dorsal}`;
      }).join(' · ');
    };
    const palmText = (hand) => {
      if (!hand?.detected) return '—';
      const formatNormal = (normal) => normal && [normal.x, normal.y, normal.z].every(Number.isFinite)
        ? `(${normal.x.toFixed(2)}, ${normal.y.toFixed(2)}, ${normal.z.toFixed(2)})` : '—';
      const raw = formatNormal(hand.palmNormalRaw);
      const corrected = formatNormal(hand.palmNormal);
      const angle = Number.isFinite(hand.palmAngleDegrees) ? `${hand.palmAngleDegrees.toFixed(1)}°` : '—';
      const similarity = Number.isFinite(hand.palmNormalSimilarity) ? ` · sim=${hand.palmNormalSimilarity.toFixed(2)}` : '';
      return `${hand.orientationBand ?? hand.orientation} · ángulo=${angle} · cruda=${raw} · corregida=${corrected}${similarity}`;
    };
    const thumbText = (hand) => {
      if (!hand?.detected) return '—';
      const vector = hand.thumbVector && [hand.thumbVector.x, hand.thumbVector.y].every(Number.isFinite)
        ? `(${hand.thumbVector.x.toFixed(2)}, ${hand.thumbVector.y.toFixed(2)})` : '—';
      const angle = Number.isFinite(hand.thumbAngleDegrees) ? `${hand.thumbAngleDegrees.toFixed(1)}°` : '—';
      const local = hand.thumbLocalVector && [hand.thumbLocalVector.x, hand.thumbLocalVector.y].every(Number.isFinite)
        ? `(${hand.thumbLocalVector.x.toFixed(2)}, ${hand.thumbLocalVector.y.toFixed(2)})` : '—';
      const tolerance = Number.isFinite(hand.thumbDorsumToleranceDegrees)
        ? ` · tolerancia dorsal=${hand.thumbDorsumToleranceDegrees.toFixed(1)}°` : '';
      const obliqueTolerance = Number.isFinite(hand.thumbDorsumObliqueMinLateralRatio)
        ? ` · oblicuo lateral≥${hand.thumbDorsumObliqueMinLateralRatio.toFixed(2)}` : '';
      const verticalAngle = Number.isFinite(hand.thumbVerticalAngleDegrees)
        ? `${hand.thumbVerticalAngleDegrees.toFixed(1)}°` : '—';
      const verticalRatio = Number.isFinite(hand.thumbVerticalLateralRatio)
        ? `r=${hand.thumbVerticalLateralRatio.toFixed(2)}` : 'r=—';
      const verticalZone = Number.isFinite(hand.thumbVerticalMaxLateralRatio)
        ? `zona≤${hand.thumbVerticalMaxLateralRatio.toFixed(2)}` : 'zona=—';
      const fold = hand.thumbFoldMetrics;
      const cluster = Number.isFinite(fold?.tipToFingerClusterRatio)
        ? `separación puño=${fold.tipToFingerClusterRatio.toFixed(2)}` : 'separación puño=—';
      const indexDistance = Number.isFinite(fold?.tipToIndexRatio)
        ? ` · separación índice=${fold.tipToIndexRatio.toFixed(2)}` : '';
      const dorsal = hand.orientation === 'DORSO' || hand.dorsalOblique
        ? ` · exterior dorsal=${hand.dorsalExteriorEvidence ? 'VÁLIDO' : 'RECHAZADO'}` : '';
      return `estado=${hand.thumbState ?? '—'} · evidencia=${hand.thumbExtendedEvidence ? 'EXTENDIDO' : 'NO concluyente'} · ${cluster}${indexDistance}${dorsal} · vector=${vector} · dirección=${hand.thumbDirection ?? '—'} · ángulo=${angle} · vertical=${hand.thumbVerticalDirection ?? '—'} ${verticalAngle} ${verticalRatio} ${verticalZone} · local=${local} · ${hand.thumbLocalDirection ?? '—'}${tolerance}${obliqueTolerance}`;
    };
    const left = diagnostic.hands?.left;
    const right = diagnostic.hands?.right;
    const candidate = diagnostic.candidate;
    const since = controllerSnapshot?.candidate?.since;
    const fallbackStability = Number.isFinite(since) && Number.isFinite(now) ? Math.max(0, now - since) : 0;
    const stability = Number.isFinite(controllerSnapshot?.stabilizationMs)
      ? Math.max(0, controllerSnapshot.stabilizationMs) : fallbackStability;
    const rejection = candidate?.code !== null && candidate?.code !== 0
      ? (diagnostic.optionalMissing?.length
        ? `Mano ${diagnostic.optionalMissing.join(', ')} ausente; no requerida`
        : '—')
      : [left?.rejectionReason, right?.rejectionReason].filter(Boolean).join(' · ') || '—';
    this.refs.diagManos.textContent = `${handText(left)} | ${handText(right)}`;
    this.refs.diagDedosIzquierda.textContent = fingersText(left);
    this.refs.diagDedosDerecha.textContent = fingersText(right);
    this.refs.diagPulgarIzquierda.textContent = thumbText(left);
    this.refs.diagPulgarDerecha.textContent = thumbText(right);
    this.refs.diagPalmaIzquierda.textContent = palmText(left);
    this.refs.diagPalmaDerecha.textContent = palmText(right);
    this.refs.diagCandidato.textContent = `${candidate?.gesture ?? '—'} · código ${candidate?.code ?? '—'} · ${candidate?.reason ?? '—'}`;
    this.refs.diagEstabilidad.textContent = `${stability.toFixed(0)} ms / objetivo 250 ms`;
    this.refs.diagTemporal.textContent = controllerSnapshot?.stabilizationReason ?? 'Sin instantánea temporal';
    this.refs.diagRechazo.textContent = rejection;
  }

  setCandidate(snapshot) {
    this.refs.candidato.textContent = snapshot?.candidate
      ? `${snapshot.candidate.code} (estabilizando)`
      : '—';
    this.refs.fullscreenRequestedCommand.textContent = snapshot?.candidate
      ? `Solicitado: código ${snapshot.candidate.code} (estabilizando)`
      : 'Solicitado: —';
  }

  setRequested(command) {
    this.refs.solicitado.textContent = command ? `${command.nombre} · id=${command.id_comando}` : '—';
    this.refs.codigo.textContent = command ? String(command.codigo) : '—';
    this.refs.fullscreenActiveCommand.textContent = command ? `Activo: ${command.nombre}` : 'Sin comando activo';
    this.refs.fullscreenCode.textContent = `Código: ${command?.codigo ?? '—'}`;
  }

  setHttp(text) { this.refs.http.textContent = String(text ?? '—'); }
  setWs(text) { this.refs.wss.textContent = String(text ?? '—'); }
  setAck(text) {
    const value = String(text ?? '—');
    this.refs.ack.textContent = value;
    this.refs.fullscreenAck.textContent = `ACK: ${value}`;
  }
  isAckReceived() { return this.refs.ack.textContent.startsWith('ACK recibido'); }
  setEntrega(text) {
    const value = String(text ?? 'Sin verificar');
    this.refs.entrega.textContent = value;
    this.refs.entregaDetalle.textContent = value;
    this.refs.fullscreenDelivery.textContent = `Entrega: ${value}`;
  }
  setFullscreenActive(active) {
    this.refs.fullscreenBar.setAttribute('aria-hidden', String(!active));
  }
  setArmHint(text, status = '') {
    this.refs.armHint.textContent = String(text ?? '');
    this.refs.armHint.dataset.status = status;
  }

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
    this.refs.headerDevice.textContent = `ESP8266: ${String(state.device ?? STATUS.UNKNOWN)}`;
    this.refs.fullscreenDevice.textContent = `ESP8266: ${String(state.device ?? STATUS.UNKNOWN)}`;
  }

  setPerformance(text) { this.refs.rendimiento.textContent = text; }

  renderGestureTable(catalog) {
    const body = this.refs.tabla;
    body.textContent = '';
    if (!catalog) return;
    const rows = [
      ['Derecha', 'Cinco dedos, palma hacia cámara', 'AVANZAR', 1],
      ['Izquierda', 'Pulgar exterior user-left, dorso hacia cámara', 'GIRAR_IZQUIERDA', 2],
      ['Izquierda', 'Cinco dedos, palma hacia cámara', 'RETROCEDER', 3],
      ['Izquierda', 'Pulgar interior user-right, palma hacia cámara', 'GIRAR_DERECHA', 4],
      ['Derecha', 'Índice arriba', 'ACTIVAR_RUIDO', 5],
      ['Izquierda', 'Índice arriba', 'VELOCIDAD', 6],
      ['Izquierda', 'Pulgar arriba', 'LUZ', 8],
      ['Derecha', 'Pulgar interior hacia la izquierda, palma hacia cámara', 'GIRAR_PALA_IZQUIERDA', 9],
      ['Derecha', 'Pulgar exterior hacia la derecha, dorso hacia cámara', 'GIRAR_PALA_DERECHA', 10],
      ['Ambas', 'Señal Spider-Man en ambas manos', 'APAGAR (solo local)', 11],
      ['Derecha', 'Pulgar arriba / abajo, cuatro dedos flexionados', 'MIRAR_ARRIBA / MIRAR_ABAJO', '12 / 13'],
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
