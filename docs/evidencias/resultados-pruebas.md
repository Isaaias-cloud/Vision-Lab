# Evidencia — resultados de pruebas

**Comando ejecutado:** `npm test` (`node --test tests/*.test.js`)
**Fecha:** 2026-11-30
**Salida completa:** `docs/evidencias/salida-pruebas.txt`

## Resumen observado

```text
ℹ tests 56
ℹ suites 0
ℹ pass 56
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms ~200-240
```

## Verificaciones adicionales ejecutadas

```text
$ npm run verify:assets
OK assets/models/hand_landmarker.task sha256:fbc2a30080c3c557
OK assets/wasm/vision_wasm_internal.js sha256:4a97e2520ba506c6
OK assets/wasm/vision_wasm_internal.wasm sha256:f00ec4731faa23b3
OK assets/wasm/vision_wasm_nosimd_internal.js sha256:927def7b465c51b8
OK assets/wasm/vision_wasm_nosimd_internal.wasm sha256:3821ea9b1f7fb8c5

$ npm run check:secrets
OK: no se detectaron patrones de secretos.
```

No se ejecutaron pruebas REST/WSS en vivo ni pruebas de cámara física; ver `docs/pruebas.md`.
