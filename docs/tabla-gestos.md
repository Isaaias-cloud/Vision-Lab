# Tabla de gestos y justificación

## Mano izquierda anatómica — desplazamiento

| Gesto | Código | Comando | Señal utilizada |
|---|---:|---|---|
| Palma inclinada hacia adelante | 1 | AVANZAR | `world.z` negativo + palma aparente menor |
| Palma inclinada hacia la izquierda | 2 | GIRAR_IZQUIERDA | Ángulo 0→9 respecto al neutral, giro antihorario |
| Palma inclinada hacia atrás | 3 | RETROCEDER | `world.z` positivo + palma aparente mayor |
| Palma inclinada hacia la derecha | 4 | GIRAR_DERECHA | Ángulo 0→9 respecto al neutral, giro horario |
| Posición neutral | — | Sin candidato | Dentro de zona muerta + histéresis |

## Mano derecha anatómica — mecanismos (mutuamente excluyentes)

| Gesto | Código | Comando | Condición |
|---|---:|---|---|
| Pinza pulgar–índice | 5 | ACTIVAR_RUIDO | `dist(4,8)/palma < 0.25`, índice no extendido, no puño |
| Pulgar levantado | 6 | VELOCIDAD | Pulgar extendido, otros cuatro flexionados |
| Cinco dedos extendidos | 8 | LUZ | Los cinco dedos superan el umbral de rectitud |
| Índice a la izquierda | 9 | GIRAR_PALA_IZQUIERDA | Solo índice extendido, dirección ≈ −45°…−145° |
| Índice a la derecha | 10 | GIRAR_PALA_DERECHA | Solo índice extendido, dirección ≈ +45°…+145° |
| Índice arriba | 12 | MIRAR_ARRIBA | Solo índice extendido, |Δ| ≤ 35° |
| Índice abajo | 13 | MIRAR_ABAJO | Solo índice extendido, |Δ| ≥ 145° |
| Puño / mano neutra | — | Sin candidato | Cuatro dedos flexionados (pulgar no decisivo) |

## Prioridad y arbitraje

| Situación | Resultado |
|---|---|
| Ambos puños cerrados | DETENER inmediato (code 0), sin esperar 250 ms |
| Botón DETENER / Escape | DETENER inmediato, incluso sin seguimiento ni ejecución activa |
| Dos comandos incompatibles simultáneos | DETENER |
| Clasificación ambigua persistente | DETENER |
| Pérdida de seguimiento > 200 ms | Cancelación y DETENER si había ejecución |
| Cámara cerrada / track finalizado / página oculta | Cancelación y DETENER si había ejecución |
| HTTP/WSS/sesión/catálogo fallidos | Cancelación y desarme |
| Dispositivo detectado en modo C | Cancelación inmediata |

## Cambios respecto a la propuesta inicial y justificación

1. **Extensión de dedos por rectitud, no por distancia a la muñeca.** La propuesta inicial no fijaba la métrica. Se usa `dist(MCP,punta) / suma de segmentos`, invariante a la dirección; permite que el índice apunte hacia abajo sin dejar de considerarse extendido (prueba `índice direccional hacia abajo sigue considerado extendido`).
2. **Profundidad combinada y ambigüedad explícita.** Se mantiene adelante/atrás porque la tabla inicial lo exige, pero se combina `world.z` con escala aparente. Si ambos ejes compiten, se clasifica como ambiguo → DETENER. Se documenta que la cámara monocular no estima profundidad absoluta fiable.
3. **Pinza excluida del puño.** El puño se evalúa primero y la pinza exige dedos no implicados extendidos; evita que un puño se confunda con ACTIVAR_RUIDO (prueba `neutral de una mano no genera STOP`).
4. **Pulgar levantado antes que puño.** Un puño con pulgar extendido es VELOCIDAD, no neutral; se hace explícito en el orden de clasificación.
5. **Códigos 7 y 11 nunca se producen.** El motor los filtra; el catálogo los elimina. 11 queda excluido en la primera versión por decisión de alcance, no por restricción del backend.
6. **Sin STOP repetitivo por mano neutral.** Una mano neutra devuelve `code: null`; el STOP automático solo se envía si hubo trabajo que cancelar. El STOP explícito sí se envía siempre.

### Umbrales iniciales (experimentales, no garantías)

Ver `GESTURE_DEFAULTS` en `assets/js/config.js`. Zona muerta 15°, histéresis 7°, pinza entrada 0.25 / salida 0.35, estabilidad 250 ms, pérdida 200 ms.

- **Zona muerta:** ancho de la banda neutral alrededor de la referencia.
- **Histéresis:** margen adicional para *entrar* en un estado; para *salir* basta cruzar la zona muerta. Aplicado en `calibration.js::tiltDirection` y `pinchState`.
