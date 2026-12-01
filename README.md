# IoT Vision Lab — Control gestual de excavadora

Laboratorio web **independiente** de visión por computadora para reconocer gestos de hasta dos manos y traducirlos en comandos compatibles con la plataforma IoT existente (FastAPI + ESP8266). **No modifica CONTROL, el backend, RDS ni el firmware.**

> **Estado actual:** CV-06.2.8 implementada en simulación local y pendiente de confirmación física. Cámara, dos manos, 42 landmarks, lateralidad, espejo, alineación, calibración, CV-06.2.3 y los códigos 12/13 fueron confirmados por el usuario; 2/10 fueron reportados como correctos pero alternaban con DETENER y deben repetirse; 5/6 son mejorables.

## Objetivo y alcance

- Reconocimiento de hasta 2 manos · 21 landmarks por mano.
- Interpretación geométrica y temporal determinista.
- Calibración personalizada, simulación local y diagnóstico remoto de solo lectura.
- Pruebas remotas de comandos sin hardware **bloqueadas** hasta autorización explícita.
- Reutilización futura del motor en CONTROL (documentada, no ejecutada).

**Fuera de alcance:** ejecución física, integración definitiva con CONTROL, creación de backend/BD, escritura directa en RDS, conexión a ESP8266/COM.

## Tecnologías

HTML5 semántico · CSS3 · Bootstrap 5.3.9 · JavaScript ES6+ módulos nativos · MediaPipe Tasks Vision 0.10.21 (vendorificado) · Canvas 2D · Fetch · WebSocket nativo · `getUserMedia` · `requestAnimationFrame` · `performance.now` · Node.js 20+ · `node:test` · Git · Vercel (preparado).

Sin React/Angular/Vue/Svelte. Sin servicios de producción propios.

## Árbol de archivos

```text
IoT_Vision_Lab/
├── index.html
├── README.md
├── package.json / package-lock.json
├── vercel.json / .gitignore
├── assets/
│   ├── css/styles.css · css/vendor/bootstrap.min.css
│   ├── icons/favicon.svg
│   ├── models/hand_landmarker.task
│   ├── wasm/vision_wasm_internal.{js,wasm} · vision_wasm_nosimd_internal.{js,wasm}
│   └── js/  app.js config.js camera.js hand-tracker.js canvas-renderer.js
│            geometry.js calibration.js gesture-engine.js command-controller.js
│            command-catalog.js simulation-adapter.js api-client.js ws-client.js
│            auth-session.js authorization.js connectivity.js event-log.js ui.js
│            vendor/vision_bundle.mjs
├── tests/ fixtures/hands.mjs + 10 archivos *.test.js
├── scripts/ serve.mjs check-secrets.mjs verify-assets.mjs
└── docs/ arquitectura.md auditoria-inicial.md contratos-api.md contratos-wss.md
         tabla-gestos.md seguridad.md pruebas.md rendimiento.md despliegue.md
         integracion-control.md evidencias/
```

## Instalación y comandos

```bash
npm ci                # opcional; dependencias fijadas, assets vendorificados
npm test              # regresión completa
npm run dev           # http://127.0.0.1:4173/
npm run verify:assets # hashes del modelo y WASM
npm run check:secrets # patrones de secretos
```

Node v24.13.1 y npm 11.8.0 verificados. La cámara requiere HTTPS o localhost.

## Modos de operación

| Modo | Comportamiento |
|---|---|
| **A — Simulación local** (predeterminado) | Sin red, sin WSS, catálogo `9000+código` marcado como simulado, eventos `simulated: true` |
| **B — Diagnóstico remoto** | Requiere login autorizado; API/RDS, catálogo real y WSS; **no envía movimientos ni arma** |
| **C — Pruebas sin hardware** | Bloqueado hasta verificaciones y confirmaciones; DETENER si aparece dispositivo |

## Uso de cámara y calibración

