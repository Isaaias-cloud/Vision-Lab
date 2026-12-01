# Informe consolidado — IoT Vision Lab

Fecha de actualización: 2026-12-01.

## Alcance y estado

IoT Vision Lab es un laboratorio web independiente para visión por computadora y simulación local. CV-06.2.9 conserva CV-06.2.8 y corrige exclusivamente la clasificación oblicua del pulgar exterior derecho del código 10, sin modificar CONTROL, FastAPI, RDS, EC2, Caddy, CORS, firmware ni hardware. El modo local permanece predeterminado y el envío remoto está bloqueado para esta fase.

El commit histórico de referencia de CV-06.1 es `088939f14ad687cd7aed07b52d8ee127f671df69`. Las modificaciones CV-06.2 existentes se conservaron antes de implementar el nuevo motor.

## Implementación CV-06.2.1

- Tabla canónica 0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 12 y 13 en `docs/tabla-gestos.md`.
- Código 7 reservado y deshabilitado.
- Código 11 (`APAGAR`) solo con Spider-Man en ambas manos y únicamente en el catálogo/simulador local; el catálogo remoto lo excluye y el controlador remoto no lo acepta.
- Lateralidad anatómica de MediaPipe separada del dibujo espejo.
- Orientación de palma mediante normal 3D y referencia neutral calibrada.
- Puño completo exige cinco dedos flexionados; puños, ausencia, ambigüedad y conflictos priorizan DETENER.
- Una mano válida basta para un comando individual; un puño junto a otra mano detiene.
- Estabilidad y supervisión conservan 250 ms y 200 ms de CV-06.1; no se emiten ráfagas ni se reanudan comandos después de interrupciones.
- Calibración automática con ambas manos y calibración manual individual sin almacenar imágenes, video ni landmarks.
- La palma abierta admite curvatura natural limitada: ratio 0.80, ángulos mínimos 120° para dedos y 108° para pulgar. La extensión estricta 0.88 y el umbral de curl 0.72 permanecen sin cambios.
- La orientación calibrada compara la normal con la referencia de la misma lateralidad; se eliminó la condición global que rechazaba `normal.z` negativo después de una similitud válida.
- Se añadió diagnóstico opcional, desactivado por defecto, con métricas efímeras y sin datos biométricos persistidos.
- Para `LEFT`, `correctPalmNormal` invierte el vector completo de la normal cruda; `RIGHT` permanece sin inversión. La calibración captura la referencia corregida y la clasificación la compara en el mismo marco. La tabla de códigos no cambia.
- El diagnóstico opcional añade normal cruda/corregida, vector y dirección del pulgar, ángulo, candidato, acumulación temporal y motivo de reinicio. Una mano opuesta ausente es opcional para comandos individuales y no reinicia los 250 ms.
- CV-06.2.4 asigna 2 y 10 a pulgar exterior/interior con dorso hacia la cámara, y 4 y 9 a pulgar interior/exterior con palma hacia la cámara. Se aceptan diagonales moderadas con componente lateral dominante; las antiguas posturas laterales con palma arriba/abajo se rechazan.
- CV-06.2.5 conserva esa tabla. La causa del fallo observado en 2/10 era la combinación de proyección 2D dorsal ocluida y una comprobación global demasiado estricta para diagonales exteriores. La corrección añade, solo en `DORSO` + pulgar exterior, evidencia 3D independiente por cada uno de los cuatro dedos (ratio `≤ 0.78`, ángulos `≤ 150°`) y dirección local (magnitud lateral `≥ 0.08`, tolerancia longitudinal `0.45`). No reduce umbrales globales, no auto-flexiona dedos, no cambia 4/9/8 y conserva DETENER ante ambigüedad.
- CV-06.2.6 sustituye 12/13: la palma derecha abierta hacia techo/suelo queda obsoleta y se rechaza; ahora se exige pulgar derecho arriba/abajo con los otros cuatro dedos flexionados. No se exige orientación de palma. La zona vertical usa razón lateral/vertical máxima `0.65`, mientras 9/10 conserva `0.8`; la franja intermedia queda ambigua y produce DETENER. Se admite inclinación moderada y se conserva 8 para pulgar izquierdo arriba.
- CV-06.2.7 corrige el falso positivo de puño: `isFist` dependía del ratio 2D del pulgar y una proyección aparentemente vertical podía continuar hacia 8/12. Ahora cuatro dedos flexionados + pulgar no claramente separado activan `fistLike` y DETENER. La evidencia usa distancia THUMB_TIP–grupo de puntas normalizada, ángulos y dirección coherente; el umbral localizado es `fistThumbMaxClusterRatio=0.72`. No se modifican la distribución, 8/9/10/12/13 ni los umbrales globales de extensión.
- CV-06.2.8 corrige la causa observada en 2/10: separación exterior real alrededor de `0.69–0.70` por debajo del umbral global de puño y evidencia 3D dorsal insuficiente para dedos con proyección 2D intermedia. Se conserva `fistThumbMaxClusterRatio=0.72`; solo la rama `DORSO` + exterior usa separación localizada `0.55`, distancia normalizada al índice y evidencia 2D/3D combinada por dedo (`ratio ≤ 0.90`, ángulo proximal `≤ 110°`). Un puño completo, pulgar plegado, mano dorsal abierta o ambigüedad siguen produciendo DETENER. El diagnóstico muestra la razón exacta.
- CV-06.2.9 corrige únicamente RIGHT/10: la normal oblicua real tenía similitud `-0.48` y componente vertical `0.64`, por lo que la clasificación discreta era `ABAJO` y nunca entraba a la rama dorsal. La nueva banda `DORSO_OBLICUO` exige similitud `≤ -0.40`, componente vertical `≥ 0.45`, pulgar exterior local acotado, separación localizada `0.55` y flexión verificable de los cuatro dedos. La dirección local no se usa sola; 12/13, 2/4/8/9 y la protección de puño no cambian.
- La orientación frontal/opuesta usa similitud direccional con la referencia calibrada: positiva para `CAMARA` y negativa para `DORSO`. No se usa valor absoluto y no se vuelve a invertir la normal corregida de `LEFT`.

