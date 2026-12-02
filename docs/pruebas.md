# Pruebas

## 1. Unitarias automatizadas (ejecutadas)

Comando: `npm test` → `node --test tests/*.test.js`.
**Resultado observado en CV-06.3: 93 pruebas, 93 aprobadas, 0 fallidas** (ver `docs/evidencias/resultados-pruebas.md`). La evidencia histórica CV-06.1–CV-06.2.9 se conserva por separado.

| Archivo | Cobertura |
|---|---|
| `geometry.test.js` | distancias, vectores, ángulos, normalización, palma, dedos, ángulos articulares, métricas normalizadas del pulgar recogido, extensión natural, puño, profundidad histórica, datos inválidos, división por cero, escala/traslación |
| `calibration.test.js` | defaults, umbrales inconsistentes, zona muerta, histéresis, captura, persistencia numérica |
| `gesture-engine.test.js` | 12 gestos habilitados, tres intentos sintéticos por gesto, pulgar lateral ergonómico, diagonales, complemento 3D de oclusión dorsal para 2/10, borde de separación cercana a 0.58/0.72, banda `DORSO_OBLICUO` exclusiva para RIGHT/10, dirección global vertical frente a local exterior, evidencia 2D/3D combinada por dedo, puño apoyado dorsal, pulgar derecho vertical 12/13, prioridad de puño ambiguo sobre 8/12/13, separación de zonas y rechazo de palmas obsoletas, palma natural, escalado, rotación, normal lateral cruda/corregida, 2/4/9/10, 1/8/12/13, neutral/ausencia, puño, ambigüedad, lateralidad, conflicto, Spider-Man 11 local y código 7 |
| `command-controller.test.js` | desarmado inicial, estabilidad 250 ms con una o dos manos, único movimiento, STOP prioritario/deduplicado, renovaciones secuenciales, respuestas tardías, cambio de dirección, pérdida, supervisión, errores, cámara, modo diagnóstico, dispositivo |
| `api-client.test.js` | validadores, payload exacto, POST/Bearer, 401/403/404/409/422/429/5xx, redacción, timeout, adaptador remoto |
| `auth-session.test.js` | login/profile simulado, renovación automática, concurrencia, respuestas tardías, expiración y limpieza |
| `authorization.test.js` | veredictos simulados ADMIN/USUARIO, estados 401/403/409, hardware conectado y requisitos del control real |
| `ws-client.test.js` | URL, eventos válidos, filtros, 4401/4403/4409, backoff, obsoletos |
| `integration.test.js` | flujo local completo, catálogo simulado, conflictos |

## 2. Funcionales en navegador

**Estado: parcialmente verificado con participación del usuario** (sin autenticación real ni autorización de escrituras en producción).

Procedimiento guiado:

1. Abrir `http://127.0.0.1:4173/` y confirmar modo «Simulación local», cámara apagada.
2. Conceder permiso de cámara; repetir inicio/cierre 3 veces y comprobar que no hay tracks vivos ni errores.
3. Mostrar una mano: verificar 21 landmarks y etiqueta correcta. Mostrar dos: 42 landmarks, izquierda/derecha anatómicas. **Confirmado por el usuario para una y dos manos.**
4. Verificar vista espejo en el canvas sin invertir la interpretación. **Confirmado por el usuario junto con la alineación Canvas/video.**
5. Calibrar automáticamente con ambas manos o capturar una mano visible mediante «Calibrar»; cambiar un parámetro y comprobar que se desarma. **La calibración automática ya fue confirmada por el usuario.**
6. Ejecutar cada gesto de `tabla-gestos.md` tres veces; revisar gesto, código, mano y consola. Los nuevos resultados físicos siguen pendientes hasta confirmación del usuario.
7. Activar opcionalmente el diagnóstico CV y comprobar que solo muestra métricas efímeras, con el control desarmado.
8. Probar teclado: Tab, foco visible, Escape = STOP; móvil 360 px sin desbordamiento horizontal.
9. Comprobar en DevTools que no hay peticiones de video/imágenes ni errores JS.

**No se declaran aprobadas** pruebas físicas de gestos, calibración, rendimiento o permisos que no se realizaron y confirmaron explícitamente.

### Registro CV-06.1 — 2026-12-01

