# Informe consolidado — IoT Vision Lab

Fecha de actualización: 2026-12-01.

## CV-06.3 — integración real preparada

La causa por la que se reconocían manos sin ejecutar comandos era de flujo, no geométrica: la aplicación iniciaba siempre con `SimulationAdapter` y el modo remoto heredado exigía que el ESP8266 estuviera desconectado. Además, la pérdida del WSS no cancelaba explícitamente una ejecución activa desde el callback de estado. Se corrigió solo esa integración: el control real selecciona `RemoteCommandAdapter` después de una precondición completa, acepta el ESP8266 como requisito esperado, cancela ante su pérdida o la del WSS y nunca rearma o reproduce movimientos al reconectar.

Contratos usados por el cliente: `POST /auth/login`, `/auth/refresh`, `/auth/logout`, `GET /auth/me`; catálogo `GET /comandos/vehiculo/{id}`; comando `POST /vehiculos/{id}/comando`; WSS `/ws/vehiculo/{id}?token=<JWT>`. El JWT permanece en memoria, el `id_comando` se obtiene del catálogo y `id_ejecucion` solo se reenvía cuando el servidor lo emitió. No se usa `device_token`, no se envían comandos directamente por WSS y no se modifica el backend.

La autorización sigue siendo del backend: el rol mostrado por `/auth/me` no concede acceso por sí mismo. ADMIN/USUARIO quedan sujetos a `require_vehicle_access`, inventario/soporte o asignación vigente; 401/403/409/422 y cierres WSS 4401/4403/4409 mantienen su tratamiento de bloqueo. HTTP 201, `entregado=true` o un evento WSS no se presentan como ejecución física.

La preparación se verificó con 93/93 pruebas automatizadas. No se realizó login, WSS autenticado, comando remoto, conexión de hardware ni prueba física. `/health`, `/health/db` y `/openapi.json` se intentaron consultar públicamente, pero el DNS remoto no resolvió desde este entorno; no se contabiliza como validación autenticada.

## Alcance y estado

IoT Vision Lab es un laboratorio web independiente para visión por computadora, simulación local y control real supervisado. CV-06.3 conserva CV-06.2.9 y corrige exclusivamente el flujo de integración, sin modificar CONTROL, FastAPI, RDS, EC2, Caddy, CORS, firmware ni hardware. El modo local permanece predeterminado y ningún comando físico fue enviado.

El commit histórico de referencia de CV-06.1 es `088939f14ad687cd7aed07b52d8ee127f671df69`. Las modificaciones CV-06.2 existentes se conservaron antes de implementar el nuevo motor.

## Implementación CV-06.2.1

