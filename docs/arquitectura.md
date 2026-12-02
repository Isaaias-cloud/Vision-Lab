# Arquitectura

## 1. Principios

- **Núcleo puro:** `geometry.js`, `calibration.js`, `gesture-engine.js` y `command-controller.js` no usan DOM, cámara, Fetch, WebSocket, MediaPipe ni autenticación.
- **Adaptadores:** la red está detrás de `api-client.js`, `ws-client.js`, `simulation-adapter.js` y `RemoteCommandAdapter`.
- **Un solo movimiento activo:** sin colas, sin ráfagas, sin renovaciones superpuestas.
- **Generaciones:** cada solicitud lleva un generation; las respuestas tardías se descartan.
- **Aislamiento:** el laboratorio no modifica CONTROL, backend, RDS, firmware ni infraestructura.

## 2. Diagrama de capas

```mermaid
flowchart TB
  subgraph Navegador
    UI[ui.js · index.html · Bootstrap] --> APP[app.js · composición]
    CAM[camera.js] --> TRK[hand-tracker.js · MediaPipe 0.10.21]
    TRK --> REN[canvas-renderer.js]
    TRK --> GEO[geometry.js · puro]
    CAL[calibration.js · puro] --> GEST[gesture-engine.js · puro]
    GEO --> GEST
    GEST --> CTRL[command-controller.js · máquina de estados]
    CAT[command-catalog.js] --> CTRL
    CTRL --> SIM[simulation-adapter.js]
    CTRL --> RAPI[RemoteCommandAdapter]
    RAPI --> API[api-client.js]
    AUTH[auth-session.js · memoria] --> API
    API --> WS[ws-client.js · eventos]
    CONN[connectivity.js] --> API
    CONN --> WS
    LOG[event-log.js] --> UI
  end
  subgraph Externo
    BACK[FastAPI existente]
    RDS[(RDS MySQL)]
    ESP[ESP8266 · presencia reportada por WSS]
  end
  API -->|HTTPS| BACK
  WS -->|WSS| BACK
  BACK --> RDS
  BACK -.->|solo si hardware| ESP
```

## 3. Flujo de un gesto

```mermaid
sequenceDiagram
  participant V as video/camera
  participant M as MediaPipe
  participant G as gesture-engine
  participant C as command-controller
  participant A as adaptador
  participant B as backend

  V->>M: fotograma nuevo (requestAnimationFrame)
  M->>G: 21 landmarks/mano + handedness + world
  G->>C: interpretación (código semántico)
  C->>C: estabilidad 250 ms + arbitraje
  C->>A: sendInitial(id_comando resuelto)
  A->>B: POST /vehiculos/1/comando {MANUAL}
  B-->>A: 201 {entregado, id_ejecucion?}
  A-->>C: respuesta normalizada
  C->>C: si id_ejecucion válido, renovación secuencial 500 ms
  B-->>WS: nuevo_movimiento (cliente)
  Note over B,WS: entregado/estado_entrega ≠ ejecución física
```

## 4. Máquina de estados

```mermaid
stateDiagram-v2
  [*] --> DESARMADO
  DESARMADO --> CALIBRANDO: calibrar
  CALIBRANDO --> DESARMADO: fin/validación
  DESARMADO --> ARMADO: acción explícita
  ARMADO --> CONFIRMANDO_GESTO: candidato estable
  CONFIRMANDO_GESTO --> ARMADO: candidato cancelado
  CONFIRMANDO_GESTO --> SOLICITUD_PENDIENTE: 250 ms
  SOLICITUD_PENDIENTE --> EJECUTANDO: 201 válido
  SOLICITUD_PENDIENTE --> FALLO: error/respuesta inválida
  EJECUTANDO --> EJECUTANDO: renovación secuencial
  EJECUTANDO --> DETENIENDO: gesto perdido/conflicto/STOP
  DETENIENDO --> DESARMADO: STOP enviado
  FALLO --> DESARMADO
  ARMADO --> DETENIENDO: botón STOP / cambio / error
  EJECUTANDO --> DESARMADO: cámara cerrada/página oculta/sesión expirada
```

## 5. Responsabilidades por archivo

| Archivo | Responsabilidad |
|---|---|
| `camera.js` | getUserMedia (solo video), tracks, cierre, errores |
| `hand-tracker.js` | MediaPipe VIDEO, 2 manos, timestamps monotónicos, `close()` |
| `canvas-renderer.js` | 21 landmarks, conexiones, etiquetas, vector 0→9, espejo |
| `geometry.js` | Matemática pura, validación, dedos, normal 3D de palma |
| `calibration.js` | Neutral, referencia de orientación, umbrales, zona muerta/histéresis |
| `gesture-engine.js` | Clasificación determinista y arbitraje |
| `command-controller.js` | Estados, seguridad, arbitraje, renovación, generaciones |
| `command-catalog.js` | Catálogo dinámico y validación de códigos |
| `simulation-adapter.js` | Simulación local marcada, sin red |
| `api-client.js` | Fetch, timeout, errores, payloads, adaptador remoto |
| `ws-client.js` | WSS, eventos, reconexión, redacción |
| `auth-session.js` | Sesión JWT en memoria, refresh no concurrente |
| `connectivity.js` | Indicadores independientes con backoff |
| `event-log.js` | Buffer circular de 200, redacción |
| `ui.js` | Render accesible, sin innerHTML remoto |
| `app.js` | Composición, bucle rAF, control de modos |

## 6. Decisiones técnicas

1. **MediaPipe vendorificado:** bundle `0.10.21`, WASM y modelo locales; evita dependencias de CDN en tiempo de ejecución y es compatible con CSP (`wasm-unsafe-eval`). Versiones e hashes verificados por `scripts/verify-assets.mjs`.
2. **Sin Worker inicialmente:** límite configurable de 20 FPS; se mide FPS real antes de decidir. No se envía una solicitud por fotograma.
3. **Orientación:** la tabla CV-06.2.1 usa la normal 3D de la palma y una referencia neutral calibrada para distinguir cámara, techo y suelo. CV-06.2.3 corrige el winding de la normal únicamente para `LEFT` y usa esa misma normal corregida durante la calibración; `RIGHT` no se invierte. La utilidad histórica de profundidad se conserva para regresión, pero ya no decide la tabla de gestos.
4. **Handedness:** no se invierte etiquetas; la confianza de handedness no es confianza del gesto.
5. **Canvas alineado:** se dimensiona con `video.videoWidth/videoHeight`; la vista espejo se aplica solo al dibujo, no a la interpretación anatómica.
6. **Token en WSS:** se usa el contrato existente (`?token=`), con opción de subprotocolo; la URL autenticada nunca se registra.
