# Contratos REST reales (evidencia de código fuente)

> Estado: **verificado por inspección de código**, no verificado en vivo (la API remota no respondió desde este entorno; ver `auditoria-inicial.md`). No se inventaron respuestas. Todas las rutas se derivan del código local del backend, que puede diferir de lo desplegado.

## Matriz de evidencia

| # | Contrato | Archivo · función · ruta |
|---:|---|---|
| 1 | Salud API | `app/main.py:81-85` · `health()` · `GET /` y `GET /health` |
| 2 | Salud RDS | `app/main.py:87-114` · `database_health()` · `GET /health/db` |
| 3 | Login | `app/routers/auth.py:33-35` · `login()` · `POST /auth/login` |
| 4 | Refresh | `app/routers/auth.py:38-40` · `refresh()` · `POST /auth/refresh` |
| 5 | Logout | `app/routers/auth.py:43-46` · `logout()` · `POST /auth/logout` |
| 6 | Perfil | `app/routers/auth.py:49-51` · `me()` · `GET /auth/me` |
| 7 | Catálogo | `app/routers/comandos.py:76-84` · `obtener_comandos_vehiculo()` · `GET /comandos/vehiculo/{id}` |
| 8 | Envío / renovación / STOP | `app/routers/movimientos.py:49-170` · `enviar_comando()` · `POST /vehiculos/{id}/comando` |
| 9 | Estado actual | `app/routers/estado.py:36-47` · `obtener_estado()` · `GET /estado/vehiculo/{id}` |
| 10 | Historial | `app/routers/movimientos.py:177-196` · `obtener_historial()` · `GET /vehiculos/{id}/historial` |
| 11 | Esquemas de cuerpo | `app/schemas.py:155-176` (`ComandoEnviar`, `ComandoResponseMovimiento`) |
| 12 | Auth/RBAC | `app/security.py:30-77, 96-189` |
| 13 | Política de comandos | `app/control_policy.py:13-81` |
| 14 | Código 7 | `app/security.py:166-189`, `app/routers/movimientos.py:98-101` |
| 15 | Renovación opaca | `app/ejecuciones.py:71-124` |
| 16 | Rate limit login | `app/rate_limit.py:8-29`, `app/config.py:31-32` |
| 17 | CORS | `app/main.py:57-63`, `app/config.py:65-70`, `.env.example:26` |

## 1. Métodos y rutas reales

Ver matriz. El método de envío es **POST** (nunca GET). `PROYECTO_CONFIG.commandPath = /vehiculos/{id}/comando` coincide con el router.

## 2–3. Autenticación de navegador y sesión

- `POST /auth/login` con `{"email": string, "password": string}` → `UserSessionResponse` (`schemas.py:511-513, 524-529`):
  ```json
  { "access_token": "…", "refresh_token": "…", "token_type": "bearer", "expires_in": 900 }
  ```
  La API usa `HTTPBearer` (`security.py:15`), el cliente envía `Authorization: Bearer <access_token>` (`front-end/assets/js/rest-client.js:43-45`).
- `POST /auth/refresh` con `{"refresh_token": "…"}` → la misma estructura. CONTROL evita reintentos concurrentes implícitos y el laboratorio usa un único `refreshing` promise.
- `POST /auth/logout` con `{"refresh_token": "…"}` → **204** (`auth.py:43`).
- Cierre de sesión del laboratorio también ocurre ante 401: cancela ejecución, desarma y no reenvía el movimiento anterior.

**Tokens:** se mantienen en memoria (`auth-session.js` del laboratorio). CONTROL los guarda en `sessionStorage` (`front-end/assets/js/auth-session.js:13,58`), patrón que **no se replica**.

## 4. Permisos por rol y vehículo

`security.py:96-141`:
- `ADMIN`: requiere soporte vigente para unidades vendidas.
- `USUARIO`: propietario de la unidad (`es_propietario`).
- `INVITADO`: solo reserva activa (`tiene_reserva`) y demos de empresa.
- Sin acceso → 403; unidad inexistente/no visible → 404.

## 5. Catálogo autorizado

`GET /comandos/vehiculo/{id}` devuelve `list[ComandoResponse]` (`schemas.py:84-90`):

```json
[
  { "id_comando": 24, "id_vehiculo": 1, "nombre": "DETENER", "codigo": 0, "descripcion": "…", "activo": true }
]
```

