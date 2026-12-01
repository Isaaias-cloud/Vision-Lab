# Informe consolidado CV-06.1 — limitaciones y pendientes

Fecha de actualización: 2026-12-01.

## Verificado

- Aislamiento del proyecto y rutas comprobadas.
- Auditoría de contratos REST/WSS por código fuente (`contratos-api.md`, `contratos-wss.md`, `auditoria-inicial.md`).
- Aplicación modular con tres modos, máquina de estados, catálogo dinámico y simulación local.
- 66/66 pruebas automatizadas ejecutadas; verificación de sintaxis, assets y secretos.
- Ajustes CV-06.1: renovación JWT automática serializada, estados visibles de autorización, bloqueo remoto sin veredicto del backend y desarme al perder autenticación.
- Rutas relativas de modelo/WASM y `.nojekyll` preparados para GitHub Pages bajo subdirectorio; publicación no realizada.
- PDF de evidencias generado y reproducible.

## Implementado sin validar en vivo

- Adaptadores REST/WSS: contratos derivados del código, **no probados contra la API remota**.
- MediaPipe/cámara: video visible y detección de una/dos manos, 42 landmarks, lateralidad, espejo y alineación confirmados por el usuario en local; autenticación real y FPS siguen sin medirse.
- Calibración, gestos físicos, pérdida de seguimiento, foco, cierre y responsividad: pendientes de validación guiada.
- Renovación JWT y autorización ADMIN/USUARIO: verificadas con adaptadores simulados y contratos documentados; no validadas contra FastAPI en vivo.

## Pendiente (requiere usuario o autorización)

| Ítem | Bloqueo |
|---|---|
| Calibración, gestos y rendimiento con cámara real | Requiere continuación guiada y confirmación observable |
| REST/WSS autenticados en vivo | No se autorizó login ni conexión de producción |
| Verificación de `openapi.json` y respuestas reales | Integridad externa actual no comprobable desde este entorno |
| CORS para dominio Vercel | Requiere autorización y cambio en `CORS_ORIGINS` (no ejecutado) |
| GitHub Pages/Vercel | No publicados; requieren autorización CV-07.1 |
| CORS | Solo propuesta documentada; no se modificó el backend |

## Bloqueado por diseño

- Modo C: no se habilita sin confirmación de ESP8266 apagado, aislamiento, catálogo real, WSS/API/RDS y consentimiento de efectos en auditoría.
- No se conectó hardware, no se usaron tokens de dispositivo ni credenciales reales.
- No se promete que el árbitro frontend impida comandos de otros clientes autorizados.

## No aplicable

- Ejecución física de movimientos: fuera de alcance.
- Modificaciones de RDS, firmware, EC2, Caddy o CONTROL: prohibidas y no realizadas.

## Conclusión

El laboratorio queda listo para completar la validación guiada restante de CV-06.1. La integración remota no se declara validada. La siguiente acción recomendada es CV-06.2 (pruebas de cámara, calibración, gestos, responsividad y rendimiento); CV-07.1 permanece bloqueada hasta autorización explícita de publicación.
