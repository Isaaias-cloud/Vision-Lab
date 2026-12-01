# Estado actual — CV-06.1

**Fecha:** 2026-12-01
**Repositorio:** `IoT_Vision_Lab`  
**Rama:** `main`  
**HEAD de cierre CV-06.1:** commit local creado; consultar con `git rev-parse HEAD`.

## Punto de continuación

La recuperación terminó y CV-06.1 continúa desde el punto autorizado. Se implementaron ajustes locales de autenticación/autorización y se mantienen bloqueadas la autenticación real, la publicación y cualquier conexión a producción.

## Preparación autorizada

- Código existente y los dos documentos modificados conservados.
- Dependencias npm fijadas en `package-lock.json`; la aplicación usa assets vendorificados y no importa directamente los paquetes, por lo que `npm ci` no es necesario para esta prueba.
- El usuario inició el servidor existente con `npm run dev` en `http://127.0.0.1:4173/`.
- `npm ci` no fue necesario: las dependencias están fijadas y el laboratorio usa assets vendorificados sin importarlas directamente en ejecución.
- No se realizaron login, REST/WSS autenticados, publicación ni conexión de hardware.
- No se realizarán sesiones autenticadas ni comandos remotos.

## Resultados ya verificables

- `npm test`: 66/66 aprobadas.
- `npm run verify:assets`: 5/5 hashes correctos.
- `npm run check:secrets`: sin patrones detectados.
- Sintaxis JavaScript y `git diff --check`: correctos.
- Renovación JWT automática serializada, expiración, estados 401/403/409 y WSS 4401/4403/4409: cubiertos por regresión simulada.
- Rutas relativas de modelo/WASM y `.nojekyll`: preparados por inspección; no publicados.
- El usuario confirmó video, una/dos manos, 42 landmarks, lateralidad, vista espejo y alineación Canvas/video.
- Calibración, gestos físicos, pérdida de seguimiento, foco, cierre, responsividad y FPS: pendientes.
- El usuario confirmó que `npm run dev` está activo en `http://127.0.0.1:4173/`.
- Chrome mostró la aplicación con título `IoT Vision Lab — Control gestual de excavadora`.
- El usuario confirmó que el video de cámara aparece; inicialización visual de cámara: observada, sin marcar aún detección de manos.
- El usuario confirmó que una mano funciona correctamente y, en la prueba de ambas manos, confirmó 42 landmarks, lateralidad anatómica, vista espejo y alineación Canvas/video.
- Primer intento de calibración: no completó según el usuario; se clasifica como pendiente. El flujo actual captura de forma instantánea y requiere seguimiento válido de LEFT y RIGHT exactamente al pulsar «Calibrar».
- No se debe marcar ninguna prueba pendiente como aprobada sin nueva evidencia observable o confirmación explícita.

## Siguiente acción exacta

Continuar con CV-06.2: calibración guiada, comandos físicos, STOP, pérdida/foco/cierre, responsividad en 360/390/768/1024 px y FPS. Registrar cada resultado como aprobado solo con evidencia o confirmación; mantener CV-07.1 bloqueada.

## Integridad externa

La integridad actual de CONTROL y backend permanece **desconocida** por limitación de acceso directo. Se conserva la última evidencia histórica disponible y no se atribuyen cambios nuevos a esos repositorios.