- Tabla canónica 0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 12 y 13 en `docs/tabla-gestos.md`.
- Código 7 reservado y deshabilitado.
- Código 11 (`APAGAR`) solo con Spider-Man en ambas manos y únicamente en el catálogo/simulador local; el catálogo remoto lo excluye y el controlador remoto no lo acepta.
- Lateralidad anatómica de MediaPipe separada del dibujo espejo.
- Orientación de palma mediante normal 3D y referencia neutral calibrada.
- Puño completo exige cinco dedos flexionados; puños, ausencia, ambigüedad y conflictos priorizan DETENER.
- Una mano válida basta para un comando individual; un puño junto a otra mano detiene.
- Estabilidad y supervisión conservan 250 ms y 200 ms de CV-06.1; no se emiten ráfagas ni se reanudan comandos después de interrupciones.
- Calibración automática con ambas manos y calibración manual individual sin almacenar imágenes, video ni landmarks.
- La palma abierta admite curvatura natural limitada: ratio 0.80, ángulos mínimos 120° para dedos y 108° para pulgar. La extensión estricta 0.88 y el umbral de curl 0.72 permanecen sin cambios.
- La orientación calibrada compara la normal con la referencia de la misma lateralidad; se eliminó la condición global que rechazaba `normal.z` negativo después de una similitud válida.
- Se añadió diagnóstico opcional, desactivado por defecto, con métricas efímeras y sin datos biométricos persistidos.
- Para `LEFT`, `correctPalmNormal` invierte el vector completo de la normal cruda; `RIGHT` permanece sin inversión. La calibración captura la referencia corregida y la clasificación la compara en el mismo marco. La tabla de códigos no cambia.
- El diagnóstico opcional añade normal cruda/corregida, vector y dirección del pulgar, ángulo, candidato, acumulación temporal y motivo de reinicio. Una mano opuesta ausente es opcional para comandos individuales y no reinicia los 250 ms.
- CV-06.2.4 asigna 2 y 10 a pulgar exterior/interior con dorso hacia la cámara, y 4 y 9 a pulgar interior/exterior con palma hacia la cámara. Se aceptan diagonales moderadas con componente lateral dominante; las antiguas posturas laterales con palma arriba/abajo se rechazan.
- CV-06.2.5 conserva esa tabla. La causa del fallo observado en 2/10 era la combinación de proyección 2D dorsal ocluida y una comprobación global demasiado estricta para diagonales exteriores. La corrección añade, solo en `DORSO` + pulgar exterior, evidencia 3D independiente por cada uno de los cuatro dedos (ratio `≤ 0.78`, ángulos `≤ 150°`) y dirección local (magnitud lateral `≥ 0.08`, tolerancia longitudinal `0.45`). No reduce umbrales globales, no auto-flexiona dedos, no cambia 4/9/8 y conserva DETENER ante ambigüedad.
- CV-06.2.6 sustituye 12/13: la palma derecha abierta hacia techo/suelo queda obsoleta y se rechaza; ahora se exige pulgar derecho arriba/abajo con los otros cuatro dedos flexionados. No se exige orientación de palma. La zona vertical usa razón lateral/vertical máxima `0.65`, mientras 9/10 conserva `0.8`; la franja intermedia queda ambigua y produce DETENER. Se admite inclinación moderada y se conserva 8 para pulgar izquierdo arriba.
- CV-06.2.7 corrige el falso positivo de puño: `isFist` dependía del ratio 2D del pulgar y una proyección aparentemente vertical podía continuar hacia 8/12. Ahora cuatro dedos flexionados + pulgar no claramente separado activan `fistLike` y DETENER. La evidencia usa distancia THUMB_TIP–grupo de puntas normalizada, ángulos y dirección coherente; el umbral localizado es `fistThumbMaxClusterRatio=0.72`. No se modifican la distribución, 8/9/10/12/13 ni los umbrales globales de extensión.
- CV-06.2.8 corrige la causa observada en 2/10: separación exterior real alrededor de `0.69–0.70` por debajo del umbral global de puño y evidencia 3D dorsal insuficiente para dedos con proyección 2D intermedia. Se conserva `fistThumbMaxClusterRatio=0.72`; solo la rama `DORSO` + exterior usa separación localizada `0.55`, distancia normalizada al índice y evidencia 2D/3D combinada por dedo (`ratio ≤ 0.90`, ángulo proximal `≤ 110°`). Un puño completo, pulgar plegado, mano dorsal abierta o ambigüedad siguen produciendo DETENER. El diagnóstico muestra la razón exacta.
- CV-06.2.9 corrige únicamente RIGHT/10: la normal oblicua real tenía similitud `-0.48` y componente vertical `0.64`, por lo que la clasificación discreta era `ABAJO` y nunca entraba a la rama dorsal. La nueva banda `DORSO_OBLICUO` exige similitud `≤ -0.40`, componente vertical `≥ 0.45`, pulgar exterior local acotado, separación localizada `0.55` y flexión verificable de los cuatro dedos. La dirección local no se usa sola; 12/13, 2/4/8/9 y la protección de puño no cambian.
- La orientación frontal/opuesta usa similitud direccional con la referencia calibrada: positiva para `CAMARA` y negativa para `DORSO`. No se usa valor absoluto y no se vuelve a invertir la normal corregida de `LEFT`.

## Evidencia automatizada

La regresión cubre geometría, calibración, los 12 gestos habilitados, tres intentos sintéticos por gesto, pulgares laterales ergonómicos, diagonales, borde de separación cercana a 0.58/0.72, banda `DORSO_OBLICUO` RIGHT/10, dirección global vertical frente a local exterior, evidencia 2D/3D combinada por dedo, puños apoyados/dorsales, oclusión dorsal 3D, pulgar vertical 12/13, métricas de pulgar recogido, prioridad DETENER, inclinación, zonas no solapadas, rechazo de mano dorsal abierta y palmas techo/suelo obsoletas, espejo de presentación, palma natural, rotación/escalado, normal lateral cruda/corregida, códigos 2/4/9/10, diferenciación 1/8/12/13, código 7, Spider-Man aislado/dual, ausencia, puños, conflictos, lateralidad, catálogo local/remoto, controlador, autenticación simulada, autorización simulada, REST/WSS y respuestas tardías. CV-06.2.9 obtuvo 90/90; CV-06.3 añade tres regresiones de integración y alcanza 93/93. Los resultados se registran en `docs/evidencias/resultados-pruebas.md`.

Las pruebas sintéticas no demuestran precisión física de cámara, iluminación, distancia, lateralidad humana ni FPS sostenido.

## Evidencia de navegador local

El usuario confirmó video, una y dos manos, 42 landmarks, lateralidad anatómica, vista espejo, alineación Canvas/video, calibración automática, neutral sin manos/palma izquierda, DETENER con ambos puños y los códigos 2, 4, 8, 9, 12 y 13 con cámara real. El código 10 continúa pendiente de confirmación después de CV-06.2.9.

Responsividad en 360, 390, 768, 1024 px y escritorio, accesibilidad de teclado, cierre de cámara, cambio de pestaña, pérdida de foco, pérdida de seguimiento, cambios rápidos y medición de 60 s permanecen pendientes. La emulación del navegador no equivale a una prueba en dispositivo físico.

