# Estado actual — CV-06.3

**Fecha:** 2026-12-01
**Repositorio:** `IoT_Vision_Lab`  
**Rama:** `main`  
**HEAD de cierre CV-06.1:** `088939f14ad687cd7aed07b52d8ee127f671df69`.
**Commit local CV-06.2.2:** `15d8fc79fa3cfab08523aa378b6d9d4f0bd1b2c8`.
**Commit local CV-06.2.3:** `fbe07c038b69373d9f6144449d9284ce216f3e82`.
**Commit local CV-06.2.4:** `68f1d0f8030f77320cd0fe22568b044a15d5883b` (sin push).
**Commit local CV-06.2.5:** `7cd2f5ff326de5d456269f6efb443c75558a4f8c` (sin push).
**Commit local CV-06.2.6:** creado; consultar `git rev-parse HEAD` (sin push).
**Commit local CV-06.2.7:** creado; consultar `git rev-parse HEAD` (sin push).
**Commit local CV-06.2.8:** creado; consultar `git rev-parse HEAD` (sin push).
**Commit local CV-06.2.9:** creado; consultar `git rev-parse HEAD` (sin push).

## Punto de continuación

CV-06.1 fue aceptada en el commit local de referencia. CV-06.2.2 a CV-06.2.8 se conservan. CV-06.2.9 modifica exclusivamente el pulgar exterior derecho del código 10; se mantienen bloqueadas la autenticación real, la publicación y cualquier conexión a producción.

## Preparación autorizada

- Código existente y los dos documentos modificados conservados.
- Dependencias npm fijadas en `package-lock.json`; la aplicación usa assets vendorificados y no importa directamente los paquetes, por lo que `npm ci` no es necesario para esta prueba.
- El usuario inició el servidor existente con `npm run dev` en `http://127.0.0.1:4173/`.
- Se intentó iniciar `npm run dev` en `http://127.0.0.1:4173/`, escuchando exclusivamente en `127.0.0.1`; el proceso de la herramienta informa inicio, pero el listener no es visible fuera de su aislamiento de red.
- `npm ci` no fue necesario: las dependencias están fijadas y el laboratorio usa assets vendorificados sin importarlas directamente en ejecución.
- No se realizaron login, REST/WSS autenticados, publicación ni conexión de hardware.
- No se realizarán sesiones autenticadas ni comandos remotos.

## Resultados ya verificables

- Histórico CV-06.2.9: 90/90 aprobadas, 0 fallidas; CV-06.3 añade tres regresiones de integración y alcanza 93/93.
- `npm run verify:assets`: 5/5 hashes correctos.
- `npm run check:secrets`: sin patrones detectados.
- Sintaxis JavaScript y `git diff --check`: correctos.
- Renovación JWT automática serializada, expiración, estados 401/403/409 y WSS 4401/4403/4409: cubiertos por regresión simulada.
- Rutas relativas de modelo/WASM y `.nojekyll`: preparados por inspección; no publicados.
- El usuario confirmó video, una/dos manos, 42 landmarks, lateralidad, vista espejo y alineación Canvas/video.
- Calibración automática con ambas manos: aprobada por confirmación del usuario; la implementación ahora también permite capturar una mano visible mediante «Calibrar». Gestos físicos, pérdida de seguimiento, foco, cierre, responsividad y FPS: pendientes.
- Neutral y seguridad básica: ausencia de manos y palma izquierda abierta sin inclinación fueron confirmadas como neutral; ambos puños cerrados fueron confirmados como `DETENER`. La mano derecha abierta se había reconocido correctamente como código 8, sin candidato por estar desarmado.
- Primer intento de comandos: un puño derecho aislado fue clasificado de forma inestable como pulgar arriba/pinza; no se marca como fallo definitivo porque ambos puños sí confirmaron `DETENER`. Se corrigió el signo de profundidad: acercar corresponde a `AVANZAR` y alejar a `RETROCEDER`; pendiente repetir en navegador. El control local se arma con `Habilitar envío`.
- CV-06.2: se corrigió el estado atascado en `CALIBRANDO`; la captura de ambas manos es atómica, vuelve a `DESARMADO` y ahora inicia automáticamente tras detectar `LEFT`/`RIGHT` durante los 250 ms de `stableMs`. Calibración confirmada por el usuario.
- CV-06.2.1: reemplazada la tabla antigua de profundidad/pinza por 0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 12 y 13; 7 queda reservado y 11 se limita al catálogo local. Añadidas normales 3D de palma, orientación relativa a la calibración, puño de cinco dedos, arbitraje de Spider-Man y negativos/conflictos.
- CV-06.2.1: la regresión sintética cubre tres intentos por gesto habilitado, ausencia, puño, conflicto, Spider-Man aislado/dual, lateralidad e invalidación. La validación física de la nueva tabla todavía no ha sido realizada.
- Documentación reconciliada: tabla canónica, informe, pruebas, arquitectura, rendimiento, autorizaciones y fuente del PDF ya describen el código 11 como local-only y no presentan consultas públicas de API como REST/WSS autenticado.
- `npm run verify:assets`: OK, 5/5 hashes. `npm run check:secrets`: OK, sin patrones. `node --check`: OK en todos los JS/MJS del proyecto. `git diff --check`: sin errores. El PDF CV-06.2.7 se regeneró en dos páginas A4 y se revisó visualmente; no hay líneas aisladas ni desbordamientos.
- CV-06.2.2: la causa exacta del fallo de AVANZAR era el ratio rígido `0.88` para los cinco dedos, especialmente el pulgar natural, junto con el rechazo global `normal.z >= -0.2` después de una similitud válida contra la referencia calibrada.
- CV-06.2.2: se añadió extensión natural acotada (`0.80`, ángulos mínimos 120°/108°), comparación de normal por lateralidad calibrada y panel diagnóstico opcional oculto por defecto. La normal invertida sintética reconoce AVANZAR y las variantes conservan 1/12/13.
- CV-06.2.3: la causa de 2/4 era el winding opuesto de `wrist→index × wrist→pinky` para `LEFT`; se añadió inversión vectorial completa solo para `LEFT`, aplicada tanto en calibración como clasificación. `RIGHT` conserva su marco. No se cambiaron umbrales ni códigos.
- CV-06.2.3: el diagnóstico ahora muestra normal cruda/corregida, vector/dirección/ángulo del pulgar, candidato, estabilidad acumulada y razón temporal. El usuario confirmó la corrección con cámara real; la mano opuesta ausente no reinicia un comando individual de 250 ms.
- CV-06.2.4: 2 y 10 usan dorso hacia la cámara; 4 y 9 usan palma hacia la cámara. Las posturas antiguas con pulgar lateral y palma hacia arriba/abajo se rechazan. La similitud positiva/negativa con la referencia frontal distingue `CAMARA`/`DORSO`; no se usa valor absoluto ni se modifican umbrales de extensión/flexión. El espejo de presentación conserva el código.
- CV-06.2.5: la causa reproducida fue doble: la proyección 2D dorsal puede mostrar dedos flexionados como extendidos y la dirección global rechazaba diagonales exteriores con `abs(x) <= 0.8*abs(y)`. Se añadió evidencia 3D por dedo solo para `DORSO` + pulgar exterior, con ratio `≤ 0.78` y ángulos `≤ 150°`; el pulgar usa coordenadas locales, magnitud lateral `≥ 0.08` y tolerancia longitudinal `0.45` (aprox. 65.8°). Los umbrales globales, 4/9/8 y la prioridad DETENER no cambian. La corrección física de 2/10 sigue pendiente de confirmación del usuario.
- CV-06.2.6: se sustituyeron las palmas abiertas techo/suelo por pulgar derecho arriba/abajo con cuatro dedos flexionados. La razón lateral/vertical máxima vertical es `0.65`; la zona lateral conserva `0.8`, y la franja intermedia es ambigua/DETENER. No se exige orientación de palma. El pulgar izquierdo arriba conserva 8 y el izquierdo abajo no activa 13. El usuario confirmó satisfactoriamente 12/13 con cámara real.
- CV-06.2.7: la causa del falso positivo era que `isFist` dependía del ratio 2D del pulgar; una proyección vertical podía hacer que cuatro dedos cerrados continuaran hacia 8/12. Se añadió separación normalizada THUMB_TIP–grupo de puntas, evidencia angular y dirección coherente. Con cuatro dedos flexionados y pulgar no claramente separado, `fistLike` prioriza DETENER; la nueva tolerancia `fistThumbMaxClusterRatio=0.72` no relaja extensión y se conserva 250 ms solo para comandos no STOP.
- Registro físico previo: el usuario informó que los pulgares exteriores 2/10 mejoraron pero siguen inestables; los pulgares interiores funcionan, 8 y Spider-Man funcionan, y 5/6 funcionan aunque son mejorables. Estos cuatro comandos no se modifican en CV-06.2.6.
- El usuario confirmó que `npm run dev` está activo en `http://127.0.0.1:4173/`; CV-06.2.3, CV-06.2.8 y los códigos 2, 4, 8, 9, 12 y 13 fueron confirmados con cámara real. CV-06.2.9 requiere validación física del código 10.
- El intento de iniciar otra instancia devolvió `EADDRINUSE` en `127.0.0.1:4173`, por lo que el puerto ya está ocupado por un servidor local existente; la verificación HTTP desde el sandbox quedó limitada por permisos de socket.
- Chrome mostró la aplicación con título `IoT Vision Lab — Control gestual de excavadora`.
- El usuario confirmó que el video de cámara aparece; inicialización visual de cámara: observada, sin marcar aún detección de manos.
- El usuario confirmó que una mano funciona correctamente y, en la prueba de ambas manos, confirmó 42 landmarks, lateralidad anatómica, vista espejo y alineación Canvas/video.
- Primer intento de calibración: no completó según el usuario; se clasifica como pendiente. El flujo actual captura de forma instantánea y requiere seguimiento válido de LEFT y RIGHT exactamente al pulsar «Calibrar».
- No se debe marcar ninguna prueba pendiente como aprobada sin nueva evidencia observable o confirmación explícita.