Los IDs 24–37 son **antecedentes históricos**, no constantes. El laboratorio construye `byCode`/`byId` en tiempo de ejecución (`command-catalog.js`). Catálogo simulado: ids `9000 + código`, `origen: "SIMULADO"`, marcado `simulated: true` y sin códigos 7/11.

## 6–7. Identificador real y diferencia `id_comando` vs `codigo`

- `id_comando`: PK local de RDS, **opaco**, se envía en el cuerpo REST.
- `codigo`: número del firmware (0–13), se deriva del catálogo en el servidor y viaja al ESP dentro del evento WS.
- El motor de gestos produce **códigos semánticos**; `command-catalog.js` resuelve el `id_comando` autorizado. Nunca se hardcodea.

## 8. JSON exacto para iniciar un comando

`POST /vehiculos/1/comando` (`schemas.py:155-163`, `front-end/assets/js/domain.js:76-81`, `README.md:204-212`):

```json
{
  "id_comando": 25,
  "conectado": true,
  "origen": "MANUAL"
}
```

`id_comando` debe ser > 0; `conectado` booleano; `origen` cadena 1–30 (por defecto `MANUAL`). Campo opcional `id_ejecucion` (string ≤ 64) **solo** para renovaciones.

## 9. JSON exacto para renovar

```json
{
  "id_comando": 25,
  "conectado": true,
  "origen": "RENOVACION_MANUAL",
  "id_ejecucion": "<token opaco emitido por el servidor>"
}
```

Evidencia: `movimientos.py:79-93`, `front-end/assets/js/app.js:119-127`, `app/ejecuciones.py:97-124`. El token se valida contra usuario/sesión, vehículo, comando/código y generación del dispositivo. errores: 404 (no existe/venció), 403 (otro usuario), 409 (otro vehículo/comando/sesión), 422 (DETENER como renovación).

## 10. JSON exacto para DETENER

```json
{
  "id_comando": 24,
  "conectado": true,
  "origen": "MANUAL"
}
```

Sin `id_ejecucion`. `is_stop()` (`control_policy.py:64-73`) identifica DETENER por código 0 respaldado por nombre. DETENER cancela demo, movimiento temporizado y ejecución manual (`movimientos.py:103-110`), incluso sin dispositivo.

## 11. Respuesta HTTP real

`ComandoResponseMovimiento` (`schemas.py:166-176`), status **201**:

```json
{
  "message": "Comando registrado correctamente",
  "id_vehiculo": 1,
  "id_comando": 25,
  "conectado": true,
  "origen": "MANUAL",
  "entregado": false,
  "id_ejecucion": null
}
```

`id_ejecucion` aparece **solo** en una solicitud inicial de movimiento (`is_movement`) con `entregado > 0` (`movimientos.py:151-160`). Con dispositivo desconectado: `entregado: false` y **sin token**; el laboratorio no simula uno real ni renueva (`command-controller.js`).

## 12. Significado de `entregado`

`entregado = manager.broadcast_to_devices(...) > 0` (`movimientos.py:146-148`). Indica que al menos un socket de hardware recibió el mensaje. **No** significa ACK, ni ejecución física, ni confirmación de RDS más allá de la transacción propia. El cliente WSS recibe además `estado_entrega` (`ACK_RECIBIDO` / `ENVIADO_SIN_ACK` / `REGISTRADO_SIN_DISPOSITIVO`) y `ack_no_prueba_movimiento_fisico: true` (`hardware_ws.py:197-217`).

## 13. Identificador de ejecución manual

`id_ejecucion`: string opaco `secrets.token_urlsafe(18)` (`ejecuciones.py:82`), distinto del `id_ejecucion` uint32 del protocolo de dispositivo (`protocol_v2.py:35-45`). El navegador **no lo genera**: solo lo devuelve en renovaciones. TTL de la ejecución manual: 3 s (`ejecuciones.py:16`), renovado en cada refresh.

## 14. Condiciones de validez/expiración

`ejecuciones.py:97-124`: existe, mismo vehículo, mismo propietario (`("usuario", id)` o `("invitado", id_sesion)`), mismo `id_comando` y `codigo`, misma generación de dispositivo, no vencida. La generación se crea con la sesión de hardware (`demo_runtime.device_generation`). Cambiar de dispositivo invalida el token.

## 15. Autenticación WebSocket del navegador

Ver `contratos-wss.md`. En REST, el Bearer se envía en header; en WSS, `?token=` o subprotocolo.

## 16. Eventos WSS disponibles

Ver `contratos-wss.md`.