## REST, WSS y autorización

Los contratos se revisaron por código fuente y pruebas simuladas. Las consultas públicas de documentación/OpenAPI, si se realizan, no constituyen validación autenticada de REST/WSS. No hubo login real, JWT real, sesión WSS autenticada, comando remoto ni conexión de producción. La autorización efectiva de ADMIN/USUARIO y la integridad actual de CONTROL/FastAPI permanecen desconocidas; se conserva la evidencia histórica disponible.

## Limitaciones y pendientes

| Ítem | Estado |
|---|---|
| Validación física CV-06.2.9/código 10 | Pendiente de confirmación del usuario |
| REST/WSS autenticados y producción | Bloqueado por restricciones de fase |
| Hardware, COM y ejecución física | No realizado; fuera de alcance |
| Responsividad y accesibilidad en dispositivo real | Pendiente; solo emulación cuando se ejecute |
| GitHub Pages/Vercel | No publicado; requiere CV-07.1 |
| Integridad actual de CONTROL/backend | Desconocida; no se accedió directamente |

## Conclusión

El laboratorio queda preparado para una primera prueba real supervisada en `http://localhost:5500/`. No se presenta como validada ninguna integración autenticada remota ni la resolución física del código 10. El usuario debe realizar personalmente el login y la conexión del carrito; el agente debe detenerse antes del primer comando real.

## CV-06.3.2 — rediseño de interfaz y autenticación obligatoria

La interfaz inicia exclusivamente en login. El formulario solicita correo y contraseña, permite mostrar u ocultar la contraseña, evita doble envío y comunica carga, 401, 403, red y expiración. Los tokens continúan solo en memoria.

Después de una sesión válida, el cliente consulta `GET /me/vehiculos` y muestra únicamente vehículos autorizados por CONTROL. El vehículo seleccionado determina el catálogo real y la ruta WSS; al cambiarlo se cancelan operaciones, se cierra el canal anterior cuando es posible, se invalidan respuestas tardías, se limpia estado/ACK y se exige un nuevo armado explícito. No se usa un listado global como autorización.

La cámara, MediaPipe y WSS no se abren antes de autenticarse; la cámara requiere el botón explícito y la simulación local permanece separada de API/RDS/WSS/hardware. Las herramientas REST/WSS quedaron en un panel avanzado y el control real tiene confirmación modal compacta. La tabla de gestos y los umbrales CV no fueron modificados.

La verificación local mostró la pantalla de login en `http://127.0.0.1:4173/` y probó mostrar/ocultar contraseña sin introducir credenciales. La regresión final alcanzó **96/96 pruebas**, los 5 assets conservaron sus hashes y el detector de secretos no encontró patrones. No se realizó login, no se enviaron comandos, no se conectó hardware y no se validó REST/WSS autenticado en producción.

Responsividad completa en 360, 390, 768, 1024 px, escritorio y dispositivos físicos, además de las pruebas de cámara/gestos previamente pendientes, permanecen pendientes hasta validación guiada del usuario. Las consultas públicas de API no se presentan como autenticación REST/WSS.

## CV-06.3.4 — compactación definitiva de interfaz

Se sustituyó el flujo vertical anterior por una composición compacta: encabezado con logotipo, vehículo, dispositivo, usuario y cierre; área principal de cámara/panel de control 70/30; y barra inferior de herramientas. Gestos, historial, ajustes, diagnóstico remoto, parámetros, métricas y consola están fuera del flujo principal en diálogos accesibles. DETENER permanece visible y la barra de acciones es sticky en móvil.

La interfaz distingue simulación (`SIMULADO · sin REST`), REST (`HTTP 201`), entrega, eventos WSS y ACK. El caso `entregado:true` con `renovable:false` se identifica como simulación local cuando proviene de `SimulationAdapter`; no se presenta como entrega física. El adaptador remoto conserva la renovación mediante el identificador opaco emitido por el servidor.

Solo se corrigieron las etiquetas descriptivas de códigos 9 y 10: pulgar derecho interior hacia la izquierda y exterior hacia la derecha. No se modificaron geometría, umbrales, calibración ni distribución de gestos.

La regresión alcanzó **97/97 pruebas**; assets **5/5** y secretos **OK**. El login se verificó en navegador local a 1366×768 y 390×844 sin credenciales. La vista autenticada, las mediciones reales de `scrollHeight/clientHeight` y las capturas completas en 1440×900, 1920×1080 y 360×800 quedan pendientes de sesión manual del usuario; por ello el rediseño visual no se declara cerrado todavía.

## CV-06.3.6 — corrección de regresión de inicialización y autenticación

La causa raíz fue la eliminación accidental de `valor-calibracion` del HTML compacto mientras `LabUI` todavía lo exigía en su constructor. Esa excepción impedía que `app.js` registrara el `submit` del formulario; el navegador aplicaba entonces correctamente `form-action 'none'` al intento convencional. La corrección restauró el indicador como contenido visible del panel de Control y conservó el login, la CSP y los contratos existentes.