- Video de cámara visible: confirmado por el usuario.
- Detección de una y dos manos: confirmada por el usuario.
- 42 landmarks, lateralidad, vista espejo y alineación: confirmados por el usuario.
- Calibración automática: confirmada por el usuario.
- Gestos físicos de la tabla CV-06.2.1, pérdida de seguimiento, foco, cierre, responsividad y FPS: pendientes.
- CV-06.2.2: la corrección de palma abierta está verificada sintéticamente; AVANZAR real pendiente de confirmación del usuario.
- CV-06.2.3: la corrección de orientación lateral 2/4/9/10 y el temporizador de una mano fueron verificadas sintética y físicamente por el usuario.
- CV-06.2.4: las posturas ergonómicas 2/4/9/10, diagonales, orientación `CAMARA`/`DORSO` y rechazo de las posturas antiguas están verificadas sintéticamente; validación física pendiente.
- CV-06.2.5: la evidencia 3D por dedo rescata la flexión dorsal con proyección 2D ocluida y rechaza una mano dorsal completamente abierta; la dirección exterior usa coordenadas locales. La validación física de 2/10 permanece pendiente.
- CV-06.2.6: 12/13 se verifican sintéticamente con pulgar derecho arriba/abajo, inclinación moderada, cuatro dedos flexionados, zonas no solapadas, ambigüedad, puño, 8, 9, 10 y rechazo de las antiguas palmas techo/suelo; el usuario confirmó 12/13 con cámara real.
- CV-06.2.7: puños frontales/inclinados, pulgar recogido o apoyado, ambigüedad, 8/12/13 extendidos, candidatos pendientes, puño junto a otro comando y pérdida de seguimiento se verifican sintéticamente; validación física del ajuste pendiente.
- CV-06.2.8: 2/10 se verifican sintéticamente con separaciones cercanas a 0.72, evidencia combinada por dedo, diagonales, orientación dorsal, puños apoyados/dorsales, conflictos 2/8 y 10/12 y conservación de 8/12/13; validación física de 2/10 pendiente.
- CV-06.2.9: RIGHT/10 se verifica sintéticamente con orientación oblicua discreta `ABAJO`, similitud negativa, dirección global `ARRIBA` frente a local exterior, separación cercana a 0.58, flexión 3D insuficiente, 12/13, palma abierta, puño y transición a DETENER; 2, 4, 8, 9, 12 y 13 permanecen sin regresión.

## 3. Preparación REST/WSS y control real

**Estado: preparado localmente; no ejecutado contra producción** (sin login del agente, comandos remotos ni conexión de hardware).

Orden previsto:

1. Adaptadores simulados (ya cubiertos por unitarias).
2. Entorno local autorizado de CONTROL si está disponible, sin crear backend ni BD.
3. Primera prueba supervisada **solo con autorización expresa del usuario**: ESP8266 conectado al vehículo seleccionado, sin otros controladores ni demos, aceptación de efectos sobre historial/auditoría.
4. Abrir sesión WSS del laboratorio + cliente independiente (Postman/extensiones) con autenticación legítima.
5. Registrar por comando: código, `id_comando` real, gesto, hora, solicitud, HTTP, respuesta sanitizada, `entregado`, evento, correlación y estado final. **Sin credenciales en evidencias.**

Si el dispositivo está desconectado y no se publica un evento esperado, clasificar como «limitado por contrato», no inventarlo ni alterar el backend.

### CV-06.3 — integración preparada

- El modo A no usa red; el modo B solo diagnostica; el modo C es control real supervisado.
- El modo C exige que el WSS informe el dispositivo conectado y que el usuario lo confirme explícitamente.
- Una caída de WSS o del dispositivo desarma, cancela renovaciones y solicita DETENER por el canal disponible; nunca rearma ni reproduce movimientos al reconectar.
- `/health`, `/health/db` y `/openapi.json` se intentaron consultar públicamente desde este entorno; la resolución DNS del host remoto no estuvo disponible. Esa consulta no se contabiliza como validación autenticada.
- La primera prueba real queda pendiente del login y la acción del usuario; no debe marcarse aprobada por las pruebas simuladas.

## 4. Rendimiento

Ver `docs/rendimiento.md`. Mediciones reales de cámara/inferencia pendientes; estimaciones marcadas como tales.

## 5. Matriz de trazabilidad

| Requisito | Prueba | Estado |
|---|---|---|
| Modo local por defecto | integración + UI | Verificado código / pendiente navegador |
| Armado explícito | `command-controller.test.js` | Verificado |
| ESTABLE 250 ms | `command-controller.test.js` | Verificado con reloj simulado |
| STOP prioritario | 3 archivos de pruebas | Verificado |
| Sin ráfagas | `command-controller.test.js` | Verificado |
| Renovación secuencial | `command-controller.test.js` | Verificado |
| Sin reproducción tras reconexión | `ws-client.test.js` | Verificado |
| Catálogo sin IDs hardcodeados | `integration.test.js` | Verificado |
| REST contrato real | `api-client.test.js` | Verificado contra código; **no en vivo** |
| WSS contrato real | `ws-client.test.js` | Verificado contra código; **no en vivo** |
| Cámara/lateralidad real | procedimiento guiado | Parcial: cámara, 42 landmarks, lateralidad, espejo, alineación, calibración, 2/4/8/9/12/13 confirmados; código 10, responsividad, foco, cierre, seguimiento y FPS pendientes |
| Roles y autorización remota | `authorization.test.js` + backend documentado | Simulado; no en vivo |
| Renovación automática JWT | `auth-session.test.js` | Verificado con adaptador simulado |
| Compatibilidad GitHub Pages | rutas relativas + `.nojekyll` | Verificado por inspección; no publicado |
| CORS remoto | auditoría | Bloqueado |
| GitHub/Vercel | `despliegue.md` | Pendiente de autorización |

