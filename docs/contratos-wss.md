# Contratos WebSocket reales (evidencia de código fuente)

> Estado: verificado por inspección de `app/routers/hardware_ws.py`. No se abrió una sesión WSS remota desde este entorno (sin conectividad con la API; ver `auditoria-inicial.md`). Ningún evento se inventó ni se alteró el backend para generarlo.

## 1. Ruta y autenticación

`app/routers/hardware_ws.py:437-472` · `websocket_vehiculo()`:

- Ruta: **`/ws/vehiculo/{id_vehiculo}`** (sin prefijo).
- Cliente navegador: `?token=<access_token>` **o** subprotocolo `["bearer", "<access_token>"]` (`hardware_ws.py:440-446`). CONTROL usa query string (`front-end/assets/js/config.js:36-40`).
- Dispositivo: `?device_token=<secreto>` o header `x-device-token` (`hardware_ws.py:440`). **El laboratorio nunca usa device_token**.
- Si ambas credenciales → cierre `4403`. Sin credencial → `4401`. No autorizado → `4401`/`4403`; hardware duplicado → `4409`.
- Revalidación del JWT cada 15 s mientras el socket está abierto (`hardware_ws.py:491-501`).

**Riesgo residual documentado:** el token en query string puede quedar en logs de proxy/historial. El laboratorio nunca imprime la URL autenticada y ofrece modo subprotocolo. El backend es la autoridad; CORS/WSS abierto no equivale a autorización confirmada.

## 2. Mensaje inicial

Al aceptar, el servidor envía (`hardware_ws.py:480-487`):

```json
{
  "event": "estado_actual",
  "id_vehiculo": 1,
  "estado": { "id_vehiculo": 1, "id_comando": 24, "conectado": true, "fecha_hora": null },
  "device_conectado": false
}
```

Ejemplo enriquecido observado por CONTROL (`front-end/README.md:227-240`) incluye `vehiculo`, `comando`, `codigo`, `fecha_actualizacion`.

## 3. Eventos disponibles (evidencia)

| Evento | Emitido por | Archivo · línea | Requiere dispositivo |
|---|---|---|---|
| `estado_actual` | Backend al abrir | `hardware_ws.py:482-487` | No |
| `nuevo_movimiento` | `POST /vehiculos/{id}/comando`, movimientos, demos | `movimientos.py:134-149`, `movimientos_config.py:207-221`, `demo_execution.py:219-...` | No (se publica a clientes con `entregado: false`) |
| `device_connected` | Conexión de hardware | `hardware_ws.py:473-478` | Sí |
| `device_disconnected` | Desconexión de hardware | `hardware_ws.py:352-357` | Sí |
| `device_ready` | Handshake v2 | `hardware_ws.py:398-401` | Sí (handshake) |
| `estado_ack` | `ack_dispositivo` | `hardware_ws.py:404-427` | Sí (handshake + secuencia) |
| `telemetria_dispositivo` | Cualquier otro mensaje del ESP | `hardware_ws.py:430-434` | Sí |
| `error` | Fallo al publicar estado inicial o mensaje inválido | `hardware_ws.py:365-368, 488-489` | No |
| `auto_stop` | Fin de movimiento temporizado | `movimientos_config.py:72-86` | No (clientes) |
| `demo_stop` | Pausas/fin de demo | `demo_execution.py:61-83` | No (clientes) |
| `handshake_ack` | Respuesta a handshake v2 | `hardware_ws.py:387-397` | Sí |

## 4. Evento `nuevo_movimiento` (forma real)

```json
{
  "event": "nuevo_movimiento",
  "id_vehiculo": 1,
  "id_comando": 25,
  "codigo": 1,
  "conectado": true,
  "origen": "MANUAL",
  "timestamp": "2026-11-30T02:12:33.123456+00:00",
  "entregado": false,
  "estado_entrega": "REGISTRADO_SIN_DISPOSITIVO",
  "ack_no_prueba_movimiento_fisico": true
}
```

`entregado` se calcula en `_broadcast` (`hardware_ws.py:197-217`): `hay_dispositivo = device_connection_count > 0`. Si coincide una secuencia ACK: `ACK_RECIBIDO`; si hay dispositivo sin ACK: `ENVIADO_SIN_ACK`; si no hay dispositivo: `REGISTRADO_SIN_DISPOSITIVO`.

**ACK no prueba movimiento físico**: el propio payload lo declara (`hardware_ws.py:216`).

## 5. Handshake y protocolo v2 (solo documentación; no implementado en el laboratorio)