La auditoría encontró 104 IDs HTML, todos únicos, y ninguna otra referencia estática ausente en `ui.js`/`app.js`. Se añadieron fixtures que cargan el `index.html` y `app.js` reales, con respuestas REST/WSS simuladas solo en navegador. En Chromium se observaron login inválido con error visible, login válido por Enter, perfil USUARIO simulado, vehículo autorizado, WSS simulado, apertura/cierre de Gestos y Ajustes, y logout. No hubo errores de consola ni violaciones CSP.

La regresión quedó en **99/99 pruebas**; assets **5/5**, secretos **OK** y sintaxis correcta. La vista autenticada se observó en 1280×720. Los tamaños 1366×768, 1440×900, 1920×1080, 390×844 y 360×800 requieren una emulación dimensional controlable adicional y permanecen pendientes; no se declara cerrada esa parte visual.

## CV-06.3.7 — ajuste final del panel de control

La barra de acciones se separó del panel derecho y quedó fuera de cualquier contenedor desplazable. Armar, Desarmar y DETENER permanecen visibles; en móvil la barra es sticky. Se compactaron los cuatro indicadores de conectividad y se trasladaron a Diagnóstico los datos de candidato, comando solicitado, REST/WSS, entrega ampliada y ACK. La vista principal conserva únicamente calibración, gesto, código, entrega resumida, modo y estado de armado, junto con el motivo visible de bloqueo o disponibilidad del armado.

La validación Chromium con autenticación simulada midió `getBoundingClientRect()` en 1366×768, 1440×900, 1920×1080, 390×844 y 360×800. En todos los casos los tres botones quedaron dentro del viewport, no hubo overflow horizontal y el panel derecho no tuvo scroll interno. La auditoría registró cero errores de consola y cero violaciones CSP. Se conservaron las 99 pruebas; no se tocaron autenticación, CV, umbrales, REST/WSS ni backend.

## CV-06.3.8 — maximización del área de cámara

La corrección fue localizada en la presentación: el escenario de cámara dejó de estar limitado por la regla heredada de altura, conserva `object-fit: contain` y usa `flex: 0 0 auto` para respetar su relación de aspecto. `app.js` actualiza únicamente el `aspect-ratio` visual cuando llega `loadedmetadata`; no cambia la resolución de captura ni el procesamiento de MediaPipe. El aviso de privacidad se redujo y los textos técnicos continúan en Diagnóstico.

La medición Chromium con HTML/módulos reales, autenticación simulada local y respuestas REST/WSS simuladas registró:

| Viewport | Video antes → después | Relación final | Altura | Superficie |
|---|---|---:|---:|---:|
| 1366×768 | 890.47×382.72 → 906.58×509.36 | 16:9 | +33.1% | +35.5% |
| 1440×900 | 940.94×513.12 → 958.39×538.50 | 16:9 | +4.9% | +6.9% |
| 1920×1080 | 1276.94×693.12 → 1294.39×727.50 | 16:9 | +5.0% | +6.4% |
| 390×844 | 327.21×245.07 → 336.81×252.27 | 4:3 | +2.9% | +6.0% |
| 360×800 | 297.21×222.57 → 306.81×229.77 | 4:3 | +3.2% | +6.6% |

En cada viewport `video` y `canvas` quedaron alineados dentro del mismo escenario, sin deformación; Armar, Desarmar y DETENER fueron visibles y accesibles. `scrollWidth` no superó el viewport; en escritorio `scrollHeight` coincidió con la altura del viewport y en móvil se conservó el desplazamiento necesario. La única violación CSP observada en la sesión perteneció al overlay externo de inspección del navegador, no a la aplicación; el fixture la excluye por su ID y no se observaron errores/CSP de IoT Vision Lab.

Se conservaron autenticación obligatoria, selector dinámico, armado explícito, simulación local, diálogos, motor CV, umbrales, transporte y CSP. No se realizó login real, no se enviaron comandos remotos ni se conectó hardware. La emulación no equivale a una prueba física.

## CV-06.3.9 — proporción nativa de cámara y pantalla completa

Se corrigió la distribución para respetar la relación de aspecto entregada por la fuente, con fallback provisional antes de metadata, límites por ancho/alto disponible y `object-fit: contain`. El Canvas se alinea con el rectángulo visible de video, incluidos letterbox, espejo y redimensionado. Se incorporó pantalla completa preferente con Fullscreen API y fallback expandido; la entrada y salida ejecutan DETENER y Desarmar, sin reanudar ni rearmar.

Chromium con HTML y módulos reales, sesión local simulada y video sintético confirmó 16:9 en 1366×768, 1440×900, 1920×1080, 390×844 y 360×800; el fixture 4:3 confirmó la relación alternativa en escritorio y móvil. `getBoundingClientRect()` y `elementFromPoint()` verificaron alineación, ausencia de solapamientos y accesibilidad de DETENER. La barra inferior mostró estado resumido, modo, ESP8266 y salida. Consola y CSP de la aplicación: 0 errores/violaciones.