## Registro CV-06.3.2 — 2026-12-01

### Automatizadas

- `npm test`: **96/96 aprobadas, 0 fallidas**. Se conservaron las regresiones CV-06.2/CV-06.3 y se añadieron dos comprobaciones estáticas de pantalla inicial protegida, selección autorizada y ausencia de catálogo global en el flujo de interfaz.
- `npm run verify:assets`: **5/5 recursos verificados**.
- `npm run check:secrets`: **sin patrones de secretos**.
- `node --check assets/js/app.js assets/js/ui.js assets/js/api-client.js assets/js/ws-client.js`: correcto; `git diff --check`: correcto.

### Verificación local de interfaz

- `http://127.0.0.1:4173/` recargado en navegador local: observada únicamente la pantalla de login; `#app-shell` permaneció oculto.
- El botón Mostrar/Ocultar contraseña respondió y cambió su estado accesible; no se introdujeron credenciales ni se envió el formulario.
- Se verificó visualmente que la implementación no inicia cámara, MediaPipe, API protegida ni WSS antes de una sesión válida. Esta comprobación es de código/DOM, no una autenticación real.
- Responsividad en 360/390/768/1024 px y escritorio: **pendiente de verificación completa**; no se marcan como aprobadas pruebas físicas ni de dispositivo real.

### Cambios funcionales cubiertos

- Login obligatorio con estados de carga, errores 401/403/red, Enter y prevención de doble envío.
- Carga de `GET /me/vehiculos`, selector dinámico y catálogo por vehículo autorizado.
- Invalidación al cambiar vehículo, logout o expiración; simulación local separada y armado siempre explícito.
- Panel técnico avanzado y diálogo compacto de confirmación de control real.

## Registro CV-06.3.6 — regresión DOM y autenticación

- Causa: el rediseño eliminó `id="valor-calibracion"`, requerido por el constructor de `LabUI`. La excepción abortaba `app.js` antes de instalar el `submit` de login; por eso aparecía el bloqueo CSP de `form-action 'none'`.
- Corrección: se restauró el indicador visible de calibración en el resumen de Control. No se cambiaron autenticación, contratos REST/WSS, motor CV, geometría ni umbrales.
- Auditoría: 104 IDs HTML únicos; todas las referencias estáticas `el()`/`getElementById()` de `ui.js` y `app.js` existen. Se agregaron fixtures de navegador que cargan HTML y módulos reales.
- Navegador Chromium local con REST/WSS simulado: login incorrecto, login correcto mediante Enter, vehículo autorizado, WSS simulado, diálogos Gestos/Ajustes, logout y retorno a login: **observados correctamente**. No se observaron errores de consola ni violaciones CSP.
- `npm test`: **99/99 aprobadas**; `npm run verify:assets`: **5/5**; `npm run check:secrets`: **OK**; `node --check`: **OK**; `git diff --check`: **OK**.
- Responsividad: vista autenticada simulada observada en 1280×720. Los cinco tamaños solicitados no se marcan aprobados porque el navegador embebido usado no permitió fijar viewport dimensional de forma fiable.

## Registro CV-06.3.4 — 2026-12-01

### Interfaz y transporte

- La pantalla principal se reorganizó en cámara/panel de control 70/30; herramientas secundarias están en diálogos `Gestos`, `Historial`, `Ajustes` y `Diagnóstico`.
- DETENER queda en el panel principal y sticky en móvil. Abrir una herramienta desarma y detiene una ejecución activa antes de abrir el diálogo.
- La interfaz distingue `SIMULADO · sin REST`, respuesta REST `HTTP 201`, estado de entrega, evento WSS y ACK. Ninguno se presenta como movimiento físico.
- El caso observado `entregado:true` + `renovable:false` corresponde al `SimulationAdapter` cuando el modo es local: el evento lleva `simulated:true`, origen `SIMULADO` y la renovación no se habilita por modo. El adaptador remoto solo usa el identificador opaco emitido por el servidor y renueva cuando existe.
- Las etiquetas 9/10 fueron corregidas solo en la tabla descriptiva.

### Evidencia visual

- Login verificado en navegador local en `1366×768` y `390×844`, sin introducir credenciales.
- Vista autenticada, medidas `scrollHeight/clientHeight` y capturas completas en 1440×900, 1920×1080 y 360×800: **pendientes de sesión manual del usuario**.
- No se declara completado el criterio de ausencia de scroll principal hasta medir la vista autenticada.

## Registro CV-06.3.7 — ajuste del panel y medición responsive