## 17–18. Eventos sin/hasta dispositivo

- Sin dispositivo: `nuevo_movimiento` **sí se publica a clientes** con `entregado: false` y `estado_entrega: REGISTRADO_SIN_DISPOSITIVO` (`movimientos.py:149`, `hardware_ws.py:197-217`). No se publica al ESP.
- Requieren handshake/ dispositivo: `device_connected`, `device_ready`, `estado_ack`, `telemetria_dispositivo`, `device_disconnected`, `handshake_ack` (`hardware_ws.py:381-434, 473-478, 352-357`).

## 19. Correlación REST ↔ WSS

El backend publica `id_vehiculo`, `id_comando`, `codigo`, `origen` y `timestamp` ISO UTC (`movimientos.py:134-143`). No hay un campo de correlación inequívoco para la respuesta REST (que no devuelve `timestamp`). El laboratorio correlaciona por **ventana temporal aproximada** + vehículo + id_comando + código, y lo etiqueta como aproximado; no inventa IDs.

## 20. Diagnóstico API/RDS/dispositivo

- `GET /health` → `{"status":"ok","version":"2.1.0","message":"IoT Car API lista"}`.
- `GET /health/db` → `{"status":"ok","rds":"connected","database":"mysql"}`; fallo → **503** con `{"status":"error","rds":"disconnected","detail":"…"}` (`schemas.py:20-33`).
- Dispositivo: solo WSS (`device_connected`/`device_ready`/`device_disconnected` o `estado_actual.device_conectado`). No se deduce de WSS abierto.

## 21. CORS

`main.py:57-63` usa `CORS_ORIGINS` del entorno (`config.py:65-70`). `.env.example:26` sugiere `https://isaaias-cloud.github.io,http://localhost,http://localhost:5500`. `allow_credentials: false`. Posible origen Vercel: **no autorizado**; no se usa `no-cors`, proxies ni wildcards. Propuesta mínima (no ejecutada): añadir el dominio Vercel exacto a `CORS_ORIGINS` en el entorno del backend, previa autorización.

## 22. Errores HTTP

| Código | Significado observado en código |
|---|---|
| 401 | Token ausente/inválido/revocado; `WWW-Authenticate: Bearer` (`security.py:51-54`) |
| 403 | Rol, propiedad, modelo/capacidad, código 7 o soporte insuficiente |
| 404 | Unidad/comando/demo/ejecución inexistente |
| 409 | Conflicto de ejecución, vehículo, demo o renovación cancelada |
| 422 | Validación Pydantic; DETENER como renovación; rango de código |
| 429 | Límite de intentos de login (`rate_limit.py`) |
| 5xx | Error de BD o servidor con detalle sanitizado |

## 23. Riesgos de concurrencia

`ejecuciones.py`, `renovacion.py`, `handshake.py` y `demo_runtime.py` mantienen estado **en memoria por proceso** y advierten que el backend debe correr con un solo worker. Un DETENER concurrente puede cancelar una renovación en curso; el código revalida antes de publicar (`movimientos.py:125-132`). El frontend usa generaciones para ignorar respuestas tardías, pero **no puede impedir** que otro cliente autorizado envíe comandos: eso requiere corrección del backend.

## 24. Código local vs desplegado

No es verificable desde este entorno (sin respuesta HTTP remota). El backend local tiene cambios sin commitear listados en `auditoria-inicial.md`; se documenta la diferencia como **pendiente**, no se asume despliegue.

## 25. Endpoint local de demostración remota CV-07.2-B

El backend local añade `POST /vehiculos/{id_vehiculo}/demo-remota/comando` para publicar un evento efímero únicamente a clientes WSS JWT autorizados. Solicita `{"id_comando": 25}` y responde `202` con `modo: "DEMO_REMOTA"`, `estado_entrega: "PUBLICADO_DEMO_REMOTA"`, `entregado: false`, `ejecutado_fisico: false`, `ack: "NO_APLICA"` y `clientes_publicados`.

No actualiza estado, historial, ejecución manual ni RDS, no requiere ESP8266 y no llama a `broadcast_to_devices`. Se rechazan códigos 7 y 11, publicaciones demasiado rápidas (`429`) y cualquier conexión de hardware presente (`409`). La autorización de vehículo conserva las reglas ADMIN/USUARIO existentes. Este endpoint es una publicación de demostración, no una validación autenticada de REST/WSS de producción: su disponibilidad remota y despliegue no han sido comprobados.
