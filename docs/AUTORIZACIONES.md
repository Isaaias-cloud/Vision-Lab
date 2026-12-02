# Autorizaciones y restricciones

## Autorizado en CV-06.2.1

- Implementar el rediseño de reconocimiento de gestos exclusivamente dentro de `IoT_Vision_Lab`, conservando las modificaciones CV-06.2 existentes.
- Instalar dependencias fijadas con `npm ci` únicamente si fueran necesarias.
- Iniciar el servidor local ya autorizado y realizar pruebas guiadas exclusivamente en simulación local.
- Realizar pruebas sintéticas de los códigos 0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 12 y 13; mantener 7 deshabilitado y 11 solo local.
- Añadir regresiones para cada defecto reproducible sin alterar los contratos REST/WSS ni las protecciones de CV-06.1.
- Corregir defectos dentro de este repositorio y añadir regresiones.
- Reconciliar documentación, actualizar evidencias, regenerar el PDF y crear un commit local cuando las pruebas estén verificadas.
- Mantener la sesión de autenticación únicamente simulada en pruebas; no introducir credenciales, JWT ni sesiones autenticadas reales.
- Actualizar `AGENTS.md`, `docs/ESTADO_ACTUAL.md`, este archivo, pruebas, informe y evidencias antes de esperar intervención del usuario.

## Continuación autorizada CV-06.2.2

- Inspeccionar y corregir exclusivamente la clasificación de palma abierta dentro de `IoT_Vision_Lab`.
- Añadir instrumentación opcional, desactivada por defecto, sin conservar ni transmitir imágenes, video o landmarks.
- Añadir regresiones sintéticas y actualizar la documentación/evidencias locales.
- Mantener sin cambios CONTROL, FastAPI, RDS, firmware, EC2, Caddy y CORS; no hacer login, hardware, REST/WSS remoto, publicación ni push.

## Continuación autorizada CV-06.2.3

- Corregir exclusivamente la orientación lateral de la palma y la estabilización/diagnóstico temporal dentro de `IoT_Vision_Lab`, preservando la tabla canónica.
- Añadir regresiones sintéticas para códigos 2, 4, 9 y 10, normal cruda/corregida, espejo, códigos 1/12/13 y estabilidad de una sola mano.
- Actualizar documentación, evidencias y PDF; crear únicamente un commit local verificado.
- Mantener simulación local, sin login, hardware, COM, REST/WSS remoto, secretos, publicación ni push.

## Continuación autorizada CV-06.2.4

- Modificar exclusivamente el reconocimiento ergonómico de los códigos 2, 4, 9 y 10 dentro de `IoT_Vision_Lab`.
- Conservar sin cambios los demás códigos, el catálogo, autenticación, autorización, estabilidad, DETENER y las protecciones remotas.
- Añadir regresiones sintéticas con landmarks 3D coherentes, actualizar documentación/evidencias/PDF y crear solo un commit local.
- Mantener simulación local; no realizar login, hardware, COM, REST/WSS remoto, publicación ni push.

## Continuación autorizada CV-06.2.5

- Corregir exclusivamente la clasificación de pulgar exterior con dorso visible para códigos 2 y 10 dentro de `IoT_Vision_Lab`.
- Añadir evidencia 3D localizada y dirección exterior en coordenadas de la mano, sin relajar umbrales globales ni cambiar la tabla aprobada.
- Añadir regresiones sintéticas, diagnóstico opcional, documentación, evidencias y PDF; crear únicamente un commit local verificado.
- Mantener pendientes las pruebas físicas hasta confirmación del usuario; no realizar login, hardware, COM, REST/WSS remoto, publicación ni push.

## Continuación autorizada CV-06.2.6

- Sustituir exclusivamente los gestos de códigos 12 y 13 por pulgar derecho arriba/abajo con cuatro dedos flexionados.
- Conservar sin cambios los demás códigos, catálogo, autenticación, autorización, estabilidad y protecciones REST/WSS.
- Añadir regresiones sintéticas, diagnóstico, documentación, evidencias y PDF; crear únicamente un commit local verificado.
- Mantener simulación local; no realizar login, hardware, COM, REST/WSS remoto, publicación ni push.

## Continuación autorizada CV-06.2.7

- Corregir exclusivamente la priorización y precisión de DETENER ante puño cerrado o pulgar ambiguo sobre dedos flexionados.
- Conservar la distribución de gestos, las zonas verticales/laterales, autenticación, autorización y contratos REST/WSS.
- Añadir métricas efímeras, regresiones sintéticas, documentación, evidencias y PDF; crear únicamente un commit local verificado.
- Mantener simulación local; no realizar login, hardware, COM, REST/WSS remoto, publicación ni push.