- El firmware envía `{"event":"handshake","protocolo":2,"id_vehiculo":1}`; recibe `handshake_ack` con `sesion` (generación) y provoca `device_ready` en clientes (`hardware_ws.py:381-402`).
- Los comandos al ESP se convierten a v2 en `_broadcast` (`hardware_ws.py:139-194`): `protocolo`, `id_vehiculo`, `codigo`, `sesion`, `secuencia`, `duracion_ms`, `id_ejecucion` opcional, más `id_comando` y booleanos textuales. El código 7 nunca se publica (`_codigo_publicable`, `hardware_ws.py:46-62`).
- `secuencia` monotónica por vehículo y `sesion` = generación de conexión (`protocol_v2.py:26-32, 48-70`).
- `renovacion_autorizacion` (WS backend↔ESP) se publica cada 500 ms con ventana máxima de 1500 ms (`renovacion.py:43-74`, `protocol_v2.py:15-18`). **Es un mensaje de dispositivo, no un evento del navegador ni una solicitud REST.** El laboratorio no lo genera ni lo suplanta.

## 6. Cliente WebSocket del laboratorio

`assets/js/ws-client.js`:

- `open` / `message` / `error` / `close`.
- Parseo JSON y validación de `event` contra lista conocida.
- Filtrado por `id_vehiculo` y descarto de mensajes de sockets obsoletos mediante `generation`.
- Reconexión exponencial: 1 s → 2 s → … → 15 s, máximo 6 intentos; sin 4401/4403/4409.
- Cierre explícito y cancelación de temporizador.
- **No reproduce comandos al reconectar** ni reenvía estado al abrir.
- Redacción: la URL con token nunca se registra.

## 7. Distinción de estados

| Nivel | Evidencia en laboratorio |
|---|---|
| Gesto reconocido | `gesture-engine.js` (datos puros) |
| Comando candidato | `command-controller.js` (`CONFIRMANDO_GESTO`) |
| Solicitud enviada | `RemoteCommandAdapter` / `SimulationAdapter` |
| HTTP aceptado | `201` validado en `api-client.js` |
| Evento WSS recibido | `ws-client.js` |
| Entrega al dispositivo | `entregado` / `estado_entrega` del evento |
| ACK del dispositivo | `estado_ack` (no implementado como prueba de movimiento) |
| Ejecución física | **No confirmable por el laboratorio** |

## 8. Correlación REST ↔ WSS

Existe correlación aproximada por `id_vehiculo`, `id_comando`, `codigo`, `origen` y ventana temporal; la respuesta REST no incluye `timestamp`, por lo que no hay identificador inequívoco compartido. Se documenta como aproximada; no se inventa ninguno.

## 9. Prueba con cliente independiente (pendiente)

Procedimiento en `docs/pruebas.md`: abrir la sesión del laboratorio y una segunda sesión con cliente WebSocket equivalente, con autenticación legítima de navegador, sin credenciales en evidencias. **No ejecutada**: sin acceso remoto ni autorización para escrituras REST en producción.

## 10. Evidencia CV-06.3.14: variante observada de `estado_ack`

La evidencia física histórica recibida por el usuario mostró una variante donde el ACK no repite `id_comando` en el nivel superior:

```json
{"event":"estado_ack","id_vehiculo":"1","valido":"true","registro":{"sesion":"2","secuencia":"34","codigo":"0","estado":"ACEPTADO"},"origen":"DISPOSITIVO"}
```

El cliente normaliza esta variante y correlaciona DETENER por vehículo, código 0, estado/validez, sesión conocida, secuencia nueva y frontera local de conexión/solicitud. Esto no convierte la relación REST↔WSS en un identificador inequívoco ni prueba movimiento físico. El backend y firmware no están presentes en el workspace; la variante se mantiene como evidencia observada, no como una modificación del contrato del servidor.

## 11. Evento CV-07.2-B `demo_remota_comando`

El endpoint local de demostración remota puede publicar a `active_connections` un evento con `modo: "DEMO_REMOTA"`, `estado_entrega: "PUBLICADO_DEMO_REMOTA"`, `entregado: false`, `ejecutado_fisico: false` y `ack: "NO_APLICA"`, además de vehículo, comando, código y nombre. Solo lo reciben clientes autenticados mediante JWT y autorizados para el vehículo. No se publica al conjunto de dispositivos, no se almacena en RDS y no se reproduce al reconectar hardware. Si el backend observa una conexión de hardware, rechaza la publicación con `409`.

Una conexión externa debe usar JWT de cliente, nunca `device_token`. El cierre 1006 sigue siendo un diagnóstico del cliente y no una evidencia de rechazo JWT: se deben revisar el HTTP del handshake, la ruta, TLS, `Upgrade`, proxy/Caddy y logs correlacionados. No se realizó esa conexión remota.