## CV-06.2.9 — avance y diagnóstico

- Causa confirmada por los datos reales aportados: `fistThumbMaxClusterRatio=0.72` interpretaba como pulgar recogido/ambiguo un pulgar exterior extendido con separación observada alrededor de `0.69–0.70`; además, la evidencia 3D dorsal sola rechazaba dedos flexionados cuya proyección 2D conservaba ratios intermedios.
- Corrección aplicada: se conserva `fistThumbMaxClusterRatio=0.72`; la rama localizada `DORSO` + exterior usa `dorsumExteriorMinClusterRatio=0.55`, distancia alternativa normalizada al índice, evidencia por dedo convencional 2D/3D o combinada (`ratio ≤ 0.90`, proximal `≤ 110°`) y lateralidad local. Un puño completo o ambiguo sigue siendo DETENER inmediato.
- Diagnóstico opcional actualizado: separación al grupo y al índice, estado dorsal exterior, evidencia de cada dedo y motivo específico de rechazo; no almacena ni transmite imágenes o landmarks.
- CV-06.2.9: la evidencia real de 10 mostró `sim=-0.48`, normal corregida `(-0.02,0.64,0.76)`, orientación discreta `ABAJO`, pulgar local derecho, separación de puño `0.58` y dedos 2D aparentemente extendidos. La causa exacta era que la rama dorsal exigía `DORSO`; la corrección añade una banda continua exclusiva de RIGHT y exige evidencia adicional de flexión, sin convertir `ABAJO` genérico ni `LOCAL_DERECHA` aislado en 10.
- CV-06.2.9: umbrales nuevos/localizados: separación dorsal `0.55` (antes `0.60`, justificada por la evidencia `0.58`), similitud oblicua `≤ -0.40`, componente vertical `≥ 0.45`, lateral mínima `0.06` y razón lateral `0.20`. `fistThumbMaxClusterRatio=0.72` permanece sin cambios.
- Regresión CV-06.3: 93/93 pruebas aprobadas. Los seis gestos 2, 4, 8, 9, 12 y 13 están confirmados por el usuario; el código 10 no se declara resuelto hasta nueva confirmación.
- Cierre técnico CV-06.2.9: `npm run verify:assets` OK (5/5), `npm run check:secrets` OK, `node --check` OK (35 archivos), `git diff --check` OK y PDF regenerado/revisado visualmente en 2 páginas. No se realizaron login, REST/WSS remoto, hardware, COM ni publicación.

## Siguiente acción exacta

La instrucción anterior de repetir código 10 queda como pendiente histórica de CV-06.2.9; no se marca aprobada. La acción vigente de CV-06.3 se detalla abajo.

## CV-06.3 — avance posterior

- Punto de partida confirmado: `b5fd0e366f79e0f531f32703a05a68e18e12ff14`; no se repitieron CV-01 a CV-05.
- Commit local CV-06.3: creado y verificado; consultar `git rev-parse HEAD` (sin push).
- Causa de “manos detectadas, sin ejecución”: el cliente nacía con `SimulationAdapter` y la compuerta heredada solo permitía el modo remoto con el ESP8266 desconectado. La pérdida del WSS tampoco desarmaba desde su callback de estado.
- Corrección exclusiva de integración: el modo C ahora es `Control real supervisado`; exige ESP8266 conectado y confirmado, selecciona `RemoteCommandAdapter` solo tras todas las precondiciones, y mantiene el modo B sin hardware para diagnóstico.
- WSS `device_connected`/`device_ready` ya no cancela el control real; `device_disconnected`, `estado_actual` sin dispositivo y pérdida del WSS cancelan ejecución, renovaciones y armado sin rearme/reproducción al reconectar.
- Contratos leídos del proyecto CONTROL: `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/me`, `/comandos/vehiculo/{id}`, `/vehiculos/{id}/comando`, `/ws/vehiculo/{id}?token=JWT`; `device_token` es exclusivo del hardware.
- `npm test`: 93/93 aprobadas. La prueba de código 10 física continúa pendiente; la integración real no se declara validada.
- Las consultas públicas a `/health`, `/health/db` y `/openapi.json` no resolvieron DNS desde este entorno; no se cuentan como validación autenticada. No hubo login, comando remoto, WSS autenticado, hardware, COM ni escritura externa.
- `npm run dev` con `PORT=5500` no abrió una segunda instancia porque `127.0.0.1:5500` ya estaba ocupado (`EADDRINUSE`); la URL objetivo queda `http://localhost:5500/` y no se terminó ningún proceso existente.
- Cierre técnico CV-06.3: `npm test` 93/93, `npm run verify:assets` 5/5, `npm run check:secrets` sin patrones, `node --check` OK, `git diff --check` OK y PDF regenerado/revisado visualmente en 2 páginas.
- Archivos de continuidad y documentación actualizados: `AGENTS.md`, este estado, `docs/AUTORIZACIONES.md`, `docs/pruebas.md`, `docs/informe-final.md`, `docs/integracion-control.md`, `docs/arquitectura.md`, fuente/resultados/README de evidencias y PDF.

