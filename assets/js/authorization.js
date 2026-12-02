/** Estado de autorización remoto. El backend conserva la autoridad. */

export const AUTHORIZATION_STATES = Object.freeze({
  UNAUTHENTICATED: 'SIN_AUTENTICAR',
  AUTHENTICATED: 'AUTENTICADO',
  UNVERIFIED: 'SIN_VERIFICAR',
  AUTHORIZED: 'AUTORIZADO',
  DENIED: 'DENEGADO',
  EXPIRED: 'EXPIRADA',
  CONFLICT: 'CONFLICTO',
});

export function authorizationFromHttpStatus(status) {
  if (status === 401) return AUTHORIZATION_STATES.EXPIRED;
  if (status === 403 || status === 404) return AUTHORIZATION_STATES.DENIED;
  if (status === 409) return AUTHORIZATION_STATES.CONFLICT;
  return AUTHORIZATION_STATES.UNVERIFIED;
}

export function authorizationFromWsClose(code) {
  if (code === 4401) return AUTHORIZATION_STATES.EXPIRED;
  if (code === 4403) return AUTHORIZATION_STATES.DENIED;
  if (code === 4409) return AUTHORIZATION_STATES.CONFLICT;
  return AUTHORIZATION_STATES.UNVERIFIED;
}

/**
 * El rol nunca concede acceso por sí mismo: solo un resultado autorizado del
 * backend y los requisitos de transporte permiten seleccionar el modo remoto.
 * La calibración y el armado explícito son compuertas del control gestual, no
 * requisitos para abrir el canal autenticado.
 */
export function canUseRemoteCommands({
  authorization = AUTHORIZATION_STATES.UNVERIFIED,
  authenticated = false,
  apiOk = false,
  rdsConnected = false,
  wssOpen = false,
  deviceConnected = false,
  calibrated = false,
  catalogReal = false,
  confirmations = false,
} = {}) {
  return authorization === AUTHORIZATION_STATES.AUTHORIZED
    && authenticated && apiOk && rdsConnected && wssOpen
    && deviceConnected && catalogReal;
}

export function canUseRemoteDemo({
  authorization = AUTHORIZATION_STATES.UNVERIFIED,
  authenticated = false,
  apiOk = false,
  rdsConnected = false,
  wssOpen = false,
  deviceConnected = false,
  calibrated = false,
  catalogReal = false,
  blocked = false,
} = {}) {
  return authorization === AUTHORIZATION_STATES.AUTHORIZED
    && authenticated && apiOk && rdsConnected && wssOpen
    && calibrated && catalogReal && !deviceConnected && !blocked;
}
