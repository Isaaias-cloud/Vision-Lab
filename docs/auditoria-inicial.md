# Auditoría inicial — CV-01

**Fecha de inspección:** 2026-11-30T20:08:25-06:00
**Alcance:** solo lectura sobre CONTROL, backend y respaldos. Ninguna modificación fuera de `IoT_Vision_Lab`.

## 1. Rutas verificadas

| Ruta | Resultado |
|---|---|
| `…\IoT\Proyecto_carrito` | Existe |
| `…\Proyecto_carrito\python-apis` | Existe |
| `…\Proyecto_carrito\front-end` | Existe |
| `…\Proyecto_carrito_backups` | Existe (no utilizado como fuente definitiva) |
| `…\IoT\IoT_Vision_Lab` | Existía vacía; se confirma aislamiento |

## 2. Estado Git inicial (preexistente, no modificado)

| Repositorio | HEAD | Estado |
|---|---|---|
| `front-end` (CONTROL) | `ef1430ad9418b782477ef678f8151879f4f5f4c8` | Limpio (`git status --porcelain` sin salida) |
| `python-apis` (backend) | `4768479893dc1a6b87c4c38887d8be652af18fb7` | **Modificaciones preexistentes** |

Modificaciones preexistentes del backend (fase de endurecimiento de seguridad en curso; **no se tocaron**):

- Modificados: `app/database.py`, `app/main.py`, `app/repositories/auth.py`, `app/repositories/guest.py`, `app/repositories/owner_demos.py`, `app/routers/admin.py`, `app/routers/comandos.py`, `app/routers/demo_execution.py`, `app/routers/demos.py`, `app/routers/hardware_ws.py`, `app/routers/movimientos.py`, `app/routers/movimientos_config.py`, `app/routers/owner_demos.py`, `app/schemas.py`, `app/security.py`, `app/services.py`.
- Sin seguimiento (nuevos, en progreso): `app/control_policy.py`, `app/demo_runtime.py`, `app/ejecuciones.py`, `app/handshake.py`, `app/log_redaction.py`, `app/protocol_v2.py`, `app/renovacion.py` y pruebas `test_phase*` / `test_final_backend.py`.

**Conclusión:** el código local del backend contiene trabajo no confirmado como desplegado. El laboratorio no asume que esas correcciones están vigentes en producción y no interacts con esa fase.

### Hashes SHA-256 registrados (inicio)

| Archivo | SHA-256 (16 primeros) |
|---|---|
| `python-apis/app/main.py` | `e43d8116cfc58ca128e4b8f79f9572dcc6d03b7c86fe0121bd58276862ec69b5` |
| `python-apis/app/config.py` | `253bdce43d93c48e3e34076efc4d2edf79270a5425918c72e36711e017e3e7eb` |
| `python-apis/app/security.py` | `a0cb91f9cf4d74c2a31d6d0eff0ad046869c463f50e5f33c3307964155a102c3` |
| `python-apis/app/routers/movimientos.py` | `a9c7a7577122847530fd813dabb14b4fe948dc3439a7c91a26d612f13119cfbb` |
| `python-apis/app/routers/hardware_ws.py` | `ba51bfbcd83ee287f8a5960dafe0e7ea4d66b66af16955ca0cbd63f9442702e7` |
| `python-apis/app/renovacion.py` | `df896a16ba1f07747471f7e9bd50d58d94da309b39e362f452a729b744e5bbca` |
| `python-apis/app/ejecuciones.py` | `32f2240d385ac08a44f3d6bf6c0a2d1af371970c6a6f815fa94377de9074feca` |
| `python-apis/app/control_policy.py` | `010f16b172154eced00cd9cd6badb2de4837fc39e8ed22fb43fc4fd1494e127d` |
| `front-end/assets/js/config.js` | `f3e915826de920e6ad1208e2df33abee5bd853e964f25d9ee1266ede6c518894` |
| `front-end/assets/js/app.js` | `6a8d4d175b4f8e1c12d4f2d5e251552904080c807ea9e2ce8f86c0b167a08933` |
| `front-end/assets/js/domain.js` | `e54d4f4de34f097c4c2a38c4411e8d09d0779f8be0c3321043b81390abb2e740` |

## 3. Fuentes inspeccionadas

**Backend:** `app/main.py`, `app/config.py`, `app/security.py`, `app/schemas.py`, `app/control_policy.py`, `app/protocol_v2.py`, `app/handshake.py`, `app/renovacion.py`, `app/ejecuciones.py`, `app/demo_runtime.py`, `app/rate_limit.py`, `app/log_redaction.py`, `app/routers/{auth,comandos,estado,movimientos,movimientos_config,hardware_ws,demo_execution}.py`.

**Frontend CONTROL:** `assets/js/{config,auth-session,rest-client,websocket-service,vehicle-session,app,domain,monitoring,monitoring-state}.js`, `README.md`.

**No se leyó el contenido de `.env`** (solo `.env.example`, plantilla sin secretos reales).

## 4. Hallazgos principales

