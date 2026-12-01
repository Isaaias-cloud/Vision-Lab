# Evidencia — resultados de pruebas

**Comando ejecutado:** `npm test` (`node --test tests/*.test.js`)
**Fecha:** 2026-12-01
**Salida completa:** `docs/evidencias/salida-pruebas.txt`

## Resumen observado

```text
ℹ tests 66
ℹ suites 0
ℹ pass 66
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms ~290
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

## Cobertura CV-06.1

- `auth-session.test.js`: perfil/login simulado, renovación automática antes de expirar, serialización de refresh, respuestas tardías y expiración.
- `authorization.test.js`: ADMIN con inventario, ADMIN sin soporte, ADMIN con soporte, USUARIO asignado, sin asignación y asignación terminada; estados 401/403/409 y requisitos del modo remoto.
- `ws-client.test.js`: cierres WSS 4401, 4403 y 4409 sin reintentos indebidos.
- Rutas relativas del modelo/WASM y `.nojekyll`: inspección estática; no se publicó GitHub Pages.
