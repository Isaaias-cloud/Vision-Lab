# Informe final de limitaciones y pendientes

## Verificado

- Aislamiento del proyecto y rutas comprobadas.
- Auditoría de contratos REST/WSS por código fuente (`contratos-api.md`, `contratos-wss.md`, `auditoria-inicial.md`).
- Aplicación modular con 17 módulos JS, Three modos, máquina de estados, catálogo dinámico y simulación local.
- 56/56 pruebas unitarias ejecutadas; verificación de assets y secretos.
- Carga en navegador local sin errores JS; Lighthouse 1.00/1.00/1.00.
- CONTROL y backend sin modificaciones (HEAD y hashes idénticos).
- PDF de evidencias generado y reproducible.

## Implementado sin validar en vivo

- Adaptadores REST/WSS: contratos derivados del código, **no probados contra la API remota**.
- MediaPipe/cámara: bundle, modelo y WASM vendorificados con hashes; **sin prueba de cámara física**.
- Calibración y gestos: validados con landmarks sintéticos; **sin validación con manos reales**.
- Renovación manual: lógica y correlación implementadas; **sin `id_ejecucion` real de servidor**.

## Pendiente (requiere usuario o autorización)

| Ítem | Bloqueo |
|---|---|
| Prueba guiada de cámara, 42 landmarks, lateralidad y gestos | Sin cámara física / participación |
| REST/WSS en vivo con cliente independiente | API no responde desde este entorno; se requiere red y autorización de escrituras |
| Verificación de `openapi.json` y respuestas reales | Misma limitación de red |
| CORS para dominio Vercel | Requiere autorización y cambio en `CORS_ORIGINS` (no ejecutado) |
| Repositorio GitHub independiente | Autorizado; requiere `gh` autenticado o acción oficial del usuario |
| Sitio Vercel HTTPS | Autorizado; requiere Vercel CLI autenticada o acción oficial del usuario |
| CORS | Autorizada solo la propuesta (`docs/cors-propuesta.md`); no se modificó el backend |
| Prueba guiada de cámara | Autorizada; primer intento denegado (`NotAllowedError`), pendiente de permiso y reintento |
| Medición de FPS real | Sin cámara |

## Bloqueado por diseño

- Modo C: no se habilita sin confirmación de ESP8266 apagado, aislamiento, catálogo real, WSS/API/RDS y consentimiento de efectos en auditoría.
- No se conectó hardware, no se usaron tokens de dispositivo ni credenciales reales.
- No se promete que el árbitro frontend impida comandos de otros clientes autorizados.

## No aplicable

- Ejecución física de movimientos: fuera de alcance.
- Modificaciones de RDS, firmware, EC2, Caddy o CONTROL: prohibidas y no realizadas.

## Conclusión

El laboratorio está listo para continuar con CV-06 (validación funcional) y CV-07 (publicación) únicamente cuando se resuelvan los bloqueos de cámara, red/CORS y autorización de publicación. No se declara completa la integración remota ni el proyecto en su totalidad.