### Siguiente acción exacta CV-06.3

Iniciar `PORT=5500 npm run dev` y entregar `http://localhost:5500/`. Esperar al usuario para login y conexión física; durante la sesión supervisada, validar primero estados y catálogo, luego armado explícito, y detenerse antes del primer gesto de movimiento hasta recibir autorización expresa. Registrar toda prueba no realizada como pendiente.

## Integridad externa

La integridad actual de CONTROL y backend permanece **desconocida** por limitación de acceso directo. Se conserva la última evidencia histórica disponible y no se atribuyen cambios nuevos a esos repositorios.

## CV-06.3.2 — avance actual (2026-12-01)

- Punto de partida autorizado: `aab7dea12a019b333895fe6f1e37e9be48bf1b2b`; se conserva el motor CV y la integración de CV-06.3.
- Commit local CV-06.3.2: `c6ea80e` (sin push; continuidad registrada en el commit documental posterior).
- Interfaz inicial protegida por login; `app-shell` permanece oculto hasta `AuthSession.login()` + `/auth/me`. La cámara, MediaPipe y WSS requieren sesión; la cámara conserva acción explícita y no existe autoarmado.
- Tras autenticar, el flujo consulta `GET /me/vehiculos`, selecciona dinámicamente un vehículo autorizado, carga `/comandos/vehiculo/{id}` y prepara `/ws/vehiculo/{id}`. Cambiar vehículo invalida respuestas tardías, desarma, limpia contexto y exige nuevo armado.
- REST/WSS y herramientas de diagnóstico fueron movidos a panel avanzado; se añadió confirmación modal compacta para control real. Los códigos, umbrales y algoritmo CV no cambiaron.
- `npm test`: **96/96**; `npm run verify:assets`: **5/5**; `npm run check:secrets`: **OK**; sintaxis y diff: **OK**.
- Navegador local: pantalla de login observada en `http://127.0.0.1:4173/`; mostrar/ocultar contraseña verificado sin credenciales. No se hizo login, no se abrieron REST/WSS autenticados y no se enviaron comandos.
- Responsividad 360/390/768/1024 px y escritorio físico, pruebas de cámara/gestos, código 10, foco, cierre, pérdida de seguimiento y FPS: **pendientes**. La emulación no equivale a dispositivo real.

### Siguiente acción exacta CV-06.3.2

Esperar confirmación del usuario para iniciar una validación guiada local. El usuario deberá introducir sus propias credenciales si decide probar autenticación; el agente no realizará login. No iniciar CV-06.3.3 ni CV-07.1.

## CV-06.3.4 — avance actual (2026-12-01)

- Se continuó desde `c79ad4c`. La pantalla de login se conserva sin cambios funcionales.
- La interfaz autenticada fue compactada a encabezado, cámara 70/30, panel de control y barra de herramientas. Gestos, historial, ajustes y diagnóstico se movieron a diálogos; DETENER permanece en el panel y sticky en móvil.
- Se añadió ACK explícito al estado del transporte, se distingue `SIMULADO · sin REST` de `HTTP 201` remoto y se mantiene la advertencia de que entrega/ACK no prueban movimiento físico.
- Se corrigieron únicamente las etiquetas descriptivas 9/10: pulgar derecho interior hacia la izquierda y exterior hacia la derecha. No se modificaron geometría, umbrales, calibración ni códigos.
- `npm test`: **97/97**; `verify:assets`: **5/5**; `check:secrets`: **OK**; sintaxis y diff: **OK**.
- Navegador local: `http://localhost:5500/` activo. Se verificó login en 1366×768 y 390×844 sin credenciales. La vista principal autenticada, mediciones de scroll y capturas completas quedan pendientes porque no se realizó login automatizado.
- Commit local CV-06.3.4: `0cd6d0d` (sin push).

### Siguiente acción exacta CV-06.3.4

El usuario debe iniciar sesión manualmente en `http://localhost:5500/` para capturar y medir la vista autenticada en 1366×768, 1440×900, 1920×1080, 390×844 y 360×800. No declarar el rediseño visual completado ni iniciar CV-07.1 hasta registrar esas evidencias.

## CV-06.3.6 — regresión DOM y autenticación (2026-12-01)

- Causa confirmada: `index.html` eliminó el indicador visible de calibración durante CV-06.3.4, pero `LabUI` aún ejecutaba `el('valor-calibracion')` en su constructor. La excepción ocurría antes de registrar `form-login.submit`; el navegador intentaba el envío convencional y CSP `form-action 'none'` lo bloqueaba.
- Auditoría completa: 104 IDs HTML, 104 únicos; `valor-calibracion` era la única referencia estática ausente. No se encontraron IDs duplicados, referencias obsoletas ni fallos adicionales en `getElementById`, `el`, `querySelector` o `querySelectorAll`. Se restauró como fila visible de Calibración en el panel compacto.
- Se añadieron `tests/browser-fixture.html`, `tests/browser-fixture.js` y `tests/browser-mock.js`: cargan el `index.html` real y `assets/js/app.js` real, interceptan únicamente respuestas remotas simuladas y registran errores JS, promesas rechazadas y violaciones CSP.
- Chromium local simulado: login inválido mostró error; login válido por Enter mostró `USUARIO`, vehículo autorizado, catálogo y WSS simulado; Gestos y Ajustes abrieron/cerraron; la vista conservó Calibración, DETENER y armado explícito; logout retornó al login. Consola: 0 errores; CSP: 0 violaciones observadas.
- `npm test`: **99/99**; `verify:assets`: **5/5**; `check:secrets`: **OK**; sintaxis y `git diff --check`: **OK**. No se usaron credenciales reales ni comandos remotos.
- Commit local CV-06.3.6: `86341a3` (sin push).
- La sesión de navegador embebido no permite fijar de forma fiable los cinco tamaños solicitados; se observó la vista autenticada simulada en 1280×720. 1366×768, 1440×900, 1920×1080, 390×844 y 360×800 quedan pendientes de emulación dimensional explícita; no se declaran aprobados.

