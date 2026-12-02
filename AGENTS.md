# IoT Vision Lab — instrucciones permanentes

## Alcance

Este repositorio es un laboratorio web independiente para reconocimiento gestual de hasta dos manos y simulación local de comandos compatibles con la excavadora IoT. El modo de simulación local es el predeterminado.

## Arquitectura

- Núcleo puro: `assets/js/geometry.js`, `calibration.js`, `gesture-engine.js` y `command-controller.js`.
- Adaptadores: simulación local, REST y WSS.
- Interfaz: cámara, seguimiento MediaPipe Tasks Vision, Canvas, controles y consola.
- Assets de MediaPipe, modelo y WASM están vendorificados localmente; conservar sus hashes.
- `assets/js/authorization.js` concentra estados de autorización; el rol de `/auth/me` nunca es una concesión suficiente por sí mismo.
- La renovación JWT es automática, en memoria y serializada; cualquier pérdida de autenticación desarma y bloquea el modo remoto.
- Las rutas del modelo/WASM deben permanecer relativas y `.nojekyll` debe conservarse para compatibilidad con GitHub Pages bajo subdirectorio.
- El catálogo de comandos se resuelve dinámicamente. El código 7 está reservado/deshabilitado; el 11 solo existe en el catálogo de simulación local y nunca puede viajar por REST/WSS.

## Reglas funcionales

- Inicio desarmado y armado explícito.
- DETENER prioritario; ambos puños, conflictos, pérdida de seguimiento y pérdida de foco cancelan.
- Un solo movimiento activo, estabilidad temporal, zona muerta e histéresis.
- No emitir solicitudes por fotograma ni reproducir comandos tras reconexión.
- No almacenar ni transmitir video, imágenes ni landmarks.
- La tabla canónica de gestos es `docs/tabla-gestos.md`; la lateralidad anatómica no se invierte por el espejo.
- La normal 3D se calcula con el winding existente y se corrige solo para `LEFT` mediante `correctPalmNormal`; la referencia de calibración y la clasificación deben usar el mismo marco corregido. Nunca cambiar códigos por un intercambio global ni invertir la normal de ambas manos.
- Un puño completo exige los cinco dedos flexionados; cualquier puño, ausencia válida o conflicto debe priorizar DETENER.
- En códigos 2 y 10, la tolerancia complementaria se limita a `DORSO` + pulgar exterior: cada uno de índice/medio/anular/meñique debe aportar evidencia 2D de flexión, evidencia 3D independiente (ratio y ángulos articulares) o evidencia 2D combinada acotada (`ratio ≤ 0.90` y ángulo proximal `≤ 110°`). La separación dorsal localizada usa `dorsumExteriorMinClusterRatio=0.55` y puede apoyarse en la distancia normalizada al índice; nunca baja el umbral global `fistThumbMaxClusterRatio=0.72`, flexiona automáticamente los cuatro dedos ni cambia la distribución. La dirección exterior se evalúa en coordenadas locales de la mano; si la evidencia es ambigua, el resultado es DETENER.
- Los códigos 12 y 13 usan exclusivamente pulgar derecho arriba/abajo con cuatro dedos flexionados. La zona vertical debe quedar separada de la zona lateral de 9/10; la palma derecha abierta hacia techo/suelo es obsoleta y no debe activar ningún código. Las direcciones en la franja ambigua producen DETENER.
- DETENER tiene prioridad de seguridad: cuatro dedos flexionados junto con un pulgar no claramente separado/extendido se clasifica como puño ambiguo y detiene. La evidencia de apoyo del pulgar debe usar distancias normalizadas al grupo de dedos, no píxeles absolutos. Un puño reconocido cancela candidatos sin esperar 250 ms; los comandos no STOP conservan 250 ms.
- El diagnóstico CV es opcional y está desactivado por defecto; solo puede exponer métricas derivadas efímeras, nunca imágenes, video o landmarks.
- La tolerancia natural de palma abierta debe permanecer acotada por ratio y ángulos articulares; no bajar globalmente los umbrales para resolver un caso aislado.
- El diagnóstico CV debe distinguir normal cruda/corregida, orientación, dirección del pulgar y estado temporal. La ausencia de la mano opuesta es opcional para comandos individuales y no debe reiniciar sus 250 ms; las pérdidas requeridas, neutralizaciones y ambigüedades sí deben quedar diferenciadas.
- Para los códigos 2, 4, 9 y 10, `CAMARA` se determina con similitud positiva y `DORSO` con similitud negativa respecto de la referencia frontal calibrada; nunca usar `Math.abs(dot)` ni re-invertir LEFT. Las posturas laterales con palma arriba/abajo son obsoletas y deben rechazarse.
- CV-06.2.9 es exclusivo de RIGHT/código 10: una banda continua `DORSO_OBLICUO` puede complementar `ABAJO` solo con similitud negativa suficiente, componente vertical, pulgar exterior y flexión verificable de los cuatro dedos. `LOCAL_DERECHA` por sí sola nunca autoriza 10; si falta evidencia, conservar DETENER. 12/13 y los códigos LEFT no usan esta excepción.

