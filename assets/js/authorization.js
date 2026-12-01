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
 * backend y todos los requisitos operativos permiten el modo remoto.
 */
export function canUseRemoteCommands({
  authorization = AUTHORIZATION_STATES.UNVERIFIED,
  authenticated = false,
  apiOk = false,
  rdsConnected = false,
  wssOpen = false,
  deviceDisconnected = false,
  calibrated = false,
  catalogReal = false,
  confirmations = false,
} = {}) {
  return authorization === AUTHORIZATION_STATES.AUTHORIZED
    && authenticated && apiOk && rdsConnected && wssOpen
    && deviceDisconnected && calibrated && catalogReal && confirmations;
}