### Siguiente acción exacta CV-06.3.6

Si se requiere cierre visual, ejecutar una validación con viewport controlable para los cinco tamaños y registrar `scrollWidth/scrollHeight`, capturas y visibilidad de DETENER. No iniciar CV-07.1; no realizar login real ni comandos remotos.

## CV-06.3.7 — ajuste final del panel (2026-12-01)

- Se continuó desde `a8365c9`. El panel derecho dejó de usar overflow; Armar, Desarmar y DETENER se trasladaron a `.control-actions-bar`, fuera de cualquier contenedor desplazable. En móvil la barra permanece sticky.
- La vista principal conserva calibración, gesto, código, entrega resumida, modo y estado de armado. Candidato, comando solicitado, REST, WSS, entrega detallada y ACK se trasladaron al diálogo Diagnóstico. Los cuatro indicadores de conectividad usan una cuadrícula compacta.
- Se añadió `#estado-armado` con el motivo explícito de bloqueo o disponibilidad del armado. El selector de vehículo admite más ancho en escritorio para evitar truncamiento innecesario.
- Chromium con HTML/módulos reales, autenticación simulada y WSS simulado verificó los cinco viewports: 1366×768, 1440×900, 1920×1080, 390×844 y 360×800. `getBoundingClientRect()` confirmó los tres botones visibles dentro del viewport en cada tamaño; `scrollWidth` no superó `clientWidth`; el panel derecho reportó `overflow: visible` y `scrollHeight === clientHeight`. La vista principal no contiene campos técnicos trasladados y Diagnóstico sí los contiene.
- Auditoría del navegador: **0 errores** de consola y **0 violaciones CSP**. `npm test`: **99/99**; assets **5/5**; secretos **OK**; sintaxis y diff **OK**. No se usaron credenciales reales ni comandos remotos.
- Commit local CV-06.3.7: `6c56f03` (sin push).

### Siguiente acción exacta CV-06.3.7

No iniciar CV-07.1. La fase queda detenida después del commit local para cualquier nueva autorización.

## CV-06.3.8 — maximización del área de cámara (2026-12-01)

- Punto de partida: `cff94ed`. Se realizó un ajuste exclusivamente visual en `styles.css`, `index.html`, `app.js` y el fixture local de navegador; no se modificaron autenticación, motor CV, umbrales, calibración, REST/WSS ni backend.
- Se eliminó el límite heredado de altura, se fijó el escenario a `flex: 0 0 auto`, se conservó `object-fit: contain` y se actualiza el `aspect-ratio` de presentación en `loadedmetadata`. Escritorio: 16:9; móvil: 4:3. Video y Canvas comparten el rectángulo de contenido.
- La nota de privacidad quedó breve; la información técnica permanece en Diagnóstico. Armar, Desarmar y DETENER permanecen visibles; en móvil se conserva el scroll necesario.
- Chromium con HTML/módulos reales y autenticación/REST/WSS simulados midió los cinco viewports. Resultados antes→después (video, px): 1366: `890.47×382.72 → 906.58×509.36` (+33.1% altura, +35.5% superficie); 1440: `940.94×513.12 → 958.39×538.50` (+4.9%, +6.9%); 1920: `1276.94×693.12 → 1294.39×727.50` (+5.0%, +6.4%); 390: `327.21×245.07 → 336.81×252.27` (+2.9%, +6.0%); 360: `297.21×222.57 → 306.81×229.77` (+3.2%, +6.6%).
- En todos los tamaños no hubo overflow horizontal, los tres botones quedaron visibles y la vista autenticada no mostró errores de consola ni violaciones CSP de la aplicación. El único evento CSP del entorno correspondió al overlay externo `codex-browser-sidebar-comments-root` y se excluye explícitamente del mock.
- La emulación Chromium no equivale a dispositivo físico. Cámara real, gestos físicos, código 10, foco, cierre, pérdida de seguimiento y FPS sostenido continúan pendientes salvo las confirmaciones históricas del usuario.
- Cierre técnico: `npm test` **99/99**, `verify:assets` **5/5**, `check:secrets` **OK**, `node --check` **39 archivos OK** y `git diff --check` **OK**. PDF regenerado y pendiente solo de revisión visual final antes del commit local.
- PDF regenerado y revisado visualmente en 3 páginas. Commit local CV-06.3.8 creado; consultar `git rev-parse HEAD` para el hash exacto. No se publicó ni se hizo push.

### Siguiente acción exacta CV-06.3.8

Mantener el árbol limpio y detenerse antes de CV-06.3.9/CV-07.1. Mantener pendientes las pruebas físicas no confirmadas.

## CV-06.3.9 — proporción nativa de cámara y pantalla completa (2026-12-01)

- Punto de partida: `84e50544fe4e5e21e1503b9aff0186a13d603230`.
- Se ajustó exclusivamente la presentación: relación `videoWidth/videoHeight` con fallback provisional, límites por ancho/alto, `object-fit: contain` y Canvas alineado al rectángulo visible incluidos letterbox y espejo.
- Se añadió un único botón de pantalla completa con Fullscreen API preferente, `fullscreenchange`, resize, Escape y fallback expandido. La transición detiene y desarma; al salir conserva sesión/calibración, no rearma y devuelve el mismo `btn-stop` a la barra normal.
- La barra expandida conserva estado resumido, modo, ESP8266, comando y DETENER. No se modificaron autenticación, motor CV, calibración, umbrales, REST/WSS, CONTROL, backend ni firmware.
- Chromium con HTML/módulos reales, autenticación y transporte simulados verificó 16:9 en 1366×768, 1440×900, 1920×1080, 390×844 y 360×800; 4:3 en 1366×768, 390×844 y 360×800. Se verificaron `getBoundingClientRect()`, `elementFromPoint()`, ausencia de solapamientos, overflow y 0 errores/CSP de la aplicación. La expansión medida fue `1366×703` más barra `1366×65`; DETENER fue alcanzable.
- Resultado automatizado: `npm test` **100/100**, `verify:assets` **5/5**, `check:secrets` **OK**, `node --check` **33 archivos**, `git diff --check` **OK**. PDF regenerado a 4 páginas y revisado visualmente.
- La evidencia es simulada: no equivale a permiso de cámara, dispositivo físico, inferencia, gestos, FPS o hardware. Esas pruebas permanecen pendientes y no se declaran aprobadas.

### Cierre y siguiente acción exacta CV-06.3.9

Commit local verificado (`fix: corregir proporción nativa y pantalla completa`; consultar `git rev-parse HEAD`). El servidor queda disponible en `http://localhost:5500/`. Mantener el árbol limpio y detenerse; no iniciar CV-06.3.10 ni CV-07.1 sin autorización explícita.

## CV-06.3.10 — conexión automática y control real simplificado (2026-12-01)