## Evidencia automatizada

La regresión cubre geometría, calibración, los 12 gestos habilitados, tres intentos sintéticos por gesto, pulgares laterales ergonómicos, diagonales, borde de separación cercana a 0.58/0.72, banda `DORSO_OBLICUO` RIGHT/10, dirección global vertical frente a local exterior, evidencia 2D/3D combinada por dedo, puños apoyados/dorsales, oclusión dorsal 3D, pulgar vertical 12/13, métricas de pulgar recogido, prioridad DETENER, inclinación, zonas no solapadas, rechazo de mano dorsal abierta y palmas techo/suelo obsoletas, espejo de presentación, palma natural, rotación/escalado, normal lateral cruda/corregida, códigos 2/4/9/10, diferenciación 1/8/12/13, código 7, Spider-Man aislado/dual, ausencia, puños, conflictos, lateralidad, catálogo local/remoto, controlador, autenticación simulada, autorización simulada, REST/WSS y respuestas tardías. Resultado: 90/90. Los resultados se registran en `docs/evidencias/resultados-pruebas.md`.

Las pruebas sintéticas no demuestran precisión física de cámara, iluminación, distancia, lateralidad humana ni FPS sostenido.

## Evidencia de navegador local

El usuario confirmó video, una y dos manos, 42 landmarks, lateralidad anatómica, vista espejo, alineación Canvas/video, calibración automática, neutral sin manos/palma izquierda, DETENER con ambos puños y los códigos 2, 4, 8, 9, 12 y 13 con cámara real. El código 10 continúa pendiente de confirmación después de CV-06.2.9.

Responsividad en 360, 390, 768, 1024 px y escritorio, accesibilidad de teclado, cierre de cámara, cambio de pestaña, pérdida de foco, pérdida de seguimiento, cambios rápidos y medición de 60 s permanecen pendientes. La emulación del navegador no equivale a una prueba en dispositivo físico.

## REST, WSS y autorización

Los contratos se revisaron por código fuente y pruebas simuladas. Las consultas públicas de documentación/OpenAPI, si se realizan, no constituyen validación autenticada de REST/WSS. No hubo login real, JWT real, sesión WSS autenticada, comando remoto ni conexión de producción. La autorización efectiva de ADMIN/USUARIO y la integridad actual de CONTROL/FastAPI permanecen desconocidas; se conserva la evidencia histórica disponible.

## Limitaciones y pendientes

| Ítem | Estado |
|---|---|
| Validación física CV-06.2.9/código 10 | Pendiente de confirmación del usuario |
| REST/WSS autenticados y producción | Bloqueado por restricciones de fase |
| Hardware, COM y ejecución física | No realizado; fuera de alcance |
| Responsividad y accesibilidad en dispositivo real | Pendiente; solo emulación cuando se ejecute |
| GitHub Pages/Vercel | No publicado; requiere CV-07.1 |
| Integridad actual de CONTROL/backend | Desconocida; no se accedió directamente |

## Conclusión

El laboratorio queda preparado para la validación guiada CV-06.2.9 en simulación local. No se presenta como validada ninguna integración autenticada remota ni la resolución física del código 10. El siguiente paso autorizado es repetir 10 oblicuo, transición a puño y diferenciación 10/12/13, registrando cada resultado como aprobado, fallido o pendiente según evidencia.