## Restricciones operativas

- Modificar únicamente este repositorio.
- No modificar CONTROL, FastAPI, RDS, firmware, EC2, Caddy ni CORS.
- No usar COM, hardware, credenciales reales, sesiones autenticadas de producción ni comandos REST/WSS remotos.
- No publicar en GitHub/Vercel sin autorización posterior.
- No ejecutar `git reset`, `git clean`, `git restore` ni descartar cambios existentes.

## Verificación y continuidad

- Inspeccionar scripts antes de ejecutar tareas.
- Preferir `npm ci` solo si las dependencias son necesarias y respetar `package-lock.json`.
- Mantener las pruebas físicas separadas de las pruebas sintéticas y no marcarlas aprobadas sin evidencia o confirmación del usuario.
- Actualizar `docs/ESTADO_ACTUAL.md` después de cada bloque significativo y antes de esperar intervención.
- Conservar la evidencia histórica y registrar resultados nuevos cronológicamente.
- Las pruebas sintéticas no sustituyen las pruebas físicas guiadas; cada gesto físico requiere confirmación explícita del usuario.
## CV-06.3 — integración real preparada

- El modo local A permanece sin red; el modo B es diagnóstico remoto de solo lectura; el modo C es control real supervisado.
- No modificar CONTROL, FastAPI, RDS, EC2, Caddy, CORS ni firmware. No usar COM, `device_token`, credenciales en archivos, login del agente, comandos remotos, escrituras de BD, publicación o push.
- El control real solo puede habilitarse por acción explícita después de sesión JWT válida en memoria, autorización efectiva del backend, catálogo real del vehículo, API/RDS disponibles, WSS autorizado, ESP8266 conectado y vigente, calibración válida y confirmaciones de aislamiento/efectos.
- El ESP8266 conectado es esperado en modo C; una pérdida de dispositivo o WSS cancela renovaciones, desarma y solicita DETENER cuando el canal esté disponible. Reconectar nunca rearma ni reproduce movimientos.
- Mantener la distribución y umbrales de gestos congelados en CV-06.3. HTTP 201, `entregado=true`, WSS o ACK no prueban movimiento físico.
- Las pruebas autenticadas y físicas requieren intervención expresa del usuario; registrar pendientes como pendientes.

## CV-06.3.2 — interfaz y sesión

- La pantalla inicial es exclusivamente el formulario de sesión; `#app-shell` debe permanecer oculto hasta que `AuthSession.login()` obtenga JWT y `/auth/me` confirme el perfil.
- Después de autenticar, consultar `GET /me/vehiculos`; nunca usar un listado global como fuente de autorización. El selector solo puede mostrar vehículos devueltos por el backend.
- La cámara, el catálogo real y WSS no se inician antes de una sesión válida. La cámara requiere acción explícita; el control nunca se arma automáticamente.
- Un cambio de vehículo invalida respuestas pendientes, desarma, cierra el WSS anterior cuando sea posible, limpia ACK/estado, reinicia calibración y carga un catálogo nuevo antes de permitir control remoto.
- El modo A conserva simulación local; no depende de API, RDS, WSS ni hardware, pero queda accesible desde la vista autenticada. Los modos B/C mantienen sus compuertas existentes.
- Los tokens solo viven en memoria. 401, 403, expiración, cierre WSS no autorizado y errores de carga deben devolver la interfaz a un estado seguro y no revelar credenciales.
- Los cambios de UX no autorizan login del agente, comandos remotos, hardware, COM, cambios de umbrales, alteraciones de CONTROL/FastAPI ni publicación.