- Punto de partida: `d426d4917e55b5abe444f0c1fe6514ee495b68a5`.
- Causa confirmada: el Modo C estaba bloqueado por tres casillas, un botón y un diálogo, y la selección de vehículo no cambiaba el modo desde simulación después de cargar catálogo. El mensaje de armado además no se refrescaba al finalizar API/RDS asíncronos.
- Se eliminó únicamente la UI redundante. Tras login y vehículo autorizado se carga el catálogo real del vehículo, se selecciona `REMOTE_COMMANDS` y se abre WSS autenticado automáticamente. La simulación local queda disponible solo mediante Ajustes.
- Conexión/transporte no requieren calibración; Armar control sigue siendo explícito y exige catálogo real, autorización efectiva, API, RDS, WSS, ESP8266 y calibración. DETENER puede enviarse desarmado con sesión, vehículo y catálogo.
- Se conservan backend como autoridad, JWT en memoria, renovaciones/cancelaciones, STOP por pérdida/conflicto/visibilidad/cámara/WSS/dispositivo, respuestas obsoletas descartadas, reconexión sin rearme y códigos 7/11 sin cambios.
- Chromium simulado verificó modo real, vehículo 1, catálogo, API Disponible, RDS Conectado, WSS Autenticado, ESP8266 Conectado, cámara apagada y bloqueo de armado por calibración. DETENER produjo HTTP 201 y ACK_RECIBIDO sin presentarse como movimiento físico. 0 errores de consola.
- Corrección adicional: ACK WSS recibido antes de la respuesta REST ya no se sobrescribe con “pendiente”.
- Resultado automatizado: `npm test` **101/101**, `verify:assets` **5/5**, `check:secrets` **OK**, `node --check` **33 archivos**, `git diff --check` **OK**. Documentación y PDF regenerados y revisados visualmente.
- No se realizó login real, no se enviaron comandos fuera del fixture, no se conectó hardware ni se modificaron CONTROL/FastAPI/RDS/EC2/CORS/firmware. Las pruebas físicas permanecen pendientes.

### Siguiente acción exacta CV-06.3.10

Commit local verificado (`feat: automatizar conexión del control real`; consultar `git rev-parse HEAD`). Mantener el servidor en `http://localhost:5500/`, dejar el árbol limpio y detenerse. No iniciar CV-06.3.11 ni CV-07.1 sin autorización explícita.

## CV-06.3.11 — control gestual continuo y separación de DETENER/DESARMAR (2026-12-01)

- Punto de partida autorizado: `61cf474d2b2fac5f78c85369863d977a2fc6b920`.
- Causa confirmada: `sendStopInternal()` siempre ponía `armed=false` y `DISARMED`; además, cambio de gesto, pérdida de manos y conflictos llamaban a `disarm()` después de solicitar STOP. Por eso cada transición normal exigía volver a armar.
- Corrección localizada: STOP gestual/manual, neutral, conflicto y pérdida normal de seguimiento invalidan la ejecución, cancelan renovaciones, solicitan código 0 una sola vez y conservan `ARMED` si la respuesta/ACK es segura. Desarmar, fallo real de transporte, ACK ausente, cámara/inferencia/WSS/ESP8266/sesión/vehículo/catálogo/visibilidad siguen llevando a `DISARMED`.
- El nuevo movimiento no inicia mientras STOP está pendiente; después requiere gesto nuevo y estable durante los 250 ms existentes. No se reutilizan tokens ni respuestas REST tardías. `WsClient.waitForAck()` filtra por vehículo/comando y resuelve falso por timeout o cierre.
- El botón DETENER sigue disponible desarmado; el botón Desarmar usa la ruta de aborto seguro. La interfaz distingue `ARMADO — Esperando gesto`, `ARMADO — Ejecutando comando`, `ARMADO — Movimiento detenido` y `DESARMADO — motivo`.
- Pruebas nuevas: control consecutivo sin rearmar, ausencia de manos con nuevo gesto, fallo de STOP, ACK de STOP ausente y ACK WSS correcto/incorrecto/timeout. Resultado actual: **107/107** pruebas automatizadas; assets 5/5, secretos limpios y sintaxis validada.
- Chromium local simulado: login con identidad ficticia, vehículo/catálogo/WSS/ESP8266 simulados, botón DETENER visible y funcional, `ACK_RECIBIDO`, estado desarmado cuando se pulsa estando desarmado, y consola/CSP de la aplicación sin errores observados. No se ejecutaron gestos físicos ni comandos fuera del fixture.
- Evidencia histórica del usuario (no repetida en esta fase): conexión real, ACK, movimiento físico, gesto sostenido, cambio de gesto, puño y retirada de manos. Se conserva como confirmación histórica, no como nueva aprobación automática.
- Limitaciones: la secuencia física continua requiere validación manual del usuario; no se aprueba hardware, cámara real, WSS/REST de producción, FPS ni integración actual de CONTROL/FastAPI. El servidor local permanece en `http://localhost:5500/`.

### Siguiente acción exacta CV-06.3.11

PDF de evidencias regenerado a 4 páginas y revisado visualmente sin cortes ni solapamientos. Commit local creado; consultar `git rev-parse HEAD` para el hash verificado. No iniciar CV-06.3.12, CV-07.1 ni pruebas reales sin autorización explícita.

## CV-06.3.12 — armado automático después de calibrar (2026-12-01)

- Punto de partida: `2df7e2cef21b8abd54e661d98cf1095170557909`.
- Causa confirmada: la calibración terminaba en `DISARMED` y el único camino de habilitación era `controller.arm()`; no existía una compuerta para neutral posterior ni persistencia de una deshabilitación voluntaria.
- Implementación: `CommandController.autoArm()` habilita una sola vez cuando `canArm()` y la calibración son válidos; `awaitNeutral` descarta la postura de calibración hasta observar neutral/ausencia. El siguiente gesto debe estabilizarse con los 250 ms existentes.
- La interfaz reemplaza Armar/Desarmar por `Habilitar control`/`Deshabilitar control`. STOP gestual conserva el estado habilitado; DETENER manual y Deshabilitar control detienen y bloquean nuevos movimientos hasta acción explícita. El cierre de sesión elimina la calibración en memoria.
- Persisten las protecciones de fallos críticos, ACK, renovaciones, WSS, cámara, visibilidad, foco, pantalla completa, reconexión sin rearme, geometría, catálogo, umbrales, CSP y contratos REST/WSS.
- Regresión actual: **110/110** pruebas automatizadas; incluye autoarmado, neutral posterior, deshabilitación persistente, rehabilitación, STOP manual y validaciones WSS previas. Assets 5/5, secretos limpios y sintaxis/diff validados.
- Chromium local simulado: login ficticio, modo real, bloqueo antes de calibrar, etiquetas contextuales, DETENER manual en `DESARMADO`, logout con calibración `Sin calibrar` y 0 errores de consola/advertencias observadas. No se ejecutaron gestos físicos ni comandos fuera del fixture.
- Pendiente: validación manual con cámara y vehículo reales para confirmar autoarmado tras calibración y continuidad física. La emulación no sustituye hardware, FPS ni REST/WSS de producción.

### Siguiente acción exacta CV-06.3.12

