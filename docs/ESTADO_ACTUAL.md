# Estado actual — CV-06.1

**Fecha:** 2026-11-30  
**Repositorio:** `IoT_Vision_Lab`  
**Rama:** `main`  
**HEAD conocido:** `9d60b91a1a804420e1203e1084f043ac8620c8f6`

## Punto de continuación

La recuperación terminó después de las verificaciones históricas de API/CORS de solo lectura y del primer intento de cámara, que fue rechazado por permiso. CV-06.1 continúa en validación local; CV-07.1 sigue bloqueada.

## Preparación autorizada

- Código existente y los dos documentos modificados conservados.
- Dependencias npm fijadas en `package-lock.json`; la aplicación usa assets vendorificados y no importa directamente los paquetes, por lo que `npm ci` no es necesario para esta prueba.
- El bind solicitado en `127.0.0.1:5500` falló con `EADDRINUSE`; no se detuvieron procesos desconocidos.
- El mismo script quedó activo únicamente en `127.0.0.1:49152` como alternativa reversible: `http://localhost:49152/`.
- La comprobación HTTP desde otra ejecución quedó bloqueada por aislamiento de sockets; la carga visual queda pendiente de confirmación del usuario en el navegador.
- No se realizarán sesiones autenticadas ni comandos remotos.

## Resultados ya verificables

- `npm test`: 56/56 aprobadas.
- `npm run verify:assets`: 5/5 hashes correctos.
- `npm run check:secrets`: sin patrones detectados.
- Sintaxis JavaScript y `git diff --check`: correctos.
- Cámara real, landmarks, lateralidad, calibración, gestos físicos y FPS: pendientes de prueba guiada.
- El usuario confirmó que `npm run dev` está activo en `http://127.0.0.1:4173/`.
- Chrome mostró la aplicación con título `IoT Vision Lab — Control gestual de excavadora`.
- El usuario confirmó que el video de cámara aparece; inicialización visual de cámara: observada, sin marcar aún detección de manos.
- El usuario confirmó que una mano funciona correctamente y, en la prueba de ambas manos, confirmó 42 landmarks, lateralidad anatómica, vista espejo y alineación Canvas/video.
- Primer intento de calibración: no completó según el usuario; se clasifica como pendiente. El flujo actual captura de forma instantánea y requiere seguimiento válido de LEFT y RIGHT exactamente al pulsar «Calibrar».
- La automatización del navegador se detuvo porque no pudo determinar la URL actual de Chrome con suficiente confianza; la prueba continúa manualmente.

## Siguiente acción exacta

Continuar la prueba de cámara manualmente en la pestaña ya cargada: confirmar permiso, pulsar «Iniciar cámara» y reportar el resultado observable. No marcar pruebas físicas sin esa evidencia.

## Integridad externa

La integridad actual de CONTROL y backend permanece **desconocida** por limitación de acceso directo. Se conserva la última evidencia histórica disponible y no se atribuyen cambios nuevos a esos repositorios.
