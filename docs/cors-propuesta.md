# Propuesta de CORS (solo análisis; NO aplicada)

**Autorización recibida:** analizar y preparar la propuesta exclusivamente. **No se modificó** `.env`, FastAPI, EC2, Caddy, CONTROL ni se reiniciaron servicios.

## 1. Estado actual (evidencia)

- `python-apis/app/main.py:57-63`: `CORSMiddleware(allow_origins=list(CORS_ORIGINS), allow_methods=[...], allow_headers=["Authorization","Content-Type","Accept"], allow_credentials=False)`.
- `python-apis/app/config.py:65-70`: `CORS_ORIGINS = tuple(origin.strip() for origin in os.getenv("CORS_ORIGINS","").split(",") if origin.strip())`.
- `python-apis/.env.example:26`: `CORS_ORIGINS=https://isaaias-cloud.github.io,http://localhost,http://localhost:5500` (plantilla; el valor desplegado no se leyó).
- Origen actual de CONTROL: `https://isaaias-cloud.github.io` (`front-end/README.md:304`).

## 2. Cambio mínimo propuesto

Reemplazar el valor de la variable de entorno `CORS_ORIGINS` en el despliegue por la lista exacta:

```text
CORS_ORIGINS=https://isaaias-cloud.github.io,http://localhost,http://localhost:5500,https://<DOMINIO_VERCEL_DEFINITIVO>
```

Reglas aplicadas:

- Se conservan **todos** los orígenes actuales, incluido `https://isaaias-cloud.github.io`.
- Se añade **únicamente** el origen HTTPS definitivo del laboratorio en Vercel.
- Sin comodines (`*`), sin regex, sin `null`, sin `no-cors`, sin proxies.
- Sin cambios en código Python ni en Caddy.
- `allow_credentials` permanece `false` (coherente con el cliente, que usa `credentials: "omit"`).

El marcador `<DOMINIO_VERCEL_DEFINITIVO>` debe sustituirse por el hostname real entregado por Vercel (sin barra final, sin ruta, con `https://`). No se inventa una URL.

## 3. Validación propuesta (antes de aplicar en producción)

1. Confirmar el hostname exacto de Vercel (`vercel inspect` o panel oficial) y que el sitio responde HTTPS.
2. Desde el origin de Vercel, ejecutar una petición `OPTIONS` preflight a `https://api-iot-26.duckdns.org/health` con:
   - `Origin: https://<DOMINIO_VERCEL_DEFINITIVO>`
   - `Access-Control-Request-Method: GET`
   - `Access-Control-Request-Headers: authorization,content-type,accept`
3. Verificar que la respuesta incluya `Access-Control-Allow-Origin` igual al origen exacto (no `*`) y los métodos/headers esperados.
4. Repetir el preflight para `POST /vehiculos/1/comando` **sin enviar la solicitud real** (solo `OPTIONS`).
5. Repetir preflight desde `https://isaaias-cloud.github.io` para comprobar que no se perdió el acceso de CONTROL.
6. Confirmar que no se habilitó `Access-Control-Allow-Credentials: true`.

Si la API no responde desde el entorno de validación, el resultado se documenta como **no verificado**, no como aprobado.

## 4. Procedimiento de reversión

1. Restaurar el valor anterior exacto de `CORS_ORIGINS` en el gestor de secretos/entorno del backend (no en el repositorio).
2. Reiniciar el servicio siguiendo el procedimiento operativo ya existente del proyecto (registro previo de ventana de cambio). **No ejecutado por el laboratorio.**
3. Repetir los preflights de CONTROL para confirmar que el origen original vuelve a funcionar.
4. Documentar hora, motivo y resultado. El frontend del laboratorio seguirá funcionando en modo local; el diagnóstico remoto quedará no disponible.

## 5. Verificación de preflight observada (CV-06.1, solo lectura)

Solicitudes `OPTIONS /health` con `Origin` y `Access-Control-Request-Headers: authorization,content-type,accept`:

| Origin | Resultado |
|---|---|
| `http://localhost:5500` | `200 OK`, `Access-Control-Allow-Origin: http://localhost:5500`, método GET permitido |
| `http://127.0.0.1:4173` | `400 Bad Request`, cuerpo `Disallowed CORS origin` |
| `https://iot-vision-lab.vercel.app` (ejemplo) | `400 Bad Request`, cuerpo `Disallowed CORS origin` |

Conclusión: el backend sí aplica CORS exacto; el laboratorio debe servirse desde `http://localhost:5500/` para diagnóstico local. El dominio Vercel definitivo requiere autorización independiente.

## 6. Estado

| Ítem | Estado |
|---|---|
| Análisis y propuesta | **Completado** |
| Dominio Vercel definitivo | Pendiente (se conocerá tras la publicación autorizada) |
| Modificación de `CORS_ORIGINS` | **No ejecutada**; requiere autorización independiente |
| Reinicio de servicios | **No ejecutado** |
| Verificación en vivo | Bloqueada por falta de conectividad con la API en este entorno |
