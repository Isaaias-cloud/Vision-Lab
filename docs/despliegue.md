# Despliegue

## Estado: **preparado, no publicado**

No se publicó en GitHub ni Vercel. Se requiere autorización expresa y autenticación del usuario mediante mecanismos oficiales (no se solicitan contraseñas ni tokens en el chat).

## Local

Requisitos: Node.js ≥ 20 (verificado v24.13.1), npm 11.8.0.

```bash
npm install
npm test
npm run verify:assets
npm run check:secrets
npm run dev
# http://127.0.0.1:4173/
```

`scripts/serve.mjs` es **solo desarrollo**: sirve archivos estáticos, cabeceras de seguridad y MIME de WASM. No es infraestructura de producción.

## Vercel (cuando se autorice)

1. Crear repositorio GitHub **independiente** (solicitar autorización antes de crearlo/publicarlo).
2. Importar el repositorio en Vercel como proyecto **Static**.
3. Build command: vacío / `npm run verify:assets` (opcional). Output directory: `.` (raíz).
4. Dominio: definir; verificar `https` y permisos de cámara.
5. Comprobar rutas: `/index.html`, `/assets/js/app.js`, módulos ES6, `/assets/js/vendor/vision_bundle.mjs`, `/assets/wasm/*`, `/assets/models/hand_landmarker.task`, `/assets/css/vendor/bootstrap.min.css`, favicon.
6. Verificar cabeceras de `vercel.json`: CSP con `'wasm-unsafe-eval'`, `Permissions-Policy camera=(self)`, `Referrer-Policy no-referrer`, MIME `application/wasm`.
7. Confirmar modo local por defecto y ausencia de secretos.

## CORS

El backend solo permite los orígenes de `CORS_ORIGINS` (`app/config.py:65-70`). Según `.env.example`, el origen conocido es `https://isaaias-cloud.github.io` más localhost. **El dominio Vercel nuevo no está autorizado.**

Propuesta mínima (NO ejecutada): añadir únicamente el dominio Vercel definitivo a `CORS_ORIGINS` en el entorno del backend, previa autorización. No se usan proxies, wildcards ni `no-cors`. Hasta entonces, el diagnóstico remoto puede quedar no disponible y la aplicación funciona en modo local.

## Verificación posterior a la publicación

- URL real proporcionada por Vercel (no inventada).
- `curl -I` sobre la URL y sobre el modelo/WASM.
- Consola del navegador sin errores; cámara bajo HTTPS.
- Prueba WSS independiente con cliente equivalente, solo si hay autorización y CORS permitido.
