/**
 * Configuración central del laboratorio. Sin secretos, sin tokens embebidos.
 * Los valores remotos son referencia inicial: auditar en docs/contratos-*.md.
 */

export const PROJECT_CONFIG = Object.freeze({
  appName: 'IoT Vision Lab',

  apiBaseUrl: 'https://api-iot-26.duckdns.org',
  wsBaseUrl: 'wss://api-iot-26.duckdns.org',

  vehicleId: 1,
  vehicleName: 'Excavadora IoT',
  expectedApiVersion: '2.1.0',

  swaggerUrl: 'https://api-iot-26.duckdns.org/docs',
  openApiUrl: 'https://api-iot-26.duckdns.org/openapi.json',

  commandMethod: 'POST',
  commandPath: '/vehiculos/{id}/comando',
  remoteDemoCommandPath: '/vehiculos/{id}/demo-remota/comando',
  vehicleWsPath: '/ws/vehiculo/{id}',
  healthPath: '/health',
  databaseHealthPath: '/health/db',

  authType: 'JWT_BEARER',
  defaultMode: 'LOCAL_SIMULATION',
  initialArmed: false,
  diagnosticsEnabled: false,

  stopCode: 0,
  reservedCodes: Object.freeze([7]),
  excludedCodes: Object.freeze([11]),
  localOnlyCodes: Object.freeze([11]),

  gestureStableMs: 250,
  trackingLostMs: 200,
  manualRenewalMs: 500,
  deviceAuthorizationWindowMs: 1500,
});

/** Modos de operación estrictamente diferenciados. */
export const MODES = Object.freeze({
  LOCAL_SIMULATION: 'LOCAL_SIMULATION',
  REMOTE_DIAGNOSTIC: 'REMOTE_DIAGNOSTIC',
  REMOTE_DEMO: 'REMOTE_DEMO',
  REMOTE_COMMANDS: 'REMOTE_COMMANDS',
});

/** Estados de la máquina de estados del controlador. */
export const CONTROL_STATES = Object.freeze({
  DISARMED: 'DESARMADO',
  CALIBRATING: 'CALIBRANDO',
  ARMED: 'ARMADO',
  CONFIRMING: 'CONFIRMANDO_GESTO',
  PENDING: 'SOLICITUD_PENDIENTE',
  EXECUTING: 'EJECUTANDO',
  STOPPING: 'DETENIENDO',
  FAILED: 'FALLO',
});

/** Versiones exactas y fijadas; los archivos están vendorificados. */
export const MEDIAPIPE = Object.freeze({
  packageVersion: '0.10.21',
  // bundleUrl se resuelve desde assets/js/hand-tracker.js; el resto desde la raíz.
  bundleUrl: './vendor/vision_bundle.mjs',
  wasmFileset: Object.freeze({
    wasmLoaderPath: './assets/wasm/vision_wasm_internal.js',
    wasmBinaryPath: './assets/wasm/vision_wasm_internal.wasm',
  }),
  modelAssetPath: './assets/models/hand_landmarker.task',
  runningMode: 'VIDEO',
  numHands: 2,
  minHandDetectionConfidence: 0.5,
  minHandPresenceConfidence: 0.5,
  minTrackingConfidence: 0.5,
  maxInferenceFps: 20,
});

export const LIMITS = Object.freeze({
  eventLogSize: 200,
  requestTimeoutMs: 8000,
  connectivityIntervalMs: 60000,
  connectivityBackoffMaxMs: 240000,
  wsReconnectBaseMs: 1000,
  wsReconnectMaxMs: 15000,
  wsReconnectMaxAttempts: 6,
});

/** Plantilla local de referencia; jamás se usa como sustituto del catálogo real. */
export const REFERENCE_CATALOG = Object.freeze([
  { code: 0, nombre: 'DETENER' },
  { code: 1, nombre: 'AVANZAR' },
  { code: 2, nombre: 'GIRAR_IZQUIERDA' },
  { code: 3, nombre: 'RETROCEDER' },
  { code: 4, nombre: 'GIRAR_DERECHA' },
  { code: 5, nombre: 'ACTIVAR_RUIDO' },
  { code: 6, nombre: 'VELOCIDAD' },
  { code: 7, nombre: 'DEMO' },
  { code: 8, nombre: 'LUZ' },
  { code: 9, nombre: 'GIRAR_PALA_IZQUIERDA' },
  { code: 10, nombre: 'GIRAR_PALA_DERECHA' },
  { code: 11, nombre: 'APAGAR' },
  { code: 12, nombre: 'MIRAR_ARRIBA' },
  { code: 13, nombre: 'MIRAR_ABAJO' },
]);

/** Parámetros de gestureDefaults; valores iniciales experimentales. */
export const GESTURE_DEFAULTS = Object.freeze({
  stableMs: 250,
  trackingLostMs: 200,
  deadZoneDegrees: 15,
  hysteresisDegrees: 7,
  pinchEnterRatio: 0.25,
  pinchExitRatio: 0.35,
  depthEnter: 0.28,
  depthExit: 0.18,
  fingerExtensionRatio: 0.88,
  fingerCurlRatio: 0.72,
  fingerNaturalExtensionRatio: 0.80,
  fingerMinJointAngleDegrees: 120,
  thumbMinJointAngleDegrees: 108,
  dorsumFingerCurlRatio: 0.78,
  dorsumFingerMaxJointAngleDegrees: 150,
  verticalThumbMaxLateralRatio: 0.65,
  fistThumbMaxClusterRatio: 0.72,
  dorsumExteriorMinClusterRatio: 0.55,
  dorsumCombinedFingerRatio: 0.90,
  dorsumCombinedFingerMaxProximalAngleDegrees: 110,
  dorsumObliqueMaxSimilarity: -0.40,
  dorsumObliqueMinVerticalComponent: 0.45,
  dorsumObliqueMinLateralComponent: 0.06,
  dorsumObliqueMinLateralRatio: 0.20,
  depthWorldWeight: 0.6,
  depthScaleWeight: 0.4,
});

export function commandPath(vehicleId) {
  return PROJECT_CONFIG.commandPath.replace('{id}', encodeURIComponent(String(vehicleId)));
}

export function remoteDemoCommandPath(vehicleId) {
  return PROJECT_CONFIG.remoteDemoCommandPath.replace('{id}', encodeURIComponent(String(vehicleId)));
}

export function vehicleWsPath(vehicleId) {
  return PROJECT_CONFIG.vehicleWsPath.replace('{id}', encodeURIComponent(String(vehicleId)));
}

export function resolveEnvironment(search = '') {
  const forced = new URLSearchParams(search).get('env');
  return forced === 'local' || forced === 'production' ? forced : 'local';
}