1. **Versión declarada:** FastAPI `2.1.0` (`main.py:49`), coherente con `expectedApiVersion`. No verificado en vivo (ver bloqueo 6).
2. **Autenticación:** `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` (`routers/auth.py`). Bearer JWT con validación de sesión activa en RDS (`security.py:30-77`). CONTROL conserva tokens en `sessionStorage`; el laboratorio los mantiene **solo en memoria**.
3. **Catálogo:** `GET /comandos/vehiculo/{id}` con `require_vehicle_access` (`routers/comandos.py:76-84`). Los `id_comando` reales se resuelven desde el catálogo; los históricos 24–37 son solo antecedentes.
4. **Envío:** `POST /vehiculos/{id}/comando`, 201, cuerpo `{id_comando, conectado, origen, id_ejecucion?}` (`schemas.py:155-176`, `routers/movimientos.py:49-170`).
5. **Renovación manual real:** misma ruta con `origen: "RENOVACION_MANUAL"` y `id_ejecucion` opaco emitido por el servidor (`ejecuciones.py:97-124`). Solo se emite si `entregado > 0`. TTL local 3 s (`ejecuciones.py:16`). El bucle secuencial de 500 ms ya existe en CONTROL (`app.js:103-130`).
6. **WS navegador:** `/ws/vehiculo/{id}` con `?token=<access_token>` o subprotocolo `["bearer", token]` (`hardware_ws.py:437-465`). El dispositivo usa `device_token` o `x-device-token`, **no se usa en el laboratorio**.
7. **Eventos WSS reales:** `estado_actual`, `nuevo_movimiento`, `device_connected`, `device_disconnected`, `device_ready`, `estado_ack`, `telemetria_dispositivo`, `error`, `auto_stop`, `demo_stop`, `handshake_ack`.
8. **`entregado`:** `manager.broadcast_to_devices(...) > 0`; es presencia de suscriptor de hardware, **no ACK ni movimiento físico** (`movimientos.py:146-149`, `hardware_ws.py:197-217`). El payload al cliente incluye `estado_entrega` y `ack_no_prueba_movimiento_fisico: true`.
9. **CORS:** `CORSMiddleware` con `allow_origins=list(CORS_ORIGINS)` desde entorno (`main.py:57-63`). La plantilla `python-apis/.env.example:26` sugiere `https://isaaias-cloud.github.io,http://localhost,http://localhost:5500`. **El dominio Vercel nuevo no está autorizado según la evidencia disponible**; requiere cambio explícito backend (no ejecutado).
10. **Riesgos pendientes del backend:** estado en memoria por proceso (`ejecuciones.py`, `renovacion.py`, `handshake.py`, `demo_runtime.py`) sin sincronización entre workers; el propio código advierte que debe ejecutarse con un solo worker. No se modificó ni se promete corregir.
11. **Código 7 y 11:** el backend bloquea 7 siempre (`security.py:166-189`); 0 es DETENER y 11 no está bloqueado por el backend, pero se excluye en el laboratorio por decisión de alcance.
12. **Sin hardware:** no se conectó ESP8266/ESP32, puertos COM, motores ni actuadores. No se enviaron comandos REST/WSS a producción.

## 5. Datos faltantes / bloqueos

| Ítem | Estado | Acción requerida |
|---|---|---|
| API pública remota | **Resuelto en CV-06.1**: el timeout inicial fue transitorio. DNS A = `3.223.103.55`, TCP/443 abierto, TLS handshake correcto. `GET /health` → 200 `{"status":"ok","version":"2.1.0","message":"IoT Car API lista"}`. | Verificado en vivo; sin sesiones autenticadas ni escrituras. |
| `GET /health/db` | 200 `{"status":"ok","rds":"connected","database":"mysql"}`. | Verificado en vivo. |
| `GET /openapi.json` | 200, `openapi 3.1.0`, `info.version 2.1.0`, mismo título y descripción que el código local. | Verificado en vivo; confirma versión desplegada. |
| CORS para dominio Vercel | No autorizado según evidencia; dominio definitivo aún por determinar. | Autorización expresa y cambio mínimo en `CORS_ORIGINS` del backend (no ejecutado). |
| Concurrencia multi-worker | Riesgo pendiente en backend. | Corrección futura fuera del alcance del laboratorio. |
| Cámara física / lateralidad real | No ejecutado: sin participación del usuario. | Procedimiento guiado en `docs/pruebas.md`. |
| Modo C remoto | Bloqueado por diseño hasta autorización explícita y comprobación de aislamiento. | No se habilita automáticamente. |

## 6. Decisiones de arquitectura derivadas

- El motor de gestos es puro e independiente de red/DOM/MediaPipe.
- Tres modos rígidos; local por defecto y sin sondeo remoto.
- Catálogo simulado marcado con `simulated: true`; catálogo real solo desde `GET /comandos/vehiculo/{id}`.
- STOP con deduplicación automática; STOP explícito siempre prioritario.
- Renovaciones secuenciales, sin `setInterval`, con generaciones que invalidan respuestas tardías.
- Indicadores API/RDS/WSS/dispositivo independientes; WSS no implica dispositivo conectado.

## 7. Verificación de integridad al cierre

Ver `docs/evidencias/integridad-final.md`. No se ejecutaron `git reset`, `clean`, `checkout` ni operaciones destructivas sobre repositorios existentes.