PDF de evidencias regenerado a 4 páginas y revisado visualmente sin cortes ni solapamientos. Crear el commit local verificado y detenerse. No iniciar CV-06.3.13 ni CV-07.1 sin autorización explícita.

## CV-06.3.13 — diagnóstico y corrección del desarmado involuntario (2026-12-01)

- Punto de partida: `df8495cb6f106504b2a4486e52e31013d9534967`.
- Auditoría completada sin modificar CONTROL/FastAPI/RDS/EC2/Caddy/CORS/firmware. El workspace no contiene una copia del backend ni del firmware; se conservaron como evidencia los contratos históricos de `docs/contratos-api.md` y `docs/contratos-wss.md`.
- Causa reproducible 1: `RemoteCommandAdapter` rechazaba un STOP mientras una renovación REST estaba en vuelo. La corrección espera el resultado de esa renovación, tolera su 409 de cancelación y envía después el STOP; un fallo del STOP real sigue desarmando.
- Causa reproducible 2: el watchdog confundía una inferencia lenta (~3.6 FPS, ~278 ms) con ausencia de manos. Ahora solo aplica el umbral de 200 ms cuando la última inferencia reportó ausencia; una congelación sin resultados conserva el desarme crítico a 1000 ms. No se cambiaron 250/200 ms.
- ACK: `WsClient.waitForAck()` ahora ignora ACK anteriores a la solicitud actual mediante frontera temporal y cursor monotónico local. No se inventó una correlación REST↔WSS: los contratos históricos no ofrecen un identificador inequívoco compartido.
- Instrumentación: transiciones sanitizadas con hora, estados, motivo, origen, código, tipo de STOP, REST/WSS, entrega, ACK, correlación opaca, edad de fotograma e FPS; Diagnóstico muestra el último desarmado y permite copiar el registro sin credenciales ni tokens.
- Pruebas actuales: **114/114** automatizadas tras añadir renovación/STOP concurrente, ACK anterior, inferencia lenta y registro sanitizado. Chromium local con HTML/módulos reales y servicios simulados: login ficticio, WSS, Diagnóstico, IDs únicos, DETENER visible, 0 errores y 0 CSP de la aplicación.
- Servidor local activo en `http://127.0.0.1:4173/`. No se realizó login real, no se enviaron comandos remotos ni se conectó hardware. La continuidad física queda pendiente de validación manual del usuario.
- Cierre técnico antes del commit: assets **5/5**, secretos **OK**, sintaxis **37/37**, `git diff --check` **OK** y PDF regenerado/revisado visualmente en 5 páginas. El árbol contiene únicamente los cambios de CV-06.3.13.

### Siguiente acción exacta CV-06.3.13

Ejecutar verificación final de assets, secretos, sintaxis, PDF y árbol Git; crear commit local y detenerse para validación manual. No iniciar CV-06.3.14 ni CV-07.1.

## CV-06.3.14 — correlación del ACK real de DETENER (2026-12-01)

- Punto de partida autorizado: `e0d90fef1b55387bffb8e37d68625082bce5c73f`.
- Reproducción previa: el ACK físico observado llegaba como `estado_ack` con `id_vehiculo:"1"`, `valido:"true"` y `registro:{sesion:"2", secuencia:"34", codigo:"0", estado:"ACEPTADO"}`. La implementación solo buscaba `id_comando` numérico en el nivel superior: la interfaz mostraba ACK, pero `waitForAck()` vencía.
- Corrección: `ws-client.js` normaliza el ACK real, admite `codigo=0` cuando el `id_comando` REST no viaja en el ACK, y correlaciona vehículo, estado/validez, sesión conocida, secuencia nueva, generación WSS y frontera de cursor/tiempo. Conserva compatibilidad limitada con fixtures top-level históricos. `app.js` ya no presenta como aceptado un ACK inválido; el controlador pasa explícitamente `commandCode`.
- Protecciones: ACK previo, duplicado, código distinto, vehículo distinto, sesión distinta, socket/generación obsoleta o falta de ACK no resuelven la espera. No se amplió el timeout, no se fabricó un correlador REST/WSS ni se aceptó ejecución física.
- Regresiones nuevas: formato anidado real, secuencias observadas `34/41/46`, ACK previo/duplicado, otra sesión, otro código, `valido=false`, campos anidados ausentes y continuidad `ARMED` → siguiente gesto. Resultado actual: **119/119** pruebas automatizadas.
- El workspace no contiene fuentes de CONTROL ni firmware; la sesión, secuencia y payload real se conservan como evidencia histórica sanitizada. La confirmación con WSS/REST/hardware reales sigue pendiente y no se marca aprobada.

### Siguiente acción exacta CV-06.3.14

Ejecutar verificación final de assets, secretos, sintaxis, Chromium local con respuestas simuladas, PDF y árbol Git; actualizar evidencias, crear commit local y detenerse. No iniciar CV-06.3.15 ni CV-07.1.

### Verificación final CV-06.3.14

- `npm test`: **119/119**.
- `verify-assets`: **5/5**; `check-secrets`: **OK**; sintaxis: **31/31**; `git diff --check`: **OK**.
- PDF regenerado a 5 páginas y revisado visualmente sin cortes, solapamientos ni texto ilegible.
- Chromium local simulado en `http://127.0.0.1:5500/tests/browser-fixture.html?cv639`: login ficticio, panel autenticado, IDs únicos, `scrollWidth=clientWidth=1280`, Armar/Desarmar/DETENER visibles y 0 errores/advertencias observados.
- No se realizó login real, no se enviaron comandos remotos ni se conectó hardware. La correlación física WSS/REST continúa pendiente de validación manual y no se marca aprobada.
- Commit local verificado: `fix: correlate real stop acknowledgements` (hash final en Git).

### Siguiente acción exacta

Crear el commit local verificado de CV-06.3.14 y detenerse. No iniciar CV-06.3.15, CV-06.3.3 ni CV-07.1.

## CV-06.3.15-B — controlador integral y concurrencia (2026-12-02)

- Punto de partida autorizado: `08b32b204be8ada4981d060e5d708525c8dbccf7`; continuidad funcional desde la auditoría CV-06.3.15-A.
- Causas corregidas: ACK WSS temprano que se perdía al registrar la espera después de la respuesta REST; reentrada durante `sendInitial`; STOP que podía conservar contexto mutable; respuestas tardías que podían limpiar una operación nueva; cambio de modo/vehículo que abortaba con el adaptador equivocado; STOP duplicado y diagnósticos que perdían la frontera de ACK.
- Corrección localizada: identidad inmutable de operación, generación y contexto de vehículo/adaptador; bloqueo de solicitudes iniciales; serialización y deduplicación de STOP por vehículo; frontera de ACK capturada inmediatamente antes del envío; historial efímero y sanitizado de ACK; descarte de respuestas obsoletas.
- Se conservan geometría, calibración, gestos, umbrales, catálogo, autenticación, armado explícito, REST/WSS, CSP, pérdida de seguimiento y separación STOP/DESARMAR. No se modificaron CONTROL, FastAPI, RDS, EC2, Caddy, CORS ni firmware.
- Regresión: `npm test` **128/128**; `verify:assets` **5/5**; `check:secrets` **OK**; sintaxis de JS/MJS **OK**; `git diff --check` **OK**. Se añadieron 9 regresiones deterministas sobre las 119 existentes.
- Chromium local con HTML y módulos reales, autenticación/REST/WSS simulados: login ficticio, panel autenticado, WSS simulado, Diagnóstico de operaciones asíncronas, DETENER visible y alineación video/Canvas. En `1280x720`, no hubo overflow y DETENER quedó dentro del viewport. No se utilizaron credenciales reales ni se enviaron comandos remotos.
- Responsividad en 1366x768, 1440x900, 1920x1080, 390x844 y 360x800: **pendiente de una nueva medición específica de esta fase**; no se declara aprobada por extrapolación. La prueba Chromium usada es emulación y no sustituye dispositivos físicos.
- La integridad actual de CONTROL/backend permanece **desconocida** desde este workspace; se conserva la evidencia histórica de contratos y pruebas previas.