## Continuación autorizada CV-06.2.8

- Corregir exclusivamente la estabilidad de los pulgares exteriores con dorso visible para los códigos 2 y 10, conservando su distribución y la prioridad de DETENER.
- Combinar evidencia 2D/3D localizada por dedo, dirección exterior anatómica y separación normalizada sin bajar `fistThumbMaxClusterRatio` ni introducir excepciones incondicionales.
- Añadir regresiones sintéticas, diagnóstico efímero, documentación, evidencias y PDF; crear únicamente un commit local verificado.
- Mantener pendientes las pruebas físicas hasta confirmación explícita del usuario; no realizar login, hardware, COM, REST/WSS remoto, publicación ni push.

## Continuación autorizada CV-06.2.9

- Corregir exclusivamente el pulgar exterior derecho del código 10; conservar sin cambios 2, 4, 8, 9, 12 y 13.
- Evaluar una banda continua `DORSO_OBLICUO` solo con evidencia combinada de orientación, lateralidad derecha, pulgar exterior, separación y flexión verificable de los cuatro dedos.
- Mantener `fistThumbMaxClusterRatio=0.72`, DETENER ante evidencia insuficiente, 7 deshabilitado y 11 solo local.
- Añadir regresiones, documentación, evidencias y PDF; crear únicamente un commit local verificado. Mantener simulación local, sin login, hardware, COM, REST/WSS remoto, publicación ni push.

## No autorizado

- Cambios en CONTROL, FastAPI, RDS, firmware, EC2, Caddy o CORS.
- Acceso a puertos COM o conexión de hardware.
- Sesiones autenticadas en producción, comandos REST/WSS remotos o exposición de credenciales.
- Almacenamiento o transmisión de video, imágenes o landmarks.
- Publicación, push, GitHub o Vercel hasta autorización independiente para CV-07.1.
- Operaciones destructivas de Git o descarte de modificaciones existentes.

## Continuación autorizada CV-06.3

- Preparar exclusivamente dentro de IoT_Vision_Lab el cliente real, sus adaptadores REST/WSS, la compuerta de sesión/autorización, el catálogo dinámico y pruebas de integración simulada.
- Consultar en modo lectura el proyecto CONTROL y, si están disponibles, `/health`, `/health/db` y `/openapi.json`; no tratar consultas públicas como validación autenticada.
- Mantener simulación local independiente y no realizar login ni enviar comandos reales durante esta fase.
- Conservar la distribución y los umbrales del motor de gestos; corregir solo el flujo de ejecución/integración.
- Actualizar continuidad, pruebas, evidencias y PDF; crear un commit local verificado.

## CV-06.3 — límites explícitos

- El usuario realizará personalmente el login, la conexión del carrito y la primera prueba supervisada posterior.
- No enviar movimientos o DETENER a producción desde el agente, no conectar ESP8266/COM, no modificar CONTROL/FastAPI/RDS/EC2/Caddy/CORS/firmware, no escribir BD, no publicar ni hacer push.
- No almacenar ni transmitir imágenes, video, landmarks, contraseñas, JWT o `device_token` en evidencias.

## Criterio de evidencia

Las pruebas reales de cámara, manos, landmarks, lateralidad, calibración, gestos y rendimiento solo se marcarán como aprobadas con evidencia observable o confirmación explícita del usuario. Las pruebas no realizadas permanecerán como pendientes.

## Continuación autorizada CV-06.3.4

- Compactar exclusivamente la interfaz de `IoT_Vision_Lab` desde `c79ad4c`, conservando login, autorización, simulación, transporte y motor CV.
- Reubicar herramientas secundarias en diálogos/paneles accesibles, mantener DETENER visible y corregir únicamente etiquetas descriptivas de códigos 9/10.
- Añadir regresiones de interfaz/transporte, actualizar documentación, evidencias y PDF, y crear un commit local.
- No realizar login automatizado, comandos REST/WSS, conexión de hardware, cambios en CONTROL/FastAPI/RDS/EC2/CORS/firmware, publicación ni push.

## Continuación autorizada CV-06.3.2