- La barra `.control-actions-bar` quedó fuera del workspace/panel derecho desplazable. Armar, Desarmar y DETENER permanecen visibles; en móvil la barra es sticky.
- La vista principal conserva calibración, gesto, código, entrega resumida, modo y estado. Los detalles de candidato, solicitado, REST/WSS, entrega ampliada y ACK se verificaron dentro de Diagnóstico.
- Chromium con `getBoundingClientRect()` confirmó en 1366×768, 1440×900, 1920×1080, 390×844 y 360×800 que los tres botones permanecen dentro del viewport, no existe overflow horizontal y el panel derecho reporta `overflow: visible` sin scroll interno.
- Chromium simulado: **0 errores** de consola y **0 violaciones CSP**. Se conservaron las **99/99** pruebas existentes.

## Registro CV-06.3.8 — maximización del área de cámara

```text
npm test              -> 99/99 aprobadas, 0 fallidas
npm run verify:assets -> OK, 5/5 hashes correctos
npm run check:secrets -> OK, sin patrones de secretos
node --check          -> OK, 39 archivos
git diff --check      -> OK
```

Se corrigió la distribución visual sin tocar captura, MediaPipe, geometría, calibración, umbrales, autenticación ni transporte. El escenario usa `object-fit: contain`, mantiene `video` y `canvas` alineados y ajusta su relación de aspecto al `loadedmetadata` de la fuente; el fixture no usa cámara ni landmarks reales.

| Viewport | Video antes (px) | Video después (px) | Relación final | Altura | Superficie |
|---|---:|---:|---:|---:|---:|
| 1366×768 | 890.47×382.72 | 906.58×509.36 | 16:9 | +33.1% | +35.5% |
| 1440×900 | 940.94×513.12 | 958.39×538.50 | 16:9 | +4.9% | +6.9% |
| 1920×1080 | 1276.94×693.12 | 1294.39×727.50 | 16:9 | +5.0% | +6.4% |
| 390×844 | 327.21×245.07 | 336.81×252.27 | 4:3 | +2.9% | +6.0% |
| 360×800 | 297.21×222.57 | 306.81×229.77 | 4:3 | +3.2% | +6.6% |

Chromium con HTML y módulos reales, sesión simulada local y respuestas REST/WSS simuladas confirmó en los cinco tamaños: video y Canvas comparten el rectángulo de contenido, los tres controles permanecen visibles, `scrollWidth` no supera el viewport y los escritorios no tienen scroll vertical (`scrollHeight === viewport`). En móvil se conserva el desplazamiento vertical permitido y DETENER sigue accesible. El único evento CSP observado provino del overlay externo de inspección del navegador; el mock lo excluye por su ID y no se observaron errores/CSP de la aplicación. Esta emulación no sustituye una prueba en dispositivo físico.

## Registro CV-06.3.9 — proporción nativa y pantalla completa

`app.js` calcula la relación real de `videoWidth/videoHeight` después de `loadedmetadata`, limita el escenario por ancho y alto disponible y reposiciona el Canvas sobre el rectángulo visible de `contain`. Se añadió un único botón de pantalla completa y una barra inferior reutilizable; la transición detiene y desarma explícitamente, y la salida no rearma ni reanuda.

| Fuente sintética / viewport | Video observado | Escenario | Resultado |
|---|---:|---:|---|
| 16:9 / 1366×768 | 832.6×467.7 | 833.9×469.1 | alineado, sin solapamiento |
| 16:9 / 1440×900 | 958.4×538.8 | 959.7×540.1 | alineado, sin solapamiento |
| 16:9 / 1920×1080 | 1294.4×727.8 | 1295.7×729.1 | alineado, sin solapamiento |
| 16:9 / 390×844 | 336.8×188.9 | 338.1×190.2 | scroll móvil permitido, DETENER accesible |
| 16:9 / 360×800 | 306.8×172.0 | 308.1×173.3 | scroll móvil permitido, DETENER accesible |
| 4:3 / 1366×768 | 624.1×467.7 | 625.4×469.1 | relación nativa conservada |
| 4:3 / 390×844 | 336.8×252.3 | 338.1×253.6 | relación nativa conservada |
| 4:3 / 360×800 | 306.8×229.8 | 308.1×231.1 | relación nativa conservada |

La barra expandida medida en 1366×768 ocupó `1366×65`; el escenario ocupó `1366×703`, el botón DETENER fue alcanzable por `elementFromPoint()` y quedó en la barra expandida. Al salir, el mismo botón volvió a `.control-actions`; no se duplicaron IDs. Se comprobaron dinámicamente los tamaños solicitados y no hubo solapamiento escenario/toolbar ni readouts/acciones. La sesión simulada registró 0 errores de consola y 0 violaciones CSP de la aplicación.

La entrada nativa usa Fullscreen API cuando está disponible y el fixture valida el fallback expandido local; estas son pruebas Chromium con video sintético, no validación de cámara física, permisos, FPS de inferencia, gestos reales ni dispositivos reales.

