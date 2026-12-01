# Seguridad y privacidad

## Checklist implementado

| Control | Estado | Evidencia |
|---|---|---|
| HTTPS/WSS en producción | Configurado | `vercel.json`, URLs de `config.js` |
| Cámara solo en contexto seguro | Implementado | `camera.js::isSecure()` |
| Permiso explícito, sin inicio automático | Implementado | Botón «Iniciar cámara»; `defaultMode=LOCAL_SIMULATION` |
| Solo video, sin micrófono | Implementado | `getUserMedia({video:…, audio:false})` |
| Sin grabación/almacenamiento/transmisión de video o landmarks | Implementado | No hay `MediaRecorder`, `fetch` de imágenes ni envío de landmarks |
| Catálogo sin IDs hardcodeados | Implementado | `command-catalog.js` resuelve `id_comando` del backend |
| Códigos 7 y 11 bloqueados | Implementado | `gesture-engine.js`, `command-catalog.js` |
| Tokens JWT solo en memoria | Implementado | `auth-session.js`; sin `localStorage` |
| Sin `device_token` ni secretos | Implementado | `check-secrets.mjs`, `.gitignore` |
| Sin contraseñas/tokens en consola ni evidencias | Implementado | `event-log.js::redact/sanitizeObject` |
| Sin `innerHTML` con datos remotos | Implementado | `ui.js` usa `createElement`/`textContent` |
| Validación de respuestas y eventos | Implementado | `api-client.js`, `ws-client.js` |
| Timeout y AbortController | Implementado | `api-client.js::request` |
| CORS sin evasiones | Implementado | Sin `no-cors`, proxies ni wildcards |
| CSP + Permissions-Policy + Referrer-Policy | Configurado | `vercel.json`, `index.html` |
| Consola acotada a 200 eventos | Implementado | `event-log.js`, `LIMITS.eventLogSize` |
| Dependencias fijadas y vendorificadas | Implementado | `package.json`, `package-lock.json`, hashes en `scripts/verify-assets.mjs` |

## Riesgos residuales

1. **CORS del nuevo origen:** el dominio Vercel no está autorizado según evidencia; REQUIERE autorización expresa y cambio en `CORS_ORIGINS` del backend. No se realizó.
2. **JWT en query WSS:** el contrato existente usa `?token=`. Riesgo de exposición en logs de infraestructura. Mitigación local: nunca imprimir la URL; opción de subprotocolo. No se modifica el backend.
3. **Estado en memoria del backend:** ejecuciones, renovaciones, handshake y demos por proceso. Concurrencia multi-worker no resuelta; fuera del alcance.
4. **Autorización de otros clientes:** el árbitro frontend no impide que otro cliente autorizado envíe comandos. Solo el servidor puede garantizarlo.
5. **Cancelar Fetch no detiene el servidor:** el navegador aborta la espera, pero la solicitud puede procesarse. Se usan generaciones para no reactivar la UI, no como garantía física.
6. **Entrega no es ejecución:** `entregado`/WSS no prueban movimiento físico; el laboratorio lo muestra explícitamente.
7. **`id_ejecucion` sensible:** se redacta en consola; no se persiste; se envía solo en renovaciones legítimas.

## Decisiones de sesión

- Login/logout solo en modo remoto; la autenticación puede generar auditoría normal: requiere cuenta autorizada.
- 401 cancela ejecución, desarma, invalida pendientes; no reenvía el movimiento anterior.
- Refresh serializado (un único promise), sin solicitudes concurrentes.
- No se usan credenciales privilegiadas embebidas ni tokens de dispositivo.

## Antes de publicar

```bash
npm run check:secrets
npm run verify:assets
npm test
```

Revisar además que CONTROL y backend permanezcan sin cambios (ver `docs/evidencias/integridad-final.md`).