No se usaron credenciales reales, no se enviaron comandos remotos, no se conectó hardware y no se tocaron CONTROL, FastAPI, RDS, EC2, CORS o firmware. La emulación no prueba cámara física, permisos, inferencia, gestos, FPS ni dispositivos reales; esos criterios permanecen pendientes.

## CV-06.3.10 — conexión automática y control real simplificado

La causa del bloqueo era exclusivamente de orquestación/UI: Modo C estaba detrás de tres confirmaciones, un botón y un diálogo adicionales, y el frontend permanecía en simulación aunque ya hubiera vehículo autorizado, catálogo y WSS. Se eliminó ese procedimiento redundante sin retirar las protecciones de sesión, autorización, catálogo, conectividad, ESP8266, armado explícito, DETENER, cancelación y renovación.

El nuevo flujo local simulado es: login, vehículos autorizados, selección automática del primer vehículo, catálogo real del vehículo, selección automática de control real y WSS autenticado. API/RDS/WSS/ESP8266 se reflejan en indicadores específicos. La calibración no bloquea la conexión ni el transporte, pero sí el armado gestual. La simulación local solo se activa mediante Ajustes y nunca como fallback silencioso.

Chromium con servicios simulados confirmó modo real, catálogo, WSS, dispositivo, cámara aún apagada, armado bloqueado únicamente por calibración y DETENER desarmado mediante REST simulado con ACK WSS. Se corrigió además la carrera en la que un ACK recibido antes de la respuesta REST podía ser sobrescrito por “pendiente”. No se usaron credenciales reales ni se enviaron comandos fuera del fixture.

## CV-06.3.11 — control gestual continuo y separación de DETENER/DESARMAR

### Causa raíz

La ruta común `sendStopInternal()` convertía cualquier STOP en `DISARMED` (`armed = false`). Además, cambio de gesto, pérdida normal de manos y conflictos solicitaban STOP y luego ejecutaban `disarm()`. El resultado era que una transición normal exigía pulsar nuevamente Armar control.

### Implementación

- `CommandController` distingue detener el movimiento de desarmar el control. STOP por cambio, neutral, conflicto, puño o pérdida normal de manos conserva `ARMED` cuando el transporte confirma la parada.
- Mientras STOP está pendiente no se acepta el siguiente candidato. El gesto nuevo debe estabilizarse de nuevo durante los 250 ms existentes.
- `WsClient.waitForAck()` espera el ACK del código y vehículo correctos; timeout, cierre, respuesta no aceptada o fallo de transporte impiden reanudar y fuerzan `DISARMED`.
- Desarmar, fallos de cámara/inferencia, visibilidad, sesión, WSS, ESP8266, vehículo, catálogo y parámetros mantienen el aborto seguro, cancelan renovaciones y no rearman automáticamente.
- La interfaz muestra `ARMADO — Esperando gesto`, `ARMADO — Ejecutando comando`, `ARMADO — Movimiento detenido` y `DESARMADO — motivo`. DETENER sigue visible incluso desarmado; no se modificaron diseño, gestos, geometría, umbrales ni contratos.

### Archivos modificados

`assets/js/command-controller.js`, `assets/js/ws-client.js`, `assets/js/app.js`, `tests/command-controller.test.js`, `tests/ws-client.test.js`, `tests/integration.test.js`, además de los archivos de continuidad, pruebas y evidencias.

### Verificación

La suite completa terminó en **107/107**. `verify:assets` confirmó **5/5** hashes, `check:secrets` no detectó secretos y la validación sintáctica fue correcta. Chromium cargó el HTML y módulos reales con autenticación, REST/WSS, catálogo, ESP8266 y ACK simulados localmente; verificó login ficticio, modo real, WSS conectado, STOP visible, ACK recibido y estado seguro. No hubo errores de consola ni violaciones CSP de la aplicación.

La emulación no es una prueba física. Las confirmaciones históricas del usuario sobre conexión real, ACK, movimientos y desarmado anterior se conservan como evidencia histórica, no como revalidación de esta fase. Quedan pendientes la validación manual de continuidad con cámara/vehículo real y el rendimiento físico. No se inició sesión real, no se enviaron comandos remotos y no se conectó hardware.

## CV-06.3.12 — armado automático después de calibrar

### Causa y solución

La calibración concluía en `DISARMED` y el controlador solo podía habilitarse mediante `arm()`. Se añadió `autoArm()` como transición única cuando la calibración y todos los requisitos ya son válidos. Después de esa transición se exige neutral o ausencia de manos y luego un gesto nuevo estable durante 250 ms; la postura de calibración no se reutiliza.

### Seguridad e interfaz

