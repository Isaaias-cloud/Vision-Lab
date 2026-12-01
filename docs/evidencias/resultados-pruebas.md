# Evidencia — resultados CV-06.2.1

**Fecha:** 2026-12-01
**Comando:** `npm test` (`node --test tests/*.test.js`)

## Regresión observada

```text
ℹ tests 67
ℹ suites 0
ℹ pass 67
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
```

La duración observada fue aproximadamente 1.05 s. Se conservan `salida-pruebas.txt` y `salida-pruebas-cv061.txt` como evidencia histórica; no se sobrescriben.

## Cobertura añadida

- Tabla CV-06.2.1: códigos 1, 2, 3, 4, 5, 6, 8, 9, 10, 12 y 13.
- Tres intentos sintéticos por cada gesto habilitado.
- Código 0 por ausencia, puño completo, gesto incompleto, conflicto y pérdida/seguridad.
- Código 11 únicamente con Spider-Man en ambas manos; Spider-Man aislado no activa APAGAR.
- Código 7 nunca se produce; catálogo local incluye 11 y catálogo no simulado lo excluye.
- Lateralidad anatómica, clasificación individual, desconocidos y landmarks inválidos.
- Normales de palma 3D, orientación calibrada, puño de cinco dedos y catálogo local/remoto.
- Regresión completa de autenticación/autorización simuladas, REST/WSS, controlador, renovación y respuestas tardías.

## Verificaciones adicionales

```text
npm run verify:assets  -> OK, 5/5 hashes correctos
npm run check:secrets  -> OK, sin patrones de secretos
node --check            -> OK para módulos y pruebas modificados
git diff --check        -> sin errores; solo advertencias de conversión CRLF de Git
```

No se realizaron login, REST/WSS autenticados, comandos remotos, conexión de hardware ni almacenamiento/transmisión de imágenes, video o landmarks. Las pruebas físicas de gestos, responsividad y FPS no se deducen de esta regresión.