### Siguiente acción exacta CV-06.3.15-B

PDF de evidencias regenerado a 5 páginas y revisado visualmente sin cortes, solapamientos ni texto ilegible. Exportación externa completada en `C:\Users\agapo\Documents\Tec\Semestre 9\IoT\Proyecto_carrito_backups\auditoria_cv0615b`, con manifiesto SHA-256 y sin credenciales/datos sensibles.

### Siguiente acción exacta CV-06.3.15-B

Ejecutar la verificación final del árbol, crear el commit local verificado y detenerse para revisión independiente. No iniciar CV-06.3.16 ni CV-07.1 sin autorización explícita.

Commit local creado con mensaje `fix: serialize controller operations and correlate early acks`; el hash final debe consultarse con `git rev-parse HEAD`. El árbol quedó limpio tras la creación; no se hicieron push ni publicaciones.
Servidor local disponible en `http://localhost:5500/`, enlazado únicamente a `127.0.0.1`; no se abrió exposición externa.

## CV-06.3.15-C — cierre de hallazgos de auditoría independiente (2026-12-02)

- Punto de partida: `4fff99aa79e3bbe6b66acbb28d5dc915f0164254`.
- Reproducción antes de corregir: fallaban H-01 (ACK incompleto aceptado), H-02 (REST aceptado marcado como confirmado sin ACK), H-04 (metadatos no enteros aceptados) y H-05 (ACK de movimiento marcado como no válido). Quedaron registradas en `tests/cv06315c.test.js`.
- Correcciones: normalización estricta y con rango, separación `messageValid`/`deviceAccepted`/`stopEligible`, STOP solo por código 0, confirmación remota únicamente por ACK correlacionado, confirmación simulada explícita, mediciones de parada y aislamiento de operación obsoleta.
- Contexto STOP conserva catálogo, vehículo, adaptador, modo y comando; cambios de sesión/generación descartan confirmaciones antiguas. Deshabilitación crítica no permite rearme por ACK tardío.
- Suite: **137/137** (**128** previas + **9** nuevas); la cobertura integrada usa `CommandController`, `RemoteCommandAdapter`, `ApiClient` y `WsClient` reales con Fetch/WebSocket locales simulados.
- Métricas simuladas observadas en una ejecución: manual sin movimiento `total=1 ms`, sin ACK `total=32 ms`, ACK temprano `total=1 ms`, ACK tardío `total=15 ms`, STOP durante inicial `intent→REST≈1.35 ms`, renovación 409 `intent→STOP≈1.36 ms`, respuesta REST≈0–2 ms. Timeout REST: observado como `REST_TIMEOUT`. No son latencias físicas ni de producción.
- Chromium local con fixture y módulos reales: login ficticio, panel autenticado, STOP manual, Diagnóstico con `REST_ACEPTADO_ACK_PENDIENTE`, 0 errores/advertencias de consola observados. No se realizó login real, no se enviaron comandos remotos ni se conectó hardware.
- Se mantienen pendientes la cámara/vehículo físicos, WSS/REST de producción, FPS y cualquier confirmación de movimiento físico. La integridad actual de CONTROL/backend sigue **desconocida** desde este workspace.

### Siguiente acción exacta CV-06.3.15-C

Ejecutar verificaciones finales, actualizar PDF y exportación externa en `C:\Users\agapo\Documents\Tec\Semestre 9\IoT\Proyecto_carrito_backups\auditoria_cv0615c`, crear un commit local y detenerse. No iniciar CV-06.3.16 ni CV-07.1.
Chromium final: fixture real con auth/REST/WSS simulados, STOP manual y Diagnóstico visibles; `1280x720`, `scrollWidth=clientWidth=1280`, `scrollHeight=clientHeight=720`, Canvas/video alineados, DETENER visible, IDs duplicados ausentes y consola sin errores/advertencias.

### Cierre verificado CV-06.3.15-C

- Verificaciones finales: `npm test` **137/137**, `verify:assets` **5/5**, `check:secrets` **OK**, sintaxis JS/MJS **OK** y `git diff --check` sin errores.
- PDF final regenerado: `docs/evidencias/IoT_Vision_Lab_Evidencias.pdf`, 6 páginas.
- Exportación final creada en `C:\Users\agapo\Documents\Tec\Semestre 9\IoT\Proyecto_carrito_backups\auditoria_cv0615c`; 65 archivos, manifiesto con 64 hashes SHA-256 y 0 discrepancias.
- Commit local: `6683774bd2e135dbf57f769a72b2dd6b5519b0bb` (`fix: close independent audit findings`); árbol limpio y sin push/publicación.
- Servidor local: `http://localhost:5500/`, enlazado únicamente a `127.0.0.1`.
- Físico/producción sigue pendiente y no aprobado: autenticación real, REST/WSS de producción, vehículo, hardware, FPS físicos y movimiento físico. CONTROL/backend continúan clasificados como **desconocidos** desde este workspace.

### Siguiente acción exacta

Esperar autorización explícita. No iniciar CV-06.3.16 ni CV-07.1.

## CV-06.3.15-D — cierre puntual de condiciones de carrera (2026-12-02)