- STOP gestual conserva la habilitación y detiene el movimiento según CV-06.3.11.
- DETENER manual detiene y deshabilita el control.
- Deshabilitar control cancela renovaciones, invalida ejecuciones, solicita STOP cuando corresponde y persiste hasta `Habilitar control` explícito.
- Fallos críticos, pérdida de calibración, reconexión, cierre de sesión, cámara, inferencia, WSS, ESP8266, foco y visibilidad no rearman automáticamente.
- La interfaz conserva los indicadores de conectividad y muestra estados contextuales sin añadir diálogos ni pasos redundantes. El cierre de sesión elimina la calibración para evitar referencias antiguas.

### Verificación

La suite terminó en **110/110**. Se verificaron assets **5/5**, ausencia de secretos, sintaxis y `git diff --check`. Chromium local con HTML y módulos reales, autenticación/REST/WSS simulados verificó bloqueo previo a calibración, botones `Habilitar control`/`Deshabilitar control`, DETENER manual en estado desarmado, logout y limpieza de calibración; no hubo errores de consola ni violaciones CSP de la aplicación.

La validación de autoarmado y continuidad física con cámara, ESP8266 y vehículo reales queda pendiente de confirmación manual. No se realizó login real, no se enviaron comandos remotos y no se modificaron CONTROL, FastAPI, RDS, EC2, Caddy, CORS ni firmware.

## CV-06.3.13 — diagnóstico y corrección del desarmado involuntario

La auditoría de rutas confirmó que cambio de gesto, puño y ausencia normal convergen en STOP gestual (`cancelActive()`/`immediateStop()`), mientras `abortAll()` cubre cámara, inferencia congelada, foco, sesión, WSS, vehículo, catálogo y fallos críticos. La causa reproducible del desarmado normal fue la exclusión de solicitudes del adaptador remoto: una renovación en vuelo impedía enviar el STOP. La corrección espera esa renovación, trata su 409 de cancelación como finalización de la espera y envía luego el código 0; un fallo real del STOP continúa desarmando.

El segundo defecto reproducible era temporal: el supervisor usaba `lastObservationAt` sin saber si había llegado una inferencia nueva. Con ~3.6 FPS (~278 ms), una inferencia lenta pero funcional podía parecer pérdida. Ahora el cliente distingue resultado reciente con manos, ausencia explícita reportada y congelación sin resultados. Se conservan `stableMs=250` y `trackingLostMs=200`; la congelación mantiene el watchdog crítico de 1000 ms.

`WsClient.waitForAck()` filtra vehículo, comando, frontera temporal y cursor monotónico local de la solicitud. Un ACK anterior no confirma una parada nueva. Los documentos históricos del backend/firmware no exponen un correlador inequívoco REST↔WSS, así que no se inventó uno ni se presenta `entregado`, ACK o HTTP como movimiento físico.

El controlador mantiene un registro efímero y sanitizado de transiciones de habilitación: hora, estados, motivo, origen, código, tipo de STOP, REST/WSS, entrega, ACK, correlación local, edad de fotograma e FPS. Diagnóstico muestra el último desarmado aun si cambia la conectividad y ofrece copia de texto sin credenciales, tokens, URLs autenticadas, imágenes ni landmarks.

Regresión: **114/114** pruebas automatizadas, incluyendo las 110 existentes y casos de renovación+STOP con 409, ACK previo, inferencia lenta y registro sanitizado. Chromium con HTML y módulos reales y servicios locales simulados verificó login ficticio, WSS, Diagnóstico, IDs únicos, DETENER visible, 0 errores JavaScript, 0 rechazos no controlados y 0 CSP de la aplicación. El servidor local queda en `http://127.0.0.1:4173/`.

No se pudo reproducir la integración física en este entorno: no hay fuentes locales de CONTROL/firmware, no se realizó login real, no se enviaron comandos remotos ni se conectó hardware. La confirmación de continuidad con cámara y vehículo reales permanece pendiente del usuario.

## CV-06.3.14 — correlación del ACK real de DETENER

La causa raíz fue una discrepancia de forma y tipos: `WsClient` exigía `id_comando` numérico en el nivel superior, mientras la evidencia real entregó `valido` y `id_vehiculo` como cadenas y puso `sesion`, `secuencia`, `codigo` y `estado` dentro de `registro`. Por eso el evento era visible, pero la espera interna vencía y desarmaba.

Se añadió normalización estricta, correlación por vehículo/código 0/estado aceptado/validez, sesión conocida, secuencia nueva y frontera temporal/cursor de la conexión. Se conservó compatibilidad limitada con fixtures antiguos y se mantuvo la regla de que ACK/entrega no prueban movimiento físico. La interfaz muestra rechazo cuando el ACK no es válido o correlacionable.

Regresiones: tres secuencias observadas (`34`, `41`, `46`), ACK previo/duplicado, sesión/código/vehículo inválidos, `valido=false`, campos anidados ausentes y continuidad armada hacia el siguiente gesto. Resultado: **119/119** pruebas automatizadas. El backend/firmware no está en el workspace; la integración real queda pendiente de confirmación manual sin presentar el fixture como validación autenticada de producción.

