# Evidencia — resultados CV-06.2.8

**Fecha:** 2026-12-01
**Comando:** `npm test` (`node --test tests/*.test.js`)

## Regresión observada

```text
ℹ tests 88
ℹ suites 0
ℹ pass 88
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
```

La duración observada en la ejecución final fue aproximadamente 0.776 s. Se conservan `salida-pruebas.txt` y `salida-pruebas-cv061.txt` como evidencia histórica; no se sobrescriben.

## Cobertura añadida

- Tabla CV-06.2.1: códigos 1, 2, 3, 4, 5, 6, 8, 9, 10, 12 y 13.
- Tres intentos sintéticos por cada gesto habilitado.
- Código 0 por ausencia, puño completo, gesto incompleto, conflicto y pérdida/seguridad.
- Código 11 únicamente con Spider-Man en ambas manos; Spider-Man aislado no activa APAGAR.
- Código 7 nunca se produce; catálogo local incluye 11 y catálogo no simulado lo excluye.
- Lateralidad anatómica, clasificación individual, desconocidos y landmarks inválidos.
- Normales de palma 3D, orientación calibrada, puño de cinco dedos y catálogo local/remoto.
- CV-06.2.2: cuatro regresiones nuevas para curvatura natural, pulgar, rotación/escalado, normal invertida por lateralidad y diferenciación 1/12/13.
- Panel de diagnóstico opcional: estados de dedos, ratios, ángulos, normal, orientación, candidato, estabilidad y rechazo; desactivado por defecto.
- CV-06.2.3: normal cruda/corregida para LEFT/RIGHT, orientación 2/4/9/10, vector/dirección/ángulo del pulgar, estabilidad con una sola mano y razón temporal de confirmación/reinicio.
- CV-06.2.4: landmarks 3D coherentes para pulgares laterales ergonómicos, inclinaciones diagonales, distinción `CAMARA`/`DORSO`, rechazo de posturas antiguas y ambigüedad.
- CV-06.2.4: independencia entre el espejo de presentación y el código anatómico.
- CV-06.2.5: evidencia 3D por dedo para flexión dorsal con proyección 2D ocluida, rechazo de mano dorsal completamente abierta y dirección exterior local para 2/10.
- CV-06.2.5: umbrales nuevos localizados: ratio 3D `≤ 0.78`, ángulos articulares `≤ 150°`, magnitud lateral local `≥ 0.08` y tolerancia longitudinal `0.45` (aprox. 65.8°). No se modificaron los umbrales globales.
- CV-06.2.6: pulgar derecho arriba/abajo con cuatro dedos flexionados, inclinación moderada, zonas vertical/lateral separadas, rechazo de palmas techo/suelo y conservación de 8/9/10.
- CV-06.2.7: métricas normalizadas del pulgar, puño ambiguo, prioridad inmediata de DETENER, cancelación de candidato pendiente y conservación de 8/9/10/12/13, Spider-Man e índices.
- CV-06.2.8: separación dorsal cercana a 0.72, distancia normalizada alternativa al índice, evidencia 2D/3D combinada por dedo, puños apoyados/dorsales, mano dorsal abierta, diagonales, conflictos 2/8 y 10/12, conservación de 8/12/13 y diagnóstico de rechazo.
- Regresión completa de autenticación/autorización simuladas, REST/WSS, controlador, renovación y respuestas tardías.

## Verificaciones adicionales

```text
npm run verify:assets  -> OK, 5/5 hashes correctos
npm run check:secrets  -> OK, sin patrones de secretos
node --check            -> OK para 35 archivos JS/MJS del proyecto
git diff --check        -> sin errores; solo advertencias de conversión CRLF de Git
```

No se realizaron login, REST/WSS autenticados, comandos remotos, conexión de hardware ni almacenamiento/transmisión de imágenes, video o landmarks. CV-06.2.3 y CV-06.2.6 (12/13) fueron confirmadas por el usuario con cámara real; CV-06.2.7/8, CV-06.2.4/5, responsividad y FPS no se deducen de esta regresión y quedan pendientes de confirmación. El usuario informó que 2/10 son correctos pero alternan con DETENER; no se declaran resueltos físicamente.