1. «Iniciar cámara» (permiso explícito; nunca automático).
2. La calibración automática comienza con ambas manos neutrales; «Calibrar» también captura una mano visible por vez con el control desarmado.
3. Ajustar parámetros si hace falta; cualquier cambio desarma y cancela.
4. «Habilitar envío» solo cuando exista una intención confirmada de controlar.
5. «DETENER» (o Escape) siempre disponible y prioritario.

El panel «Diagnóstico CV opcional» permanece oculto por defecto y solo muestra métricas derivadas efímeras para depurar dedos, ángulos, normal, orientación y rechazo.

La calibración guarda **solo números**; se puede eliminar. No se guardan imágenes ni landmarks biométricos.

## Gestos

Ver `docs/tabla-gestos.md`. La tabla asigna 1–4 a patrones específicos de ambas manos, 5–6 y 8–10 a índice/pulgar, 12/13 al pulgar derecho vertical y 11 a Spider-Man con ambas manos únicamente en simulación local. En CV-06.2.8, 2/10 combinan dorso, dirección exterior, separación normalizada y evidencia de flexión por dedo; el umbral global de puño permanece en 0.72 y un puño ambiguo sigue priorizando DETENER. El diagnóstico muestra el motivo. El código 7 permanece reservado. Puño, ausencia, conflicto, pérdida y botón producen DETENER (0).

## Seguridad, REST y WSS

- Tokens JWT en memoria; renovación automática con refresh serializado; sin localStorage para credenciales; sin secretos en repositorio.
- El rol recibido por `/auth/me` se muestra, pero nunca concede permisos por sí solo. El catálogo autorizado y WSS son veredictos del backend.
- Estados visibles: sin autenticar, autenticado, sin verificar, acceso autorizado, denegado, sesión expirada y conflicto de conexión.
- `POST /vehiculos/{id}/comando` con `{id_comando, conectado, origen}`; renovación con `origen: "RENOVACION_MANUAL"` + `id_ejecucion` **emitido por el servidor**; DETENER sin token.
- `WSS /ws/vehiculo/{id}?token=<JWT>`; eventos validados; sin `device_token`.
- HTTP 201 ≠ evento WSS ≠ entrega ≠ ejecución física.
- Contratos completos y evidencia: `docs/contratos-api.md`, `docs/contratos-wss.md`.

## Limitaciones

- No se ejecutó login real ni se validaron REST/WSS autenticados contra producción.
- La API pública, su CORS y sus permisos efectivos dependen de FastAPI; el frontend no sustituye `require_vehicle_access`.
- CORS del dominio Vercel no autorizado (pendiente de autorización).
- Concurrencia multi-worker del backend pendiente de corrección externa.
- Sin pruebas físicas de cámara/gestos ni REST/WSS en producción.
- No publicado todavía en GitHub Pages/Vercel; `.nojekyll` y rutas relativas preparan el sitio para GitHub Pages bajo subdirectorio.

## Solución de problemas

| Síntoma | Causa probable / acción |
|---|---|
| Permiso denegado | Habilitar cámara en el navegador; recargar |
| Cámara ocupada | Cerrar otra aplicación; usar «Cerrar cámara» y reintentar |
| CORS / 403 remoto | Origen no autorizado en `CORS_ORIGINS`; no usar proxies |
| «Sin sesión» | Iniciar sesión con cuenta autorizada; token en memoria |
| «Acceso denegado» | FastAPI rechazó el vehículo o recurso; no habilitar el modo remoto |
| «Sesión expirada» | Renovación fallida o JWT revocado; volver a iniciar sesión manualmente |
| «Conflicto de conexión» | WSS rechazó una sesión duplicada (`4409`) |
| WSS cerrado 4401/4403 | Token inválido/revocado o rol sin acceso al vehículo |
| `entregado: false` | Sin hardware conectado; no implica movimiento |
| Mode C bloqueado | Faltan confirmaciones, WSS, API/RDS o catálogo real |

## Despliegue

Ver `docs/despliegue.md`. Preparado para Vercel estático; **no publicado**. Requiere autorización y autenticación oficial del usuario.

## Créditos e integración futura

Desarrollado por **Isaaias Arrieta Prado · 2026**. Propuesta de reutilización en CONTROL: `docs/integracion-control.md`.