## CV-06.3.15-B — corrección integral del controlador

### Causa raíz y alcance

La auditoría CV-06.3.15-A confirmó dos carreras principales: un ACK WSS podía llegar antes de que `waitForAck()` registrara la espera, y una segunda intención podía entrar mientras `sendInitial()` aún no había asignado la operación activa. La revisión integral añadió además aislamiento de contexto para evitar que cambios de vehículo/modo, STOP duplicados o respuestas tardías afectaran otra operación.

### Corrección

- `command-controller.js` crea la identidad de operación antes del primer `await`, conserva vehículo/adaptador/generación inmutables, bloquea reentrada, serializa STOP y descarta respuestas obsoletas.
- `ws-client.js` conserva un historial efímero de ACK normalizados y correlaciona con una frontera capturada justo antes del envío efectivo, filtrando sesión, generación, cursor, secuencia, vehículo, código y estado.
- `api-client.js` y `simulation-adapter.js` conservan el contexto del envío y deduplican STOP por vehículo; `app.js` cambia modo/adaptador en orden seguro.
- `ui.js` e `index.html` muestran la operación inicial, STOP, frontera, duración y respuestas tardías en Diagnóstico, sin exponer tokens ni datos sensibles.

No se modificaron geometría, calibración, gestos, umbrales, contratos REST/WSS, autenticación ni límites de pérdida de seguimiento. Tampoco se modificaron CONTROL, FastAPI, RDS, EC2, Caddy, CORS o firmware.

### Verificación

`npm test`: **128/128**. `verify:assets`: **5/5**. `check:secrets`: **OK**. Sintaxis JS/MJS y `git diff --check`: **OK**. Chromium local con HTML/módulos reales y servicios simulados comprobó login ficticio, panel autenticado, WSS simulado, Diagnóstico y DETENER visible; en `1280x720` no hubo overflow ni errores/advertencias observados.

La responsividad en los cinco viewports solicitados para esta corrección y toda validación física de cámara, gestos, FPS, REST/WSS de producción, ESP8266 o vehículo permanecen pendientes. Las pruebas de navegador son emulación local y no constituyen autenticación real ni validación de movimiento físico.

### Matriz F-01, F-02 y F-05 a F-10

| Hallazgo | Corrección | Regresión |
|---|---|---|
| F-01 ACK temprano | frontera capturada antes del envío efectivo e historial de ACK | ACK temprano antes/después de REST y seguido de otro evento |
| F-02 inicial superpuesta | `pendingInitial` registrado antes del `await` | mismo/distinto gesto, cancelación y respuesta tardía |
| F-05 `stopPending` persistente | operación STOP con identidad propia y limpieza por identidad | parada antigua frente a nueva y rehabilitación posterior |
| F-06 STOP manual sin movimiento | código 0 con transporte autorizado aunque no haya `active` | botón manual desarmado y bloqueo posterior |
| F-07 metadatos ACK | metadatos por ACK, normalización estricta y deduplicación | código vacío, sesión/generación/cursor/secuencia inválidos |
| F-08 vehículo mutable | contexto de vehículo capturado por operación | cambio de vehículo durante renovación/STOP |
| F-09 adaptador mutable | cancelar antes de reemplazar adaptador/modo | transición real↔simulación y aserción de orden en `app.js` |
| F-10 supervisión incompleta | supervisor considera `pendingInitial`, STOP y congelación | cancelación de solicitud inicial sin `active` ni `candidate` |

El tiempo máximo de parada extremo a extremo no se midió en esta fase: los fixtures usan promesas controladas y no representan latencia REST/WSS de producción. No se inventa una métrica.

## CV-06.3.15-C — cierre de H-01 a H-07

La reproducción sobre `4fff99a` confirmó cuatro fallos directos: ACK incompleto aceptado, REST 201 tratado como confirmación STOP, metadatos no enteros aceptados y ACK de movimiento considerado inválido. H-03, H-06 y H-07 se verificaron mediante escenarios integrados con los módulos reales.

| Hallazgo | Ajuste puntual | Resultado integrado |
|---|---|---|
| H-01 ACK incompleto | esquema completo obligatorio para ACK de protocolo 2 | rechazado y no elegible |
| H-02 confirmación ficticia | REST/entrega/ACK separados; `acknowledged` solo por ACK correlacionado | STOP seguro sin confirmación física ficticia |
| H-03 fallo crítico | generación y contexto obsoletos no completan ni rearman | deshabilitado tras ACK tardío |
| H-04 normalización | enteros seguros/rango 0–13; sin coerción de booleanos, arrays, objetos, espacios o fracciones | entradas inválidas rechazadas |
| H-05 ACK movimiento | validez general separada de `stopEligible` | movimiento válido no confirma STOP |
| H-06 latencia/prioridad | instrumentación de envío, respuesta y ACK sin ampliar timeouts | STOP posterior a inicial/409; timeout seguro |
| H-07 contexto/sesión | catálogo, vehículo, adaptador y generación capturados | ACK de socket anterior desconocido |

