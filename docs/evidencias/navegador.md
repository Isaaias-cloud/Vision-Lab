# Evidencia — verificación en navegador

**Entorno:** Chromium integrado en OpenCode · servidor local `http://127.0.0.1:4173/` (`npm run dev`) · 2026-11-30.

## Resultados observados

| Comprobación | Resultado |
|---|---|
| Carga de `index.html` y módulos ES6 | Correcta; título y contenido visibles |
| Errores de consola JavaScript | **0** |
| Modo inicial | `LOCAL_SIMULATION` |
| Estado inicial | `DESARMADO`, cámara apagada (`video.readyState = 0`) |
| Botones obligatorios presentes | 17 botones verificados por DOM |
| Tabla de gestos | 8 filas renderizadas |
| Opción modo C | Deshabilitada; mensaje de bloqueo visible |
| Lighthouse accesibilidad | **1.00** (tras corregir contraste) |
| Lighthouse buenas prácticas | **1.00** |
| Lighthouse SEO | **1.00** |
| Desbordamiento horizontal a 1000 px | No (`scrollWidth 985`, `innerWidth 1000`) |

## Interacciones verificadas

1. `btn-armar`: estado pasó de `DESARMADO` a `ARMADO` (armado explícito).
2. `btn-stop`: estado volvió a `DESARMADO`; se registró `DETENER explícito solicitado`.
3. Formulario de parámetros con `pinchEnter=0.5`, `pinchExit=0.35`: rechazado con `pinchExitRatio debe ser mayor que pinchEnterRatio`; calificación conservada.
4. Consola de eventos: entradas con fecha/hora y redacción; límite de 200 aplicado por código.

## Prueba guiada de cámara (intento ejecutado)

- Se pulsó «Iniciar cámara» en el navegador integrado.
- Resultado observado: `NotAllowedError` / `Permission denied`. La consola registró:
  `Permiso de cámara denegado. Habilítalo en el navegador e inténtalo de nuevo.`
- La aplicación reaccionó correctamente: no abrió video, no inició inferencia, permaneció desarmada y no hubo errores JS no controlados.
- **Se requiere que el usuario conceda el permiso en el navegador** y solicite un reintento. No se eludió la denegación por otra vía.

## Limitaciones

- Sin permiso concedido: **no se verificaron 21/42 landmarks, lateralidad real, calibración con manos reales ni gestos físicos**.
- No se emuló viewport móvil de 360 px: la verificación responsive se limitó a revisión de CSS y al ancho disponible.
- No se abrió WSS ni se hicieron peticiones REST remotas desde el navegador en esta sesión.

## Registro posterior CV-06.1 — 2026-12-01

- El usuario confirmó que el video aparece y funciona localmente.
- El usuario confirmó funcionamiento con una y dos manos, 42 landmarks, lateralidad anatómica, vista espejo y alineación Canvas/video.
- Calibración: pendiente; el primer intento no completó la captura instantánea.
- Gestos individuales, STOP, pérdida de seguimiento, conflictos, cierre, cambio de pestaña, foco, responsividad y FPS: pendientes.
- No se ejecutó login ni se abrieron REST/WSS autenticados; las confirmaciones son de simulación local y cámara local.

## Registro CV-06.3.2 — 2026-12-01

- Se recargó `http://127.0.0.1:4173/` tras el rediseño: la única superficie accesible fue la pantalla de login; `app-shell`, cámara y controles quedaron ocultos.
- Se verificó el control Mostrar/Ocultar contraseña y su estado accesible. No se introdujeron credenciales ni se envió el formulario.
- No se validó autenticación real, selección de vehículos, REST autenticado ni WSS. La carga de `/me/vehiculos` y la selección dinámica quedan cubiertas por código y pruebas estáticas, no por una sesión real.
- Responsividad 360/390/768/1024 px, escritorio físico, permisos de cámara, gestos y FPS: pendientes. La emulación de navegador no se presenta como prueba en dispositivo real.

## Registro CV-06.3.4 — 2026-12-01

- `http://localhost:5500/` quedó activo mediante el servidor local existente; no se inició una segunda instancia.
- Login visible y aislado verificado a `1366×768` y `390×844`; no se introdujeron credenciales ni se realizó autenticación automatizada.
- Captura autenticada, cálculo real de `document.documentElement.scrollHeight` frente a `clientHeight`, y capturas completas en `1440×900`, `1920×1080` y `360×800`: **pendientes**.
- La pantalla inicial de login no se presenta como evidencia del viewport autenticado ni como aprobación del rediseño completo.

## Registro CV-06.3.6 — navegador con autenticación simulada

- Fixture: `http://localhost:5500/tests/browser-fixture.html`; antes de cargar la aplicación obtiene el `index.html` real, normaliza sus rutas locales, instala mocks locales y carga `assets/js/app.js` real.
- Login inválido: el formulario permaneció en login y mostró «Correo o contraseña incorrectos.»; no hubo navegación convencional.
- Login válido mediante Enter: se mostró la interfaz compacta autenticada con perfil `USUARIO`, vehículo simulado autorizado, catálogo remoto simulado y WSS simulado conectado. La fila visible de Calibración y el botón `■ DETENER` estuvieron presentes.
- Gestos y Ajustes abrieron sus diálogos; al cerrar se mantuvo el estado seguro DESARMADO. Cerrar sesión retornó a login con «Sesión cerrada.»
- Diagnóstico del fixture: 0 errores JS, 0 rechazos no controlados, 0 violaciones CSP observadas. No se usaron credenciales reales, cámara, hardware ni comandos.
- La captura autenticada observada corresponde a 1280×720. El navegador embebido no permitió fijar de forma fiable 1366×768, 1440×900, 1920×1080, 390×844 y 360×800; esos tamaños permanecen pendientes y no se presentan como aprobados.

## Registro CV-06.3.7 — medición del panel

- Con el fixture autenticado local se fijaron explícitamente 1366×768, 1440×900, 1920×1080, 390×844 y 360×800.
- En cada viewport, `getBoundingClientRect()` confirmó que `btn-armar`, `btn-desarmar` y `btn-stop` tenían dimensiones positivas y límites dentro del viewport.
- `document.documentElement.scrollWidth` no superó `innerWidth`; el panel derecho reportó `overflow: visible` y `scrollHeight === clientHeight`. En móvil DETENER permaneció en la barra sticky visible.
- La vista principal no incluyó los textos técnicos trasladados; el diálogo Diagnóstico mostró candidato, REST, WSS, entrega detallada y ACK.
- DevTools del fixture: 0 errores/advertencias relevantes y 0 violaciones CSP. No se realizó login real ni se enviaron comandos.