## Registro CV-06.3.10 — conexión automática y control real simplificado

### Causa del bloqueo

El modo `REMOTE_COMMANDS` permanecía deshabilitado por tres casillas (`chk-c-esp`, `chk-c-efectos`, `chk-c-aislado`), el botón `Solicitar control real`, un diálogo de confirmación y la función `canUseRemoteCommands`, que además exigía calibración para abrir el transporte. La selección del vehículo cargaba el catálogo remoto, pero no cambiaba el modo desde la simulación local. También se detectó que el motivo de armado no se refrescaba después de terminar el chequeo asíncrono de API/RDS.

### Cambios verificados

- Login → `/me/vehiculos` → primer vehículo autorizado → catálogo real del vehículo → modo `REMOTE_COMMANDS` → WSS autenticado, sin acción manual adicional.
- La conexión y el transporte no dependen de calibración. El botón Armar control conserva acción explícita y exige catálogo, autorización, API, RDS, WSS, ESP8266 y calibración válida.
- Simulación local queda como elección explícita desde Ajustes; un fallo del catálogo no activa simulación silenciosamente.
- Se eliminó la UI de confirmaciones redundantes y sus controladores; no se eliminaron compuertas de seguridad del controlador.
- DETENER estando desarmado envía el código 0 por REST simulado cuando hay sesión, vehículo y catálogo; el ACK WSS se conserva aunque llegue antes que la respuesta REST.
- Cambio de vehículo, pérdida de WSS/ESP8266, sesión, cámara, visibilidad, conflictos y seguimiento mantienen desarme, cancelación de renovaciones y descarte de respuestas obsoletas.

### Validación Chromium

Con el HTML y módulos reales, autenticación REST/WSS simulada y video sintético, se observó: modo real predeterminado, vehículo `1`, API `Disponible`, RDS `Conectado`, WSS `Autenticado`, ESP8266 `Conectado`, cámara apagada y motivo de armado `falta calibración de ambas manos`. No hubo errores de consola. DETENER produjo `HTTP 201`, `entregado=true`, `ACK_RECIBIDO` y dejó el estado `DESARMADO`; la interfaz mantiene la nota de que esto no prueba movimiento físico. La simulación local se activó y desactivó solo mediante selección explícita.

Las medidas responsive y la proporción nativa de cámara conservan la evidencia de CV-06.3.9; esta fase no modificó geometría, umbrales, captura, MediaPipe ni diseño visual aprobado. La validación sigue siendo emulada: no aprueba login real, ESP8266 físico, API/WSS de producción, gestos físicos ni movimiento de la excavadora.

## Registro CV-06.3.11 — control gestual continuo y separación STOP/DESARMAR

La causa confirmada fue que `sendStopInternal()` desarmaba siempre y que las transiciones normales llamaban a `disarm()` adicionalmente. La corrección conserva `ARMED` después de un STOP seguro y reserva `DISARMED` para Desarmar, fallos de transporte/ACK e interrupciones reales.

Se añadieron regresiones para comandos consecutivos sin rearmar, ausencia normal de manos seguida de nuevo gesto, fallo de STOP, ACK de STOP ausente y `waitForAck()` WSS con filtro de vehículo/comando, timeout y cierre. Las pruebas anteriores cubren estabilidad, renovaciones, respuestas tardías, conflictos, pérdida de seguimiento, cámara/inferencia detenida, reconexión, catálogo, simulación y rutas de seguridad.

```text
npm test              -> 107/107 aprobadas, 0 fallidas
npm run verify:assets -> OK, 5/5 hashes correctos
npm run check:secrets -> OK, sin patrones de secretos
node --check          -> OK
```

Chromium cargó el HTML y módulos reales con autenticación, REST, WSS, catálogo, dispositivo y ACK simulados en localhost. Se verificó login simulado, modo real, WSS conectado, botón DETENER visible, `ACK_RECIBIDO` y estado seguro al detener estando desarmado. La consola de la aplicación no registró errores y no se observaron violaciones CSP de la aplicación. La continuidad física real, FPS y hardware permanecen pendientes; las confirmaciones históricas del usuario se conservan separadas y no se vuelven a marcar como pruebas nuevas.

## Registro CV-06.3.12 — armado automático después de calibrar

La calibración válida habilita automáticamente el control una sola vez cuando se cumplen los requisitos existentes. La postura usada para calibrar no puede iniciar un movimiento: primero se exige neutral o ausencia de manos y después un gesto nuevo estable durante 250 ms.

La interfaz ahora distingue `Habilitar control`, `Deshabilitar control`, `CONTROL HABILITADO`, `ARMADO — Ejecutando comando`, `Control deshabilitado` y `Control bloqueado — motivo`. STOP gestual conserva el control habilitado; DETENER manual y Deshabilitar control detienen y permanecen deshabilitados hasta acción explícita.

Regresiones añadidas:

- autoarmado posterior a calibración y ausencia de movimiento antes de neutral;
- rechazo de la postura de calibración y exigencia de gesto nuevo;
- deshabilitación persistente, DETENER manual y rehabilitación explícita;
- cierre de sesión con eliminación de calibración y conservación de las protecciones críticas.

Resultado: **110/110** pruebas automatizadas, assets **5/5**, secretos **OK**, sintaxis y `git diff --check` correctos. Chromium con HTML/módulos reales y servicios simulados comprobó login, bloqueo antes de calibrar, controles contextuales, DETENER manual en estado desarmado, logout y limpieza de calibración; consola y CSP de la aplicación: 0 errores/violaciones observados.

El autoarmado y la continuidad física con cámara/vehículo reales quedan pendientes de confirmación manual; no se presentan como aprobados por la emulación.

## Registro CV-06.3.13 — diagnóstico y corrección del desarmado involuntario

### Auditoría de rutas

| Ruta | Origen | Resultado de seguridad |
|---|---|---|
| `onInterpretation()` → `cancelActive()` | cambio de gesto, neutral o pérdida normal | cancela renovación, STOP gestual y conserva `ARMED` si REST/ACK son seguros |
| `onInterpretation()` → `immediateStop()` | puño, conflicto, ambigüedad o STOP | STOP inmediato; conserva `ARMED` solo si la parada es segura |
| `onSupervisionTick()` | ausencia observada >200 ms | STOP gestual y conserva habilitación; congelación >1000 ms desarma |
| `abortAll()` | cámara, foco, sesión, WSS, vehículo, catálogo o fallo crítico | desarma persistentemente y solicita STOP si existía trabajo |
| `disable()`/`manualStop()` | acción explícita | desarma persistentemente; no rearma automáticamente |

La falla reproducible era la exclusión de solicitudes del adaptador remoto: una renovación concurrente impedía enviar STOP. Además, el watchdog no distinguía inferencia lenta de ausencia reportada. Se corrigieron ambos puntos sin cambiar los umbrales `stableMs=250` y `trackingLostMs=200`.

### Contratos REST/WSS y regresiones

- `RemoteCommandAdapter.sendStop()` espera la renovación en vuelo; una cancelación 409 de renovación no omite el POST de código 0. Un fallo del POST STOP sigue siendo crítico.
- `WsClient.waitForAck()` filtra vehículo, comando, frontera temporal `afterAt` y cursor monotónico local; ACK anterior, duplicado o fuera de orden no confirma la parada nueva. El backend histórico no ofrece un correlador inequívoco REST↔WSS; no se inventó uno.
- `CommandController` registra hora ISO, estados, motivo, origen, código, tipo de STOP, REST/WSS, entrega, ACK, correlación local, edad de fotograma e FPS. Diagnóstico conserva el último desarmado y copia solo texto sanitizado.
- Regresiones nuevas: renovación + STOP con 409, ACK anterior a nueva parada, inferencia lenta de ~3.6 FPS, y registro sanitizado de deshabilitación. Resultado actual: **114/114**.

### Chromium local

El fixture cargó el HTML y módulos reales en `http://127.0.0.1:4173/tests/browser-fixture.html?cv639`, con login ficticio y REST/WSS simulados. Se verificaron panel autenticado, WSS simulado, diálogo Diagnóstico, IDs únicos de la instrumentación, botón de copia sanitizada y DETENER visible. Medición del viewport del fixture: `scrollWidth=604`, `clientWidth=604`, sin overflow horizontal; consola de aplicación: 0 errores y 0 rechazos no controlados; CSP de aplicación: 0 violaciones.

La prueba es emulada: no valida cámara física, rendimiento real, ACK físico, ESP8266 ni continuidad con el vehículo. La única evidencia disponible del backend/firmware es histórica y estática en `docs/contratos-api.md` y `docs/contratos-wss.md`; no hay fuentes de CONTROL/firmware en este workspace.

## Registro CV-06.3.14 — correlación del ACK real de DETENER

La reproducción previa con el payload histórico anidado confirmó que el cliente recibía `estado_ack` pero no resolvía `waitForAck()`, porque buscaba únicamente `id_comando` top-level. La corrección normaliza tipos y campos anidados; el código 0 se compara con `commandCode`, mientras el `id_comando` REST permanece opaco y no se inventa dentro del ACK.

| Caso | Fixture local | Resultado |
|---|---|---|
| AVANZAR → STOP | sesión 2, secuencia 34, código 0, `ACEPTADO` | ACK correlacionado; conserva `ARMED` |
| RETROCEDER → STOP | sesión 2, secuencia 41, código 0, `ACEPTADO` | ACK correlacionado; conserva `ARMED` |
| GIRAR_DERECHA → STOP | sesión 2, secuencia 46, código 0, `ACEPTADO` | ACK correlacionado; conserva `ARMED` |
| ACK anterior/duplicado | secuencia no posterior a la frontera | rechazado; vence de forma segura |
| Otra sesión/código/validez | sesión 3, código 1 o `valido=false` | rechazado |