## CV-06.3.4 — compactación definitiva

- El flujo principal debe mantener solo encabezado compacto, cámara, panel de control y barra de herramientas. Gestos, historial, ajustes y diagnóstico viven en diálogos/paneles secundarios, no debajo de la cámara.
- DETENER debe permanecer visible en el panel principal; en móvil la barra de acciones usa posición sticky. Abrir una herramienta secundaria debe desarmar y detener una ejecución activa antes de bloquear el acceso a DETENER.
- El escritorio usa una composición 70/30 dentro del viewport sin ocultar contenido con `overflow:hidden`; el overflow interno solo se permite en paneles/dialogos con contenido propio. En móvil se permite desplazamiento y se conserva la parada accesible.
- `entregado`, HTTP 201, eventos WSS y ACK no equivalen a movimiento físico. La simulación debe mostrar explícitamente `SIMULADO` y nunca presentarse como REST/WSS o entrega real.
- Las etiquetas descriptivas de códigos 9/10 deben decir respectivamente pulgar derecho interior hacia la izquierda y exterior hacia la derecha; no cambiar la geometría ni los umbrales.

## CV-06.3.6 — regresión DOM y autenticación

- `LabUI` se construye antes de registrar eventos; toda referencia estática `el()`/`getElementById()` debe existir exactamente una vez en el HTML real. Los indicadores deben permanecer visibles o formar parte de una estructura funcional, no ocultarse para silenciar excepciones.
- El formulario de login conserva `form-action 'none'`, `preventDefault()`, Enter, prevención de doble envío, errores visibles y cliente REST existente. No introducir credenciales reales en fixtures ni persistir tokens.
- Las regresiones de navegador deben cargar `index.html` y los módulos reales; los endpoints REST/WSS pueden sustituirse solo por respuestas simuladas locales, sin alterar contratos ni permitir comandos físicos.
- Los errores de consola, rechazos no controlados y `securitypolicyviolation` deben quedar registrados y sin ocurrencias en la validación simulada. La vista autenticada debe conservar selector de vehículos, diálogos, logout, armado explícito y DETENER.

## CV-06.3.7 — panel de control

- El panel derecho no debe ser un contenedor desplazable para el flujo principal. La barra de acciones debe estar fuera de cualquier contenedor scrollable y mantener Armar, Desarmar y DETENER accesibles.
- La vista principal conserva solo calibración, gesto, código, entrega resumida, modo y estado de armado. Candidato, comando solicitado, REST, WSS, entrega detallada y ACK viven en Diagnóstico.
- Verificar cada viewport solicitado con `getBoundingClientRect()`, `scrollWidth/clientWidth` y `scrollHeight/clientHeight`; no marcar una resolución como aprobada sin medición.

## CV-06.3.8 — área de cámara

- Mantener la cámara como elemento protagonista sin deformarla: el escenario debe conservar la relación de aspecto de la fuente, `video` y `canvas` deben compartir el mismo rectángulo interno y el redimensionamiento solo puede afectar la presentación.
- En escritorio conservar la composición aproximada 70/30, eliminar el límite de altura heredado que aplasta la cámara y no reintroducir scroll principal innecesario. En móvil se permite scroll cuando el contenido lo requiere.
- No cambiar resolución de captura, MediaPipe, geometría, calibración, umbrales, autenticación, REST/WSS ni pérdidas de seguimiento para resolver un problema visual.
- Mantener `object-fit: contain`, el efecto espejo y el aviso breve de privacidad. Los textos técnicos permanecen en Diagnóstico; DETENER, Armar y Desarmar siguen accesibles.
- La relación nativa se actualiza en `loadedmetadata`; no usar imágenes, video o landmarks reales en fixtures. Las mediciones deben registrar antes/después, cinco viewports, overflow y errores de consola/CSP.

