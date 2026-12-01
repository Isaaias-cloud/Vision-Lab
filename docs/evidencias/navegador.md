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

## Limitaciones

- No se concedió ni simuló cámara física: **no se verificaron 21/42 landmarks, lateralidad real, calibración con manos reales ni gestos físicos**.
- No se emuló viewport móvil de 360 px: la verificación responsive se limitó a revisión de CSS y al ancho disponible.
- No se abrió WSS ni se hicieron peticiones REST remotas desde el navegador en esta sesión.