Regresión total: **119/119**. Los fixtures verifican también el siguiente gesto después de un ACK aceptado y rechazan registros, sesiones o secuencias ausentes. No se valida aquí WSS/REST de producción, ACK físico, hardware ni ejecución física; el navegador y los servicios usados para pruebas siguen siendo locales y simulados.

### Cierre técnico

La suite completa terminó en **119/119**; recursos **5/5**, secretos **OK**, sintaxis **31/31** y `git diff --check` correctos. El PDF de evidencias quedó en 5 páginas y fue revisado visualmente. Chromium local en `127.0.0.1:5500` cargó el HTML real con login ficticio, sin IDs duplicados, sin overflow horizontal y con los tres controles de seguridad visibles; no se observaron errores ni advertencias de consola. La validación física y autenticada de producción permanece pendiente.

## CV-06.3.15-B — concurrencia y controlador integral

| Área | Resultado | Evidencia / limitación |
|---|---:|---|
| Regresión completa | **128/128** | 119 existentes + 9 casos nuevos; no se modificó la tabla de gestos |
| ACK WSS temprano | **Aprobado en fixture** | frontera capturada antes del envío efectivo; no es WSS de producción |
| Reentrada inicial | **Aprobado en fixture** | segundo gesto bloqueado; gesto distinto cancela sin encolar |
| Contexto mutable | **Aprobado en fixture** | STOP conserva vehículo/adaptador de la operación original |
| STOP concurrente/duplicado | **Aprobado en fixture** | serialización por vehículo y bloqueo de operaciones obsoletas |
| Respuestas tardías | **Aprobado en fixture** | no limpian ni rearman una operación posterior |
| Recursos | **5/5** | hashes de modelo/WASM verificados |
| Secretos | **OK** | no se detectaron patrones de credenciales |
| Sintaxis | **OK** | todos los JS/MJS del workspace pasan `node --check` |
| Navegador local | **Aprobado en emulación** | HTML real, módulos reales, auth/REST/WSS simulados, 0 errores/advertencias observados |
| Viewport 1280x720 | **Medido** | sin overflow; video/Canvas alineados; DETENER dentro del viewport |
| Viewports 1366/1440/1920/390/360 | **Pendiente** | no se extrapola aprobación; requiere medición específica |
| Hardware, cámara física, FPS y producción | **Pendiente** | prohibidos en esta fase; no equivalen los fixtures |

Las 9 regresiones nuevas cubren: solicitud inicial pendiente, gesto distinto durante la solicitud, STOP manual sin movimiento, parada antigua frente a una operación posterior, cancelación por supervisión, ACK temprano, frontera WSS obsoleta/código vacío, STOP conservando el vehículo original y el orden seguro de cambio de adaptador.

El tiempo máximo extremo a extremo de parada no fue medido: los tests son deterministas y no incluyen latencia real de REST/WSS. Se conserva esta limitación para no presentar una métrica inventada.

## CV-06.3.15-C — matriz integrada de hallazgos

| Escenario | Prueba | Resultado |
|---|---|---|
| ACK incompleto `event/id_vehiculo/id_comando` | `cv06315c.test.js` H-01 | Rechazado; no confirma STOP |
| REST aceptado sin ACK | `cv06315c.test.js` H-02 | Desarmado; `acknowledged=false`; confirmación pendiente |
| Booleano, array, objeto, espacios y fracción | `cv06315c.test.js` H-04 | Rechazados |
| ACK válido de movimiento | `cv06315c.test.js` H-05 | Válido general; `stopEligible=false` |
| Flujo inicial → REST → ACK temprano → STOP | `cv06315c-integration.test.js` | Integrado; `ACK_VALIDO`, conserva ARMADO |
| STOP gestual + fallo crítico + ACK tardío | `cv06315c-integration.test.js` H-03 | Deshabilitado; operación obsoleta no completa ni rearma |
| Cambio de sesión/generación WSS | `cv06315c-integration.test.js` H-07 | Confirmación desconocida; ACK de socket anterior descartado |
| STOP manual sin movimiento, inicial pendiente, renovación 409 | `cv06315c-integration.test.js` H-06 | STOP enviado en contexto original |
| Timeout REST y STOP sin ACK | `cv06315c-integration.test.js` H-06 | Error/ACK incierto; no se oculta con espera ampliada |

### Mediciones simuladas observadas

| Caso | Intento→REST | REST→respuesta | REST→ACK | Total | Estado |
|---|---:|---:|---:|---:|---|
| Manual sin movimiento | 0 ms | 1 ms | — | 1 ms | REST aceptado, ACK pendiente |
| STOP sin ACK | 0 ms | 1 ms | — | 32 ms | ACK ausente/incierto |
| ACK temprano | 0 ms | 0 ms | 1 ms | 1 ms | ACK válido |
| ACK tardío | 0 ms | 0 ms | 15 ms | 15 ms | ACK válido |
| Inicial pendiente | ≈1.35 ms | 0–1 ms | — | — | STOP posterior enviado |
| Renovación 409 | ≈1.36 ms | ≈1 ms | — | — | STOP posterior enviado |
| Timeout REST | — | timeout | — | — | error seguro |

