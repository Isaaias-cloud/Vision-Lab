# Tabla de gestos CV-06.2.1

La clasificación usa la lateralidad anatómica entregada por MediaPipe. La vista espejo solo modifica el dibujo y la lectura de izquierda/derecha del usuario; no invierte `LEFT`/`RIGHT` ni el código. Una mano válida basta para un comando individual.

| Código | Mano | Gesto | Comando | Estado |
|---:|---|---|---|---|
| 0 | Cualquiera | Puño completo, ausencia de gesto, pérdida o conflicto | DETENER | Seguridad; inmediato |
| 1 | Derecha | Cinco dedos extendidos, palma hacia la cámara | AVANZAR | Individual |
| 2 | Izquierda | Cuatro dedos cerrados, pulgar exterior user-left, dorso hacia la cámara | GIRAR_IZQUIERDA | Individual |
| 3 | Izquierda | Cinco dedos extendidos, palma hacia la cámara | RETROCEDER | Individual |
| 4 | Izquierda | Cuatro dedos cerrados, pulgar interior user-right, palma hacia la cámara | GIRAR_DERECHA | Individual |
| 5 | Derecha | Índice arriba; demás dedos cerrados | ACTIVAR_RUIDO | Individual |
| 6 | Izquierda | Índice arriba; demás dedos cerrados | VELOCIDAD | Individual |
| 7 | - | DEMO | - | Reservado y deshabilitado |
| 8 | Izquierda | Pulgar arriba; demás dedos cerrados | LUZ | Individual |
| 9 | Derecha | Cuatro dedos cerrados, pulgar exterior user-left, palma hacia la cámara | GIRAR_PALA_IZQUIERDA | Individual |
| 10 | Derecha | Cuatro dedos cerrados, pulgar interior user-right, dorso hacia la cámara | GIRAR_PALA_DERECHA | Individual |
| 11 | Ambas | Señal Spider-Man en ambas manos: pulgar, índice y meñique extendidos; medio y anular cerrados; palmas hacia la cámara | APAGAR | Solo simulación local; nunca remoto |
| 12 | Derecha | Pulgar arriba, cuatro dedos flexionados | MIRAR_ARRIBA | Individual |
| 13 | Derecha | Pulgar abajo, cuatro dedos flexionados | MIRAR_ABAJO | Individual |

## Arbitraje y seguridad

La prioridad de interpretación es: botón o seguridad, puño completo, ambigüedad/lateralidad desconocida, Spider-Man en ambas manos (11 local), conflicto entre comandos y comando individual. Un Spider-Man aislado no activa 11. Un comando válido junto a un puño completo produce 0. Dos palmas abiertas hacia la cámara, dos comandos incompatibles o ausencia de gesto válido producen 0.

La estabilidad de una intención individual se mantiene en 250 ms; una pérdida de seguimiento persistente se evalúa con 200 ms. El controlador no reproduce comandos ni reanuda automáticamente una ejecución tras una interrupción.

## Geometría

- La extensión se calcula mediante rectitud `dist(MCP,punta) / suma de segmentos`, no por distancia absoluta a la muñeca.
- Para una palma abierta se conserva la extensión estricta `0.88` como referencia, pero se admite curvatura natural limitada con ratio `0.80` y ángulos articulares mínimos de `120°` para dedos y `108°` para pulgar. No se aplica esta tolerancia a cualquier gesto indistintamente.
- La orientación de palma usa una normal 3D y la referencia neutral capturada; no depende del espejo.
- El producto vectorial de la normal tiene winding anatómico opuesto para `LEFT`; `correctPalmNormal` invierte el vector completo únicamente para `LEFT`. La normal cruda se conserva solo como diagnóstico y la referencia neutral se guarda ya corregida. `RIGHT` no se invierte.
- La comparación con la cámara usa el producto punto contra la referencia neutral de la misma lateralidad; no se impone un signo global de `normal.z` después de esa comparación.
- La similitud direccional positiva identifica la palma hacia la cámara (`CAMARA`) y la negativa la orientación opuesta (`DORSO`). No se usa valor absoluto del producto punto.
- Pulgar e índice se evalúan por dirección en la vista del usuario, invirtiendo X únicamente para presentación espejo.
- Un puño exige los cinco dedos flexionados; un pulgar extendido no puede clasificarse como puño.
- La calibración guarda solo parámetros numéricos y referencias geométricas resumidas; no almacena imágenes, video ni listas de landmarks.

