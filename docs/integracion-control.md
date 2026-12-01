# Integración futura con CONTROL (no realizada)

## Alcance actual

Este laboratorio **no modifica CONTROL**, el backend, RDS ni el firmware. Esta sección propone cómo reutilizar el motor más adelante.

## Módulos trasladables

| Módulo | Forma de reutilización |
|---|---|
| `geometry.js` | Copia literal; funciones puras, sin dependencias |
| `calibration.js` | Copia literal; depende de `config.js` y `geometry.js` |
| `gesture-engine.js` | Copia literal; depende de geometría/calibración |
| `hand-tracker.js` | Adaptar la URL del bundle/WASM/modelo a la ruta de CONTROL |
| `camera.js` | Copia literal; conviene integrarlo con el ciclo de vida existente |
| `canvas-renderer.js` | Copia literal; reutilizar el overlay del video |
| Adaptadores de comandos | Sustituir por los adaptadores REST/WSS ya existentes de CONTROL |

## Interfaz común de intención de movimiento

```js
{
  source: 'JOYSTICK' | 'TECLADO' | 'DEMO' | 'VISION',
  code: number | null,        // código semántico del firmware
  timestamp: number,          // performance.now()
  confidence: number,         // score heurístico propio (no handedness)
  stable: boolean,
  stop: boolean,
  reason: string
}
```

El motor de gestos ya produce una estructura compatible (`classifyFrame`), por lo que CONTROL solo necesita un adaptador que traduzca joystick/teclado/demos a la misma interfaz.

## Árbitro de control propuesto

```mermaid
flowchart LR
  J[Joystick] --> ARB[Árbitro único]
  K[Teclado] --> ARB
  D[Demos] --> ARB
  V[Visión] --> ARB
  ARB --> POL[Una fuente activa · un movimiento]
  POL --> REST[REST existente]
  POL --> WSS[WSS existente]
  STOP[Prioridad DETENER] --> POL
```

Reglas: una sola fuente activa, un solo movimiento activo, prioridad DETENER, cancelación de renovaciones anteriores, prevención de conflictos, respeto de RBAC y reutilización de `POST /vehiculos/{id}/comando` + `RENOVACION_MANUAL` + eventos WSS.

## Lo que el frontend NO puede garantizar

- Un árbitro de navegador **no impide** que otro cliente autorizado envíe comandos al mismo vehículo.
- No puede revocar sesiones ajenas ni coordinar workers del backend.
- No puede probar ejecución física.

## Correcciones futuras del backend requeridas

1. Estado de ejecuciones/renovaciones/handshake/demos en store compartido (no memoria por proceso) o un único worker garantizado.
2. Revocación inmediata de sesiones y tokens en todos los canales (REST y WSS).
3. Coordinación de múltiples controladores con propiedad explícita de la ejecución y prioridad DETENER en servidor.
4. Correlación inequívoca REST↔WSS (identificador compartido) para evitar correlaciones temporales aproximadas.

No se modifica CONTROL para demostrar esta propuesta.
