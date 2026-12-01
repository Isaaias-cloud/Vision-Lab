# Evidencia — resultados CV-06.2.2

**Fecha:** 2026-12-01
**Comando:** `npm test` (`node --test tests/*.test.js`)

## Regresión observada

```text
ℹ tests 71
ℹ suites 0
ℹ pass 71
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
```

La duración observada fue aproximadamente 0.80 s. Se conservan `salida-pruebas.txt` y `salida-pruebas-cv061.txt` como evidencia histórica; no se sobrescriben.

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
- Regresión completa de autenticación/autorización simuladas, REST/WSS, controlador, renovación y respuestas tardías.

## Verificaciones adicionales

```text
npm run verify:assets  -> OK, 5/5 hashes correctos
npm run check:secrets  -> OK, sin patrones de secretos
node --check            -> OK para módulos y pruebas modificados
git diff --check        -> sin errores; solo advertencias de conversión CRLF de Git
```

No se realizaron login, REST/WSS autenticados, comandos remotos, conexión de hardware ni almacenamiento/transmisión de imágenes, video o landmarks. Las pruebas físicas de gestos, responsividad y FPS no se deducen de esta regresión; AVANZAR real queda pendiente de confirmación del usuario.