## CV-06.3.9 — proporción nativa y pantalla completa

- El escenario de cámara debe dimensionarse con la relación `videoWidth/videoHeight` cuando existe metadata y usar una relación provisional solo antes de ella; nunca estirar, recortar ni cambiar la resolución de captura.
- `video` y `canvas` deben compartir el rectángulo visible del contenido, incluidos los offsets de letterbox de `object-fit: contain`, el espejo y el redimensionado.
- La pantalla completa debe reutilizar sesión, cámara, Canvas y calibración, pero entrar en estado seguro: detener explícitamente, desarmar y no reanudar ni rearmar automáticamente.
- Debe existir un único `btn-stop`; en pantalla completa se reubica temporalmente en la barra inferior y vuelve a la barra normal al salir. Preferir Fullscreen API con `fullscreenchange`, `resize` y Escape; conservar fallback expandido.
- Los fixtures usan únicamente video sintético local 16:9/4:3 y no almacenan imágenes, video ni landmarks reales. La emulación responsive no equivale a prueba física.

## CV-06.3.10 — conexión automática y control real simplificado

- Después de login y selección de un vehículo devuelto por `GET /me/vehiculos`, cargar el catálogo de ese vehículo y abrir automáticamente el WSS autenticado. El modo real queda seleccionado por defecto; si falla la comunicación no se cambia silenciosamente a simulación.
- La simulación local permanece disponible solo mediante selección explícita desde Ajustes. Borrar únicamente confirmaciones redundantes de UI; el backend conserva autoridad sobre permisos, catálogo, comandos, ejecuciones y dispositivo.
- La conexión/transporte real no requiere calibración; el armado gestual explícito sí requiere catálogo real, autorización efectiva, API/RDS, WSS, ESP8266 conectado y calibración válida. No se arma automáticamente.
- DETENER puede enviarse por transporte real estando desarmado cuando exista sesión, vehículo autorizado y catálogo; no depende de cámara o calibración. HTTP 2xx, `entregado` y ACK solo son evidencias de transporte, nunca movimiento físico.
- Conservar cancelación por pérdida de seguimiento, conflictos, visibilidad, cámara, WSS, sesión, vehículo o dispositivo; detener renovaciones, descartar respuestas obsoletas y nunca rearmar/reproducir tras reconectar.
- No usar `device_token`, IDs hardcodeados ni comandos remotos en pruebas. Los fixtures solo simulan REST/WSS localmente y no representan autenticación real ni hardware físico.

## CV-06.3.11 — control gestual continuo y separación STOP/DESARMAR

- Distinguir `DESARMED`, `ARMED` sin movimiento, `CONFIRMING`, `EXECUTING` y `STOPPING`; un STOP por transición gestual, puño, neutral o pérdida normal de manos detiene el movimiento y conserva el armado.
- Un cambio de gesto invalida la ejecución anterior, cancela su renovación, envía un único código 0 cuando corresponde y exige que el nuevo gesto vuelva a estabilizarse 250 ms; nunca reutilizar tokens ni respuestas tardías.
- En control real, no iniciar el siguiente movimiento hasta confirmar respuesta aceptada y ACK WSS de DETENER dentro del timeout existente. Si falla transporte, entrega o ACK, desarmar y mostrar el motivo.
- Interrupciones reales — cámara, inferencia, visibilidad, sesión, WSS, ESP8266, vehículo, catálogo o parámetros — deben detener y desarmar. Reconectar nunca rearma ni reproduce comandos.
- El botón rojo DETENER permanece visible incluso desarmado. El botón Desarmar ejecuta la ruta de aborto seguro y bloquea nuevos movimientos hasta un armado explícito.
- Mantener catálogo, geometría, calibración, 250 ms de estabilidad, 200 ms de pérdida, renovación, REST/WSS, CSP y simulación local sin cambios de contrato. Las pruebas Chromium usan solo respuestas locales simuladas; las pruebas físicas históricas se registran aparte y no se revalidan automáticamente.

## CV-06.3.12 — autoarmado posterior a calibración