## Calibración

La calibración automática se inicia al detectar ambas manos en posición neutral durante `stableMs` (250 ms). La acción «Calibrar» también permite capturar una mano visible y completar la otra después; no obliga a mantener ambas manos permanentemente en pantalla. La captura se realiza desarmada y deja el control en `DESARMADO`.

Los valores iniciales permanecen centralizados en `assets/js/config.js`. No se cambian umbrales por intuición: cualquier ajuste requiere evidencia reproducible y una prueba de regresión.

## CV-06.2.2 — corrección de palma abierta

La implementación anterior rechazaba dos casos válidos: el ratio rígido de 0.88 podía marcar como ambiguo un dedo o pulgar naturalmente curvado, y la condición adicional `normal.z >= -0.2` invalidaba una normal derecha invertida por el orden de los puntos aunque su similitud con la referencia calibrada fuera válida. La corrección usa perfiles por dedo y ángulos articulares, y deja que la calibración específica LEFT/RIGHT resuelva la orientación de cámara.

El panel «Diagnóstico CV opcional» está oculto por defecto. Si se activa, muestra únicamente métricas efímeras: estados de dedos, ratios, ángulos, normal, similitud, orientación, candidato, estabilidad y motivo de rechazo. No muestra ni guarda listas de landmarks ni imágenes.

## CV-06.2.3 — orientación lateral y estabilización

La evidencia sintética reproducible mostró que los signos de `Y` observados para los comandos 2 y 4 de la mano izquierda eran opuestos a los de la mano derecha por el winding de la normal, no por el espejo. La corrección es específica por lateralidad y conserva 2/4 en `LEFT`, 9/10 en `RIGHT`, además de 1/12/13.

El diagnóstico opcional expone normal cruda y corregida, vector/dirección/ángulo del pulgar, candidato y estado temporal. El controlador registra los milisegundos acumulados y el motivo de reinicio o confirmación. Para un comando individual, la mano opuesta ausente se informa como opcional y no reinicia la estabilidad de 250 ms.

## CV-06.2.4 — distribución ergonómica de pulgares

Los códigos 2, 4, 9 y 10 usan ahora posturas laterales con la muñeca natural: 2 y 10 requieren el dorso hacia la cámara; 4 y 9 requieren la palma hacia la cámara. El pulgar puede mantener una diagonal moderada mientras su componente lateral sea dominante. Las antiguas combinaciones de pulgar lateral con palma hacia arriba o abajo se rechazan; las palmas hacia techo/suelo quedan reservadas para 12/13.

La orientación `DORSO` se obtiene por similitud negativa con la referencia frontal calibrada. La similitud positiva conserva `CAMARA`; no se usa valor absoluto ni se modifica nuevamente la corrección de normal de `LEFT`.

## CV-06.2.5 — dorso y pulgar exterior

La clasificación convencional 2D permanece sin cambios para todos los gestos. Solo en `DORSO` con pulgar exterior de los códigos 2 y 10, cada uno de índice, medio, anular y meñique puede acreditarse por flexión 2D o por evidencia 3D independiente: ratio de extensión `≤ 0.78` y ambos ángulos articulares `≤ 150°`. No se flexionan dedos automáticamente, no se acepta una mano dorsal abierta y la ambigüedad conserva DETENER.

La dirección exterior dorsal usa coordenadas locales de la mano, con magnitud lateral mínima `0.08` y tolerancia de componente longitudinal de `0.45` (aprox. `65.8°` desde el eje lateral). Los códigos 4, 9 y 8 conservan sus reglas anteriores.

## CV-06.2.6 — pulgar vertical derecho

Los códigos 12 y 13 sustituyen las palmas abiertas hacia techo/suelo por un pulgar derecho arriba/abajo con índice, medio, anular y meñique flexionados. No se exige orientación de la palma ni una muñeca perfectamente recta; se admite inclinación moderada.