- Rediseñar exclusivamente la interfaz y el flujo de autenticación de `IoT_Vision_Lab`, partiendo del commit `aab7dea12a019b333895fe6f1e37e9be48bf1b2b`.
- Mantener una pantalla inicial de login; tras sesión válida, consultar `GET /me/vehiculos`, mostrar solo vehículos autorizados y cargar catálogo/WSS por el vehículo seleccionado.
- Mantener la simulación local disponible tras autenticación, sin autoarmado ni apertura automática de cámara; conservar el motor CV, sus umbrales, tabla y protecciones.
- Añadir regresiones de contrato de interfaz/seguridad, actualizar continuidad, evidencias y PDF, y crear un commit local verificado.
- No hacer login, no introducir credenciales, no enviar comandos, no conectar hardware/COM, no modificar CONTROL/FastAPI/RDS/EC2/Caddy/CORS/firmware, no publicar ni hacer push.

## Continuación autorizada CV-06.3.6

- Corregir exclusivamente la regresión de inicialización DOM/autenticación dentro de `IoT_Vision_Lab`, partiendo de `2fb5b58`.
- Restaurar referencias DOM funcionales, conservar CSP `form-action 'none'`, añadir regresiones con el HTML/módulos reales y usar únicamente autenticación, REST, catálogo y WSS simulados localmente.
- Verificar en navegador la carga, login incorrecto/correcto por Enter, transición, selector, diálogos, logout, consola y CSP; actualizar continuidad, evidencias y PDF; crear commit local.
- No usar credenciales reales, no enviar comandos REST/WSS remotos, no conectar hardware/COM, no modificar CONTROL/FastAPI/RDS/EC2/Caddy/CORS/firmware, no publicar ni hacer push.

## Continuación autorizada CV-06.3.7

- Ajustar exclusivamente el panel de control de `IoT_Vision_Lab` desde `a8365c9`: eliminar overflow innecesario, separar la barra de acciones, compactar indicadores y trasladar detalles técnicos a Diagnóstico.
- Medir con Chromium local y autenticación simulada los viewports 1366×768, 1440×900, 1920×1080, 390×844 y 360×800; auditar DOM, consola y CSP; actualizar documentación/PDF y crear commit local.
- No modificar autenticación, motor CV, umbrales, pérdida de seguimiento, REST/WSS, CONTROL, backend, RDS, EC2, CORS o firmware; no usar login real, hardware, comandos remotos ni publicar.

## Continuación autorizada CV-06.3.8

- Ajustar exclusivamente la distribución visual desde `cff94ed` para maximizar la altura útil de la cámara, conservar aproximadamente 70/30 y respetar la relación de aspecto nativa.
- Medir con Chromium local y autenticación simulada los viewports 1366×768, 1440×900, 1920×1080, 390×844 y 360×800; registrar dimensiones antes/después, video/Canvas, scroll, controles, consola y CSP.
- Mantener `object-fit: contain`, alineación, espejo, captura y MediaPipe; no modificar motor CV, calibración, umbrales, autenticación, REST/WSS, pérdida de seguimiento ni controles de seguridad.
- Actualizar continuidad, pruebas, evidencias y PDF; crear un commit local verificado y detenerse al cerrar CV-06.3.8.
- La autenticación usada en el fixture es simulada y local; no usar credenciales reales, no enviar comandos, no conectar hardware/COM, no modificar CONTROL/FastAPI/RDS/EC2/Caddy/CORS/firmware, no publicar ni hacer push.

## Continuación autorizada CV-06.3.9

- Ajustar exclusivamente la proporción nativa de presentación de cámara y añadir pantalla completa segura dentro de `IoT_Vision_Lab`, partiendo de `84e50544fe4e5e21e1503b9aff0186a13d603230`.
- Usar solo video sintético local 16:9/4:3, autenticación y REST/WSS simulados en Chromium; medir los cinco viewports, redimensionado, Canvas, overflow, barra de pantalla completa, DETENER, consola y CSP.
- Mantener Fullscreen API/fallback, parada y desarmado en la transición, sesión/calibración y transporte existentes. Actualizar pruebas, documentación, evidencias y PDF; crear commit local.
- No usar login real, no enviar comandos REST/WSS, no conectar cámara/hardware/COM, no modificar CONTROL/FastAPI/RDS/EC2/CORS/firmware, no almacenar o transmitir imágenes/landmarks, no publicar ni hacer push.

## Continuación autorizada CV-06.3.10