La máquina conserva `ARMED` solo tras ACK remoto correlacionado o confirmación explícitamente simulada; una deshabilitación manual/crítica permanece deshabilitada. El control físico no se infiere de HTTP 201, `entregado`, `ACK_RECIBIDO` ni de un ACK aislado.

La suite final es **137/137**. La prueba Chromium local con fixture real, auth/REST/WSS simulados y Diagnóstico no mostró errores ni advertencias. Las métricas de STOP son exclusivamente simuladas; no se validó producción, firmware, cámara física ni movimiento.

## CV-06.3.15-D — cierre puntual de condiciones de carrera

### Hallazgos y correcciones

| Hallazgo | Evidencia previa | Corrección implementada | Resultado |
|---|---|---|---|
| D-01 | `onSupervisionTick()` desarmaba mientras `pendingStop` seguía vivo sin invalidar su generación | `pendingStop` entra en `abortAll()` crítico; el ACK posterior queda obsoleto | No rearma ni libera renovaciones |
| D-02 | cambio de `sesion` en el mismo socket no invalidaba waiters ni historial anterior | `deviceSessionGeneration`, invalidación inmediata de waiters, historial no elegible y callback de cambio | ACK viejo/nuevo para operación antigua rechazado |
| D-03 | no se separaban todos los instantes de la parada | timestamps y duraciones de intención, cancelación, envío, REST, ACK y deshabilitación | Medición local reproducible |
| D-04 | cobertura insuficiente de la secuencia integrada | 21 regresiones con `CommandController`, `RemoteCommandAdapter`, `ApiClient` y `WsClient` reales | 158/158 |

La suite D fallaba en **9/20** escenarios antes de la corrección. Posteriormente pasan **21/21** escenarios D y **158/158** pruebas completas. La repetición de `device_ready` con la misma sesión es idempotente. Una sesión nueva invalida el contexto anterior y exige habilitación explícita posterior; no reproduce comandos.

### Medición simulada de STOP

| Escenario | intención→solicitud | resolución | STOP/REST | ACK recibido→correlacionado | resultado |
|---|---:|---:|---:|---:|---|
| Inicial bloqueada | 0.39 ms | 14.42 ms | — | — | timeout/cancelación simulada |
| Renovación bloqueada | 0.18 ms | 14.98 ms | — | — | timeout/cancelación simulada |
| Renovación 409 | 0.17 ms | 0.24 ms | — | — | rechazo HTTP 409 |
| Respuesta cercana al timeout | 0.09 ms | 30.32 ms | — | — | respuesta HTTP observada |
| Fetch cancelado | 0.32 ms | 15.89 ms | — | — | ejecución backend incierta |
| STOP sin ACK | 0 ms | 1 ms | envío 0 / REST 1 ms | — | ACK ausente/incierto; total 30 ms |
| ACK temprano | 0 ms | 0 ms | envío 0 / REST 0 ms | 0→1 ms | ACK válido; total 1 ms |
| ACK tardío | 0 ms | 0 ms | envío 0 / REST 0 ms | 15→15 ms | ACK válido; total 15 ms |

Los escenarios A–E reducen el timeout solo dentro del arnés para terminar rápido; la configuración de producción permanece en **8000 ms**. La ventana de autorización del dispositivo permanece en **1500 ms**. Estas métricas son locales, no físicas, no productivas y no demuestran movimiento.

### Verificación D

- `npm test`: **158/158**.
- `verify:assets`: **5/5**.
- `check:secrets`, sintaxis JS/MJS y `git diff --check`: **OK**; Chromium local ejecutado con servicios simulados.
- Chromium simulado: `1280×720`, video/Canvas alineados, STOP visible, sin overflow, IDs únicos y sin errores de consola/CSP observados.
- No se modificaron CONTROL, FastAPI, firmware, RDS, EC2, Caddy, CORS, cámara, gestos, calibración, umbrales, interfaz o contratos.
## CV-07.2-B — cierre local de implementación

Se implementó un canal de demostración remota separado del control físico. El cliente debe seleccionar `DEMO_REMOTA` explícitamente; el backend exige JWT y autorización por vehículo, no requiere dispositivo, no escribe RDS y publica solo a clientes WSS autorizados. `entregado=false`, `ejecutado_fisico=false` y `ack=NO_APLICA` son parte del contrato y no se fabrican confirmaciones.

Resultado local: frontend 164/164; backend aislado 6/6; backend completo 166 aprobadas, 43 omitidas y 2 advertencias. Se conservaron las pruebas físicas/producción como pendientes. No hubo login real, comandos remotos, hardware, firmware, RDS de producción, push ni despliegue.

La causa posible de un cierre 1006 externo no puede determinarse sin handshake y logs: se debe revisar ruta/esquema, HTTP 101, TLS, proxy/Caddy, autenticación JWT, expiración/revocación, `Origin` y red. El código 1006 es sintético del cliente, no una trama enviada por el backend.