La zona vertical exige una razón lateral/vertical máxima de `0.65`. La zona lateral de 9/10 conserva la razón mínima anterior `0.8`, dejando una franja ambigua entre ambas; las direcciones que caen en esa franja producen DETENER. El pulgar izquierdo vertical hacia arriba continúa siendo código 8; un pulgar izquierdo hacia abajo no activa 13. Las palmas abiertas hacia techo/suelo quedan rechazadas.

## CV-06.2.7 — prioridad de DETENER

El código 0 tiene prioridad ante un puño cerrado de cualquiera de las manos. Si índice, medio, anular y meñique están flexionados y el pulgar no demuestra separación clara del grupo de dedos, la mano se clasifica como `RECOGIDO_O_AMBIGUO` y produce DETENER, aunque la proyección del pulgar parezca vertical. La separación se normaliza respecto al tamaño de la palma; no se usan píxeles absolutos.

Un pulgar inequívocamente extendido requiere ratio, ángulos articulares y dirección coherente. La prioridad se aplica antes de 8, 9, 10, 12 y 13. DETENER cancela candidatos inmediatamente; los comandos restantes conservan 250 ms de estabilización.

## CV-06.2.8 — estabilización de pulgares exteriores

Los códigos 2 y 10 conservan exactamente su tabla y distribución: mano izquierda/dorso/exterior para 2 y mano derecha/dorso/exterior para 10. La corrección no baja `fistThumbMaxClusterRatio=0.72`. En la rama dorsal exterior se usa una separación localizada mínima de `0.55`, normalizada por tamaño de palma; si la proyección del grupo de dedos se acerca al pulgar, la distancia normalizada al índice puede aportar evidencia complementaria. Esto no convierte por sí solo un puño en gesto válido.

Cada uno de índice, medio, anular y meñique debe aportar evidencia convencional 2D, evidencia 3D independiente (`ratio ≤ 0.78` y ángulos `≤ 150°`) o evidencia 2D combinada (`ratio ≤ 0.90` y ángulo proximal `≤ 110°`). La mano dorsal abierta, el pulgar plegado, la dirección interior y cualquier evidencia ambigua conservan DETENER. La orientación dorsal separa 10 de 12; la evaluación no depende solo del orden de las condiciones.

El panel diagnóstico opcional muestra separación al grupo y al índice, evidencia dorsal por dedo, estado del pulgar, orientación, lateralidad, candidato y motivo de rechazo. Las regresiones cubren separaciones cercanas a 0.72, diagonales, puños apoyados, mano dorsal abierta, conflictos y conservación de 8/12/13. La validación física real de 2/10 queda pendiente de confirmación del usuario.

## CV-06.2.9 — pulgar derecho exterior oblicuo

La corrección es exclusiva de RIGHT/código 10. La orientación discreta puede permanecer `ABAJO`, pero se añade una banda continua `DORSO_OBLICUO` únicamente cuando la similitud con la referencia frontal es suficientemente negativa (`≤ -0.40`) y la componente vertical corregida es verificable (`≥ 0.45`). No se trata cualquier `ABAJO` como dorso.

En esa banda, `LOCAL_DERECHA` no basta por sí sola: el pulgar debe demostrar extensión angular, separación dorsal localizada `≥ 0.55`, una componente lateral mínima `0.06` con razón lateral mínima `0.20`, y los cuatro dedos deben aportar evidencia convencional 2D, 3D independiente o combinada ya acotada. Si la evidencia 3D/2D de flexión no es suficiente, se conserva DETENER. La dirección global puede aparecer como `ARRIBA`; la dirección local y la orientación continua resuelven el caso sin cambiar 12/13.

Los códigos 2, 4, 8, 9, 12 y 13 no usan esta banda. Se conservan la estabilización de 250 ms, pérdida de seguimiento de 200 ms, DETENER inmediato, el umbral global de puño `0.72`, el rechazo de palma abierta y la prohibición de activar movimientos por conflictos.

## Alcance de evidencia

Las pruebas sintéticas automatizadas verifican la tabla, geometría, negativos y arbitraje. No sustituyen la validación física de cámara, distancia, iluminación, lateralidad ni precisión temporal, que deben quedar confirmadas por el usuario en la interfaz local.