Estas cifras son de transportes simulados controlados y no representan REST/WSS de producción, firmware ni movimiento físico.

### Reproducción histórica

Antes de la corrección, el archivo nuevo reprodujo cuatro fallos: H-01, H-02, H-04 y H-05. H-03, H-06 y H-07 se cubrieron mediante escenarios integrados de seguridad y contexto; no se modificaron pruebas para ocultar fallos.

Resultado posterior: **137/137**. Se conservan las 128 pruebas previas y se añaden 9 pruebas de CV-06.3.15-C.

## CV-06.3.15-D — condiciones de carrera residuales

| Hallazgo | Reproducción previa | Corrección | Regresión |
|---|---|---|---|
| D-01 inferencia congelada durante STOP | ACK tardío podía rearmar después de `onSupervisionTick()` | `pendingStop` entra en aborto crítico y la generación se invalida | `cv06315d-integration.test.js` D-01, D-04.01–D-04.04 |
| D-02 cambio de sesión en el mismo socket | waiter e historial de sesión anterior seguían elegibles | generación de sesión independiente, waiters invalidados e historial marcado | D-02, D-04.05–D-04.10 |
| D-03 solicitudes bloqueadas | no había instantes separados para timeout/cancelación/ACK | timestamps y duraciones sanitizadas en STOP | D-03, D-04.11–D-04.17 |
| D-04 cobertura integrada | faltaba secuencia completa con módulos reales | Fetch/WebSocket/timers locales y aserciones de estado/orden | 21 pruebas nuevas |

La reproducción previa de la suite D presentó **9/20 fallos**. Después de la corrección: **158/158** (**137** previas + **21** nuevas). No se cambió ningún timeout de producción.

### Métricas simuladas D-03

| Escenario | intención→solicitud | resolución/timeout | envío STOP | REST | ACK recibido | ACK correlacionado | resultado |
|---|---:|---:|---:|---:|---:|---:|---|
| A inicial bloqueada | 0.39 ms | 14.42 ms | — | — | — | — | timeout/cancelación simulada |
| B renovación bloqueada | 0.18 ms | 14.98 ms | — | — | — | — | timeout/cancelación simulada |
| C renovación 409 | 0.17 ms | 0.24 ms | — | — | — | — | rechazo HTTP 409 |
| D respuesta cercana al timeout | 0.09 ms | 30.32 ms | — | — | — | — | respuesta HTTP observada |
| E fetch cancelado | 0.32 ms | 15.89 ms | — | — | — | — | backend incierto |
| F STOP sin ACK | 0 ms | 1 ms | 0 ms | 1 ms | — | — | ACK ausente/incierto; total 30 ms |
| G ACK temprano | 0 ms | 0 ms | 0 ms | 0 ms | 0 ms | 1 ms | ACK válido; total 1 ms |
| G ACK tardío | 0 ms | 0 ms | 0 ms | 0 ms | 15 ms | 15 ms | ACK válido; total 15 ms |

A–E usan timeouts reducidos solo para terminar determinísticamente el arnés local; el valor real sigue siendo **8000 ms**. La ventana de autorización del dispositivo sigue siendo **1500 ms**. Ninguna cifra representa latencia física, REST/WSS de producción ni movimiento.

Chromium local con HTML/módulos reales y servicios simulados: `1280×720`, sin overflow, video/Canvas alineados, DETENER visible, DOM sin IDs duplicados y 0 errores/advertencias de consola. Es emulación; no sustituye cámara, hardware o producción.
## CV-07.2-B — demostración remota (pendiente de validación remota)

| Prueba | Resultado | Evidencia / limitación |
|---|---|---|
| Contrato del endpoint DEMO_REMOTA | Aprobada local | 6 pruebas backend aisladas |
| Publicación solo a clientes JWT | Aprobada en fixture | el manager no entrega al canal de dispositivo |
| Códigos 7/11 | Aprobada en fixture | rechazados con 403 |
| Hardware conectado | Aprobada en fixture | publicación bloqueada con 409 |
| Rate limit | Aprobada en fixture | 200 ms por usuario/vehículo, DETENER exento |
| Frontend modo explícito | Aprobada local | `npm test`: 164/164 |
| WSS externo con JWT | Pendiente | no se realizó conexión remota |
| REST/WSS de producción y ejecución física | Pendiente | prohibidos en esta fase |

La suite backend completa terminó en 166 aprobadas, 43 omitidas y 2 advertencias no bloqueantes. La publicación `DEMO_REMOTA` no es ACK, entrega al ESP ni movimiento físico.