- Simplificar exclusivamente el flujo de `IoT_Vision_Lab` para seleccionar automáticamente el transporte real autorizado después de login, vehículo, catálogo y WSS; eliminar las confirmaciones redundantes de interfaz y mantener el armado explícito.
- Mantener calibración obligatoria para armar, pero no para cargar catálogo, abrir WSS o seleccionar transporte. Mantener simulación local únicamente como elección explícita desde Ajustes.
- Usar únicamente autenticación, REST, WSS y ESP8266 simulados en pruebas Chromium; verificar mensajes específicos, STOP desarmado, ACK, reconexión segura, cambio de vehículo, consola, CSP, assets, secretos y responsividad.
- Actualizar pruebas, continuidad, documentación y PDF; crear commit local. No ejecutar comandos reales, login real, hardware/COM, cambios en CONTROL/FastAPI/RDS/EC2/CORS/firmware, publicación ni push.

## Continuación autorizada CV-06.3.11

- Separar localmente la parada segura del desarmado: conservar `ARMED` después de STOP gestual, neutral, conflicto o pérdida normal de manos; exigir armado explícito tras fallos reales de seguridad.
- Añadir regresiones del controlador y del cliente WSS para secuencias consecutivas, cancelación de renovaciones, respuestas tardías, ACK ausente, STOP duplicado y reconexión sin rearme.
- Ejecutar Chromium únicamente con HTML/módulos reales y autenticación, REST/WSS y respuestas de ACK simuladas en localhost; comprobar consola, CSP, DOM y botones.
- Actualizar continuidad, pruebas, evidencias y PDF; crear un commit local y detenerse al cerrar CV-06.3.11.
- Prohibido login real, comandos remotos, hardware/COM, cambios en CONTROL/FastAPI/RDS/EC2/Caddy/CORS/firmware, modificación de geometría/umbrales/contratos, publicación o push.

## Continuación autorizada CV-06.3.12

- Habilitar automáticamente una sola vez después de calibración válida y requisitos autorizados, exigiendo neutral/ausencia y un gesto nuevo estable de 250 ms.
- Separar STOP gestual (conserva habilitación) de DETENER manual y Deshabilitar control (detienen y deshabilitan persistentemente); permitir rehabilitación únicamente por acción explícita.
- Añadir regresiones para autoarmado, neutral posterior, ausencia de ejecución antes de calibrar, deshabilitación persistente, DETENER manual, rehabilitación, fallos críticos y reconexión sin rearme.
- Verificar Chromium con HTML/módulos reales y servicios REST/WSS simulados localmente; actualizar continuidad, pruebas, evidencias y PDF; crear commit local.
- Prohibido login real, comandos remotos, hardware/COM, cambios en CONTROL/FastAPI/RDS/EC2/Caddy/CORS/firmware, geometría, umbrales, contratos, publicación o push.

## Continuación autorizada CV-06.3.13

- Auditar y corregir exclusivamente el desarmado involuntario del cliente en cambios de gesto, puño y ausencia normal de manos; conservar el autoarmado de CV-06.3.12 y la separación STOP gestual/manual.
- Serializar localmente STOP después de renovaciones en vuelo, distinguir 409 de cancelación de renovación frente a fallo del STOP, y rechazar ACK WSS anteriores a la solicitud actual sin inventar correlación REST/WSS.
- Instrumentar transiciones sanitizadas de habilitación, último motivo/hora de desarmado, edad del fotograma e FPS; permitir copia local del diagnóstico sin credenciales, tokens, imágenes ni landmarks.
- Mantener sin cambios geometría, catálogo, umbrales, intervalos de renovación, contratos REST/WSS, diseño aprobado y protecciones críticas. Validar con 110 pruebas existentes más regresiones, HTML/módulos reales y servicios simulados locales.
- No realizar login real, comandos REST/WSS remotos, conexión de hardware/COM, cambios en CONTROL/FastAPI/RDS/EC2/Caddy/CORS/firmware, publicación ni push.

## Continuación autorizada CV-06.3.14

- Corregir exclusivamente la correlación local del ACK WSS real de DETENER y sus diagnósticos/regresiones.
- Aceptar el formato observado con `registro.sesion`, `registro.secuencia`, `registro.codigo` y `registro.estado`, normalizando cadenas sin inventar un identificador REST↔WSS.
- Mantener filtros de vehículo, código 0, validez, estado aceptado, frontera temporal, cursor, secuencia, sesión/generación y conexión; ACK ausente o incierto debe conservar el desarme seguro.
- Ejecutar solo fixtures locales, pruebas automatizadas y navegador simulado. No hacer login real, enviar REST/WSS remoto, conectar hardware/COM, publicar ni modificar CONTROL/FastAPI/RDS/EC2/Caddy/CORS/firmware.
- Actualizar continuidad, pruebas y evidencias; registrar un commit local y detenerse antes de CV-06.3.15/CV-07.1.