- Tras una calibración válida y todos los requisitos existentes, habilitar automáticamente una sola vez el control. Exigir una observación neutral o ausencia de manos y después un gesto nuevo estable durante 250 ms; nunca ejecutar la postura usada para calibrar.
- Mantener habilitado el control durante STOP gestual, cambios de gesto, puño, ausencia normal, conflictos e inactividad saludable. Estos eventos detienen movimiento cuando corresponde, pero no deshabilitan.
- Diferenciar `STOP` gestual (conserva habilitación), `DETENER` manual (detiene y deshabilita) y `Deshabilitar control` (detiene y deshabilita). La deshabilitación voluntaria persiste hasta `Habilitar control` explícito.
- No autoarmar después de una parada manual, deshabilitación voluntaria, fallo crítico, pérdida de calibración, reconexión o cambio de vehículo. El cierre de sesión descarta calibración para evitar referencias stale.
- Mantener botón DETENER visible, indicadores API/RDS/WSS/ESP8266, contratos REST/WSS, ACK, renovación, cámara, pantalla completa, geometría, catálogo, umbrales y CSP. Fixtures y pruebas Chromium son locales y simulados; no equivalen a hardware real.

## CV-06.3.13 — desarmado involuntario y diagnóstico

- Las paradas normales por cambio de gesto, puño, ausencia observada, gesto inválido o conflicto deben conservar `armed=true` después de un STOP seguro; DETENER manual, Deshabilitar control y fallos críticos deben permanecer desarmados.
- `RemoteCommandAdapter` debe serializar una renovación en vuelo antes de enviar STOP; un 409 de la renovación cancelada no sustituye ni omite el STOP. Un fallo del STOP o ACK incierto mantiene el desarme seguro.
- `WsClient.waitForAck()` debe ignorar ACK anteriores a la solicitud actual. No inventar correlación REST↔WSS cuando el contrato no comparte un identificador inequívoco; usar únicamente una frontera temporal sanitizada.
- Diferenciar inferencia lenta funcional de ausencia explícita y congelación. Mantener sin cambios la estabilidad de 250 ms y pérdida de 200 ms: el umbral de 200 ms se aplica a ausencia reportada; una congelación sin resultados conserva el watchdog crítico.
- Mantener un historial efímero y sanitizado de transiciones de habilitación con hora, motivo, origen, código, tipo de STOP, transporte, ACK/entrega, correlación opaca, edad de fotograma e FPS. No registrar JWT, contraseñas, `device_token`, `id_ejecucion` ni URLs autenticadas.
- Diagnóstico debe conservar el último motivo/hora de desarmado aunque cambie la conectividad y ofrecer copia explícita del texto sanitizado. Las pruebas Chromium solo usan servicios locales simulados; la continuidad física real queda pendiente de confirmación manual.

## CV-06.3.14 — correlación del ACK real de DETENER

- Normalizar `estado_ack` sin asumir tipos: el formato observado puede usar `id_vehiculo`, `valido` y `registro.{sesion,secuencia,codigo,estado}` como cadenas.
- Para una parada real aceptar únicamente ACK válido, estado `ACEPTADO`, código 0, vehículo esperado, sesión/generación WSS vigente cuando esté disponible, secuencia nueva y cursor posterior a la solicitud.
- Mantener compatibilidad con eventos simulados históricos que traen `id_comando` en el nivel superior; no aceptar un `codigo` distinto de 0 como confirmación de DETENER.
- Rechazar ACK anterior, duplicado, de otra sesión, vehículo, código, generación o conexión; un ACK no correlacionado no conserva `ARMED` ni permite reanudar.
- El diagnóstico puede mostrar solo campos normalizados, razón de rechazo, cursor, secuencia, sesión y latencia local; nunca tokens, credenciales, `id_ejecucion`, imágenes o landmarks.
- El backend/firmware no está en este workspace. Los contratos históricos y la evidencia física se distinguen de los fixtures; no modificar CONTROL/FastAPI/RDS/EC2/Caddy/CORS/firmware ni enviar comandos remotos.

## CV-06.3.15-B — invariantes de concurrencia