- Punto de partida autorizado: `32eee32cd8021e74ad73b3a1993089f4fb1bf6c1`.
- Contrato local revisado: `device_ready`/`handshake_ack` establecen `sesion`; `estado_ack` usa sesión y secuencia. Las fuentes backend/firmware no pertenecen a este workspace y no se modificaron.
- Reproducción antes de corregir: la nueva suite D tenía **9/20 fallos**: ACK tardío podía rehabilitar tras inferencia congelada; esperas y ACK históricos de sesión anterior seguían elegibles; el controlador no invalidaba el contexto al cambiar sesión.
- D-01 corregido: `onSupervisionTick()` incluye `pendingStop` y usa `abortAll()` para incrementar generación antes de deshabilitar. El ACK posterior puede conservar diagnóstico, pero queda `ACK_VALIDO_CONTEXTO_OBSOLETO` y no rearma.
- D-02 corregido: `WsClient` mantiene `deviceSessionGeneration`, invalida waiters al cambiar sesión, marca historial anterior como no elegible y notifica `onSessionChange`. La misma sesión repetida es idempotente. El controlador cancela renovaciones/operaciones y exige habilitación explícita posterior.
- D-03/D-04: métricas separadas en `lastStopCompleted` y 21 regresiones integradas con módulos reales; Fetch, WebSocket y temporizadores son los únicos servicios simulados.
- Métricas observadas en fixture: timeout inicial 14.4 ms y renovación 15.0 ms con arneses de 8 ms; 409 en 0.24 ms; respuesta cercana a timeout 30.3 ms con arnés de 30 ms; fetch cancelado 15.9 ms; STOP sin ACK total 30 ms; ACK temprano 1 ms; ACK tardío 15 ms. Son mediciones locales del arnés, no producción.
- Límites reales conservados: REST `8000 ms`; ventana de autorización del dispositivo `1500 ms`. No se derivan garantías físicas desde esos valores.
- Chromium local: fixture real, autenticación/REST/WSS simulados, viewport `1280x720`, `scrollWidth=clientWidth=1280`, `scrollHeight=clientHeight=720`, video `747.25×419.74`, Canvas `746.20×419.74`, DETENER dentro del viewport, IDs duplicados ausentes y 0 errores/advertencias observados.

### Siguiente acción exacta CV-06.3.15-D

Ejecutar verificaciones finales, regenerar PDF, crear exportación y ZIP con manifiesto, crear commit local y detenerse. No iniciar CV-06.3.16, CV-07.1 ni pruebas físicas.

### Cierre técnico CV-06.3.15-D

- Verificaciones realizadas: `npm test` **158/158**, `verify:assets` **5/5**, `check:secrets` **OK**, sintaxis JS/MJS **OK**, `git diff --check` sin errores y PDF regenerado a 6 páginas con revisión visual de la última página.
- Chromium local simulado validó HTML/módulos reales, login ficticio, panel, STOP, DOM único, `1280×720` sin overflow, video/Canvas alineados y consola/CSP sin errores observados.
- Commit de implementación: `043049b5291af74a1362b6ab6eafaa40ebb09295` (`fix: close residual controller race conditions`).
- La exportación final y `auditoria_cv0615d.zip` fueron creados en `C:\Users\agapo\Documents\Tec\Semestre 9\IoT\Proyecto_carrito_backups`, con hashes y tamaños pendientes de comprobación final en esta sesión. No incluyen credenciales, JWT, refresh tokens, device tokens ni tokens opacos reales.
- La integridad de CONTROL/backend/firmware permanece **desconocida** desde este workspace. Producción, hardware, FPS físicos y movimiento físico siguen pendientes y no aprobados.

### Siguiente acción exacta

Comprobar la exportación/ZIP final, registrar el último commit local de continuidad y detenerse. No iniciar CV-06.3.16, CV-07.1 ni pruebas físicas.

## CV-07.2-B — demostración remota JWT/WSS (2026-12-02)

- Autorización recibida para editar localmente `Proyecto_carrito/python-apis` e `IoT_Vision_Lab`, ejecutar pruebas aisladas y crear commits locales separados. Push, despliegue, RDS de producción, hardware, firmware y comandos reales siguen prohibidos.
- Implementado backend local: `POST /vehiculos/{id_vehiculo}/demo-remota/comando`, autorización por vehículo, catálogo autorizado, bloqueo de códigos 7/11, límite de publicación, rechazo si hay hardware y publicación exclusivamente a clientes WSS JWT. No se escribe RDS, no se crea ACK y no se transmite al ESP8266.
- Implementado frontend local: modo explícito `DEMO_REMOTA`, adapter REST, evento WSS, requisitos de calibración/catálogo/RDS/WSS y bloqueo automático si aparece hardware. El transporte físico y la simulación local se conservan.
- Pruebas observadas: frontend **164/164**; backend aislado **6/6**; backend completo **166 aprobadas, 43 omitidas, 2 advertencias**. No son pruebas autenticadas de producción.
- Diagnóstico 1006 documentado: cierre sintético local; quedan por correlacionar handshake HTTP 101, TLS, proxy/Caddy, ruta, JWT y logs cuando exista autorización de validación remota.
- Sin login real, escritura RDS, hardware, firmware, comandos remotos, push o despliegue. Commit backend local: `27443362459bdce459515fea5c06139916b56fd4`; Vision Lab queda en el commit local actual de `HEAD`.

### Siguiente acción exacta CV-07.2-B

Verificación y commits locales completados. Detenerse antes de cualquier despliegue o push y esperar autorización explícita para validar WSS/REST remoto.

## Continuidad — verificación local (2026-12-03)

- Se recibió una solicitud etiquetada CV-06.1 cuyo contenido ya fue cerrado históricamente en este repositorio. El HEAD vigente es `c66d9231df79f743d85f7246b2b76ca78a7a8d8a` (CV-07.2-B); **no se rehicieron ni revirtieron** fases posteriores.
- Árbol Git limpio antes y después de la verificación; sin push, publicación ni cambios externos.
- `npm test`: **164/164** aprobadas. `npm run verify:assets`: **5/5**. `npm run check:secrets`: **OK**. `curl -I http://localhost:5500/`: **200**.
- El puerto `127.0.0.1:5500` ya estaba escuchando (PID 7304); no se terminó ni se duplicó ese servidor. Un intento posterior de iniciar otra instancia terminó con `EADDRINUSE`/salida 1; la URL válida sigue siendo `http://localhost:5500/`.
- El modelo de herramientas de este entorno ya no incluye navegador integrado: **no se pueden ejecutar ni observar pruebas de cámara/gestos desde el agente**. Solo se puede guiar al usuario y registrar sus confirmaciones explícitas.
- La interfaz actual exige sesión JWT válida antes de mostrar `#app-shell` (CV-06.3.2). El agente **no realiza login**: el usuario debe autenticarse manualmente en su Chrome/Edge. Las pruebas físicas quedan pendientes hasta su confirmación.
- Consultas públicas de solo lectura realizadas previamente en esta sesión: DNS A `3.223.103.55`, TCP/443 abierto, TLS handshake correcto, `GET /health` 200 (`status ok`, `version 2.1.0`), `GET /health/db` 200 (`rds connected`, `database mysql`) y `GET /openapi.json` 200 (`openapi 3.1.0`, `version 2.1.0`). No se iniciaron sesiones autenticadas ni se enviaron comandos.
- Preflight `OPTIONS /health`: `http://localhost:5500` → 200 con `Access-Control-Allow-Origin` exacto; `http://127.0.0.1:4173` y un dominio Vercel de ejemplo → 400 `Disallowed CORS origin`. No se modificó CORS ni infraestructura.

### Siguiente acción

Entregar `http://localhost:5500/`, guiar al usuario en login manual y cámara, y detenerse ante cada prueba que requiera confirmación. No publicar, hacer push, iniciar CV-07.1 ni ejecutar comandos reales.