## Continuación autorizada CV-06.3.15-B

- Corregir exclusivamente la concurrencia del controlador, ACK temprano, reentrada inicial, contexto inmutable de vehículo/adaptador, STOP duplicado, respuestas tardías y diagnósticos operativos.
- Añadir regresiones deterministas y probar el HTML/módulos reales con autenticación, REST y WSS simulados localmente.
- Mantener gestos, geometría, calibración, umbrales, catálogo, autenticación, armado explícito, REST/WSS, CSP y límites de pérdida de seguimiento sin cambios.
- Exportar los módulos corregidos y pruebas nuevas a la carpeta externa de auditoría indicada, sin credenciales, tokens, video ni landmarks.
- Actualizar continuidad, pruebas, informe y PDF; ejecutar tests, recursos, secretos, sintaxis y diff; crear únicamente un commit local.
- Prohibido login real, comandos REST/WSS remotos, hardware/COM, cambios en CONTROL/FastAPI/RDS/EC2/Caddy/CORS/firmware, publicación o push. No marcar como aprobadas pruebas físicas ni responsividad no medida en esta fase.

## Continuación autorizada CV-06.3.15-D

- Reproducir y corregir exclusivamente D-01 a D-04: inferencia congelada con STOP pendiente, cambio de sesión física en el mismo WebSocket, medición simulada de STOP y regresiones integradas.
- Usar las implementaciones reales de `CommandController`, `RemoteCommandAdapter`, `ApiClient` y `WsClient`; simular únicamente Fetch, WebSocket y temporizadores en local.
- Mantener sin cambios CONTROL, FastAPI, firmware, RDS, EC2, Caddy, CORS, gestos, geometría, calibración, umbrales, interfaz, catálogo, contratos y timeouts de producción.
- No realizar login real, comandos remotos, conexión de hardware/COM, pruebas físicas, publicación ni push. No presentar ACK, HTTP 201 o `entregado` como movimiento físico.

## CV-07.2-B — demostración remota local autorizada

- Se autoriza editar localmente `Proyecto_carrito/python-apis` e `IoT_Vision_Lab`, ejecutar pruebas aisladas y crear commits locales separados.
- Se autoriza implementar el endpoint de demostración y la publicación WSS exclusiva para clientes autenticados mediante JWT, sin canal de hardware.
- Se prohíben push, despliegue, escrituras RDS de producción, modificaciones de hardware/firmware, login real y envío de comandos reales.
- Deben conservarse autenticación, autorización por vehículo, STOP, límites de códigos, bloqueo ante hardware, renovación y todas las protecciones del control físico.
- No se puede usar ni documentar `device_token` como credencial de observador. No almacenar ni transmitir credenciales, imágenes, vídeo o landmarks.
- La validación remota y la explicación final de un cierre WebSocket 1006 quedan pendientes de autorización y evidencia de red; la simulación local no se presenta como producción.
- Actualizar continuidad, pruebas, autorizaciones, informe y PDF; exportar a `C:\Users\agapo\Documents\Tec\Semestre 9\IoT\Proyecto_carrito_backups\auditoria_cv0615d`, verificar hashes y crear `auditoria_cv0615d.zip` únicamente tras las verificaciones finales.

## Continuación autorizada CV-06.3.15-C

- Reproducir y corregir puntualmente H-01 a H-07 sobre ACK, confirmación STOP, deshabilitación crítica, normalización, prioridad, latencia simulada y contexto inmutable.
- Integrar en pruebas los módulos reales `CommandController`, `RemoteCommandAdapter`, `ApiClient` y `WsClient`; simular únicamente Fetch, WebSocket, temporizadores y servicios locales.
- Mantener sin cambios gestos, calibración, umbrales, diseño, autenticación, contratos, CONTROL, backend, firmware, RDS, EC2 y CORS.
- No realizar login real, comandos remotos, pruebas físicas, publicación ni push. No presentar HTTP, entrega o ACK aislado como movimiento físico.
- Actualizar continuidad, pruebas, evidencias y PDF; exportar código, pruebas, dependencias locales, matriz, métricas y limitaciones a `C:\Users\agapo\Documents\Tec\Semestre 9\IoT\Proyecto_carrito_backups\auditoria_cv0615c`.