- Cada operación de control debe capturar de forma inmutable su vehículo, modo, adaptador, generación y correlación local antes de cualquier `await`; una respuesta tardía no puede limpiar, rearmar ni sobrescribir otra operación.
- Una solicitud inicial pendiente bloquea reentrada del mismo gesto; un gesto distinto cancela la intención sin encolarla. `DETENER` se deduplica por vehículo y conserva el contexto del envío aunque cambie la selección durante una espera.
- La frontera de ACK WSS se captura justo antes del envío efectivo y debe filtrar generación, sesión, cursor, secuencia, vehículo, código y estado; no se inventa una correlación REST/WSS.
- Los diagnósticos son efímeros y sanitizados: no registrar credenciales, JWT, URLs autenticadas, `id_ejecucion`, imágenes, video ni landmarks.

## CV-06.3.15-C — reglas de confirmación STOP y ACK

- Un `estado_ack` solo es válido cuando conserva vehículo, validez verdadera, estado aceptado, código entero en rango, sesión y secuencia enteras positivas; no aceptar eventos incompletos, arrays, objetos, booleanos, espacios o fracciones.
- La validez general de un ACK de movimiento no equivale a elegibilidad para confirmar DETENER. La espera de STOP exige además código 0 y correlación compatible con la frontera de operación.
- HTTP 201, `entregado`, `ACK_RECIBIDO` y un ACK observado se mantienen como estados separados. `acknowledged=true` solo se establece ante ACK correlacionado; la simulación usa una confirmación explícitamente no física.
- Una deshabilitación crítica invalida la operación anterior incluso si llega un ACK tardío; una operación obsoleta nunca puede completar, rearmar ni liberar el bloqueo vigente.

## CV-06.3.15-D — condiciones de carrera residuales

- `onSupervisionTick()` debe tratar `pendingStop` como trabajo crítico: una inferencia congelada invalida la generación, deshabilita y no permite que el ACK posterior rearme.
- Una nueva sesión física se establece únicamente por `device_ready` o `handshake_ack` válido. La repetición de la misma sesión es idempotente; un cambio incrementa una generación de sesión independiente de la generación del socket.
- Al cambiar la sesión, `WsClient` resuelve las esperas anteriores como no confirmadas, conserva el historial solo para diagnóstico sanitizado y excluye esos ACK de toda correlación posterior. No se reproducen comandos.
- El controlador recibe el cambio de sesión, cancela renovaciones y operaciones del contexto anterior, deshabilita y solo permite una operación nueva después de una habilitación explícita y los requisitos vigentes.
- Las métricas de STOP separan intención, cancelación de renovaciones, envío, respuesta REST, recepción/correlación ACK y deshabilitación. Los valores simulados no son latencia física ni de producción; se conservan `requestTimeoutMs=8000` y `deviceAuthorizationWindowMs=1500`.
- Las regresiones D usan `CommandController`, `RemoteCommandAdapter`, `ApiClient` y `WsClient` reales; solo Fetch, WebSocket y temporizadores son simulados. No modificar gestos, geometría, calibración, umbrales, contratos ni infraestructura.

## CV-07.2-B — demostración remota

- `DEMO_REMOTA` es un modo explícito y separado del control físico. Requiere JWT, autorización por vehículo, catálogo real, API/RDS/WSS, calibración válida y ausencia de hardware.
- El endpoint backend publica únicamente a clientes WSS JWT autorizados; no escribe RDS, no crea ACK, no transmite al ESP8266 y no debe fabricar ejecución física. Los códigos 7 y 11 siguen fuera del canal remoto.
- Nunca usar `device_token` como credencial de observador ni registrar JWT, URLs autenticadas, imágenes, video o landmarks. No enviar comandos remotos, hacer login real, conectar hardware, desplegar o hacer push sin autorización explícita.
- El cierre WebSocket 1006 es sintético del cliente: revisar ruta, HTTP 101, TLS, `Upgrade`, proxy, JWT, `Origin`, red y logs correlacionados antes de atribuir la causa.
- Conservar la simulación local, el STOP y las protecciones del control físico; distinguir siempre evento publicado, entrega al dispositivo, ACK y ejecución física.
