# Evidencia — resultados CV-06.3

**Fecha:** 2026-12-01
**Comando:** `npm test` (`node --test tests/*.test.js`)

## Regresión observada

```text
ℹ tests 93
ℹ suites 0
ℹ pass 93
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
```

La duración observada en la ejecución final fue aproximadamente 0.776 s. Se conservan `salida-pruebas.txt` y `salida-pruebas-cv061.txt` como evidencia histórica; no se sobrescriben.

## Cobertura añadida

- Tabla CV-06.2.1: códigos 1, 2, 3, 4, 5, 6, 8, 9, 10, 12 y 13.
- Tres intentos sintéticos por cada gesto habilitado.
- Código 0 por ausencia, puño completo, gesto incompleto, conflicto y pérdida/seguridad.
- Código 11 únicamente con Spider-Man en ambas manos; Spider-Man aislado no activa APAGAR.
- Código 7 nunca se produce; catálogo local incluye 11 y catálogo no simulado lo excluye.
- Lateralidad anatómica, clasificación individual, desconocidos y landmarks inválidos.
- Normales de palma 3D, orientación calibrada, puño de cinco dedos y catálogo local/remoto.
- CV-06.2.2: cuatro regresiones nuevas para curvatura natural, pulgar, rotación/escalado, normal invertida por lateralidad y diferenciación 1/12/13.
- Panel de diagnóstico opcional: estados de dedos, ratios, ángulos, normal, orientación, candidato, estabilidad y rechazo; desactivado por defecto.
- CV-06.2.3: normal cruda/corregida para LEFT/RIGHT, orientación 2/4/9/10, vector/dirección/ángulo del pulgar, estabilidad con una sola mano y razón temporal de confirmación/reinicio.
- CV-06.2.4: landmarks 3D coherentes para pulgares laterales ergonómicos, inclinaciones diagonales, distinción `CAMARA`/`DORSO`, rechazo de posturas antiguas y ambigüedad.
- CV-06.2.4: independencia entre el espejo de presentación y el código anatómico.
- CV-06.2.5: evidencia 3D por dedo para flexión dorsal con proyección 2D ocluida, rechazo de mano dorsal completamente abierta y dirección exterior local para 2/10.
- CV-06.2.5: umbrales nuevos localizados: ratio 3D `≤ 0.78`, ángulos articulares `≤ 150°`, magnitud lateral local `≥ 0.08` y tolerancia longitudinal `0.45` (aprox. 65.8°). No se modificaron los umbrales globales.
- CV-06.2.6: pulgar derecho arriba/abajo con cuatro dedos flexionados, inclinación moderada, zonas vertical/lateral separadas, rechazo de palmas techo/suelo y conservación de 8/9/10.
- CV-06.2.7: métricas normalizadas del pulgar, puño ambiguo, prioridad inmediata de DETENER, cancelación de candidato pendiente y conservación de 8/9/10/12/13, Spider-Man e índices.
- CV-06.2.8: separación dorsal cercana a 0.72, distancia normalizada alternativa al índice, evidencia 2D/3D combinada por dedo, puños apoyados/dorsales, mano dorsal abierta, diagonales, conflictos 2/8 y 10/12, conservación de 8/12/13 y diagnóstico de rechazo.
- CV-06.2.9: banda continua `DORSO_OBLICUO` exclusiva de RIGHT/10, similitud negativa, dirección global vertical frente a dirección local exterior, separación cercana a 0.58, flexión 3D insuficiente, 12/13, palma abierta, puño, transición a DETENER y ausencia de regresión en 2/4/8/9.
- Regresión completa de autenticación/autorización simuladas, REST/WSS, controlador, renovación y respuestas tardías.
- CV-06.3: el control real exige ESP8266 conectado; su conexión no cancela el control, su pérdida sí cancela y el WSS perdido cancela renovaciones sin reactivar movimientos. Son tres regresiones nuevas.

## Verificaciones adicionales

```text
npm run verify:assets  -> OK, 5/5 hashes correctos
npm run check:secrets  -> OK, sin patrones de secretos
node --check            -> OK para 35 archivos JS/MJS del proyecto
git diff --check        -> sin errores; solo advertencias de conversión CRLF de Git
```

No se realizaron login, REST/WSS autenticados, comandos remotos, conexión de hardware ni almacenamiento/transmisión de imágenes, video o landmarks. El usuario confirmó 2, 4, 8, 9, 12 y 13 con cámara real; el código 10, responsividad, foco, cierre, seguimiento y FPS quedan pendientes de confirmación. No se declara resuelto físicamente el código 10. La integración real queda preparada, no validada en vivo.

## Registro CV-06.3.6 — regresión DOM y autenticación

```text
npm test              -> 99/99 aprobadas, 0 fallidas
npm run verify:assets -> OK, 5/5 hashes correctos
npm run check:secrets -> OK, sin patrones de secretos
node --check          -> OK en módulos y fixtures modificados
git diff --check      -> OK
```

Causa confirmada: `LabUI` requería `valor-calibracion`, eliminado durante la compactación. La excepción ocurría antes de registrar el submit de login y provocaba el intento bloqueado por `form-action 'none'`. Se restauró el indicador visible y se añadió auditoría estática de 104 IDs únicos.

El fixture de Chromium carga el HTML y módulos reales, simula únicamente REST/WSS y verificó login inválido, login por Enter, transición a usuario/vehículo autorizado, WSS simulado, diálogos y logout. No hubo errores de consola ni violaciones CSP. No se usaron credenciales reales ni comandos remotos. La vista autenticada observada fue 1280×720; los cinco tamaños solicitados permanecen pendientes de emulación dimensional explícita.

## Registro CV-06.3.4 — compactación

```text
npm test              -> 97/97 aprobadas, 0 fallidas
npm run verify:assets -> OK, 5/5 hashes correctos
npm run check:secrets -> OK, sin patrones de secretos
node --check          -> OK en módulos modificados
git diff --check      -> OK
```

La interfaz compacta mantiene login obligatorio, cámara y panel de control 70/30, DETENER visible y herramientas secundarias en diálogos. `SIMULADO · sin REST`, `HTTP 201`, entrega, WSS y ACK se muestran como estados distintos; ninguno equivale a movimiento físico. El caso `entregado:true` + `renovable:false` quedó cubierto por la evidencia de `SimulationAdapter`, no por un envío real.

El login se verificó en `localhost:5500` a 1366×768 y 390×844 sin credenciales. La vista autenticada y las mediciones de desbordamiento permanecen pendientes de login manual; no se declara cerrado el criterio visual.

## Registro CV-06.3.2 — interfaz y sesión

```text
npm test              -> 96/96 aprobadas, 0 fallidas
npm run verify:assets -> OK, 5/5 hashes correctos
npm run check:secrets -> OK, sin patrones de secretos
node --check          -> OK en los módulos modificados
git diff --check      -> OK
```

Se añadieron dos regresiones estáticas para mantener el login como pantalla inicial, ocultar `app-shell`, exigir selector de vehículo autorizado y cargar recursos protegidos por `/me/vehiculos`/vehículo seleccionado. En navegador local se observó la pantalla de acceso y se probó mostrar/ocultar contraseña sin introducir credenciales.

No se realizó login, no se usó JWT real, no se abrió WSS, no se enviaron comandos ni se conectó hardware. Responsividad completa, dispositivos físicos, cámara/gestos y rendimiento continúan pendientes cuando requieran confirmación del usuario.

## Registro CV-06.3.7 — panel de control

```text
npm test              -> 99/99 aprobadas, 0 fallidas
npm run verify:assets -> OK, 5/5 hashes correctos
npm run check:secrets -> OK, sin patrones de secretos
node --check          -> OK
git diff --check      -> OK
```

La barra principal de acciones quedó fuera del panel derecho desplazable. La vista principal muestra calibración, gesto, código, entrega resumida, modo y estado; Diagnóstico contiene candidato, solicitado, REST/WSS, entrega detallada y ACK. En Chromium con autenticación simulada, los cinco viewports solicitados mantuvieron los tres botones visibles dentro del viewport, sin overflow horizontal y sin scroll interno del panel derecho. Consola y CSP: 0 errores/violaciones.

## Registro CV-06.3.8 — maximización del área de cámara

La implementación visual usa escenario con relación 16:9 en escritorio y 4:3 en móvil, `object-fit: contain`, `video`/`canvas` alineados y actualización visual posterior a `loadedmetadata`. No se modifican captura, MediaPipe, geometría, calibración, umbrales, autenticación ni REST/WSS.

| Viewport | Video antes | Video después | Altura | Superficie |
|---|---:|---:|---:|---:|
| 1366×768 | 890.47×382.72 | 906.58×509.36 | +33.1% | +35.5% |
| 1440×900 | 940.94×513.12 | 958.39×538.50 | +4.9% | +6.9% |
| 1920×1080 | 1276.94×693.12 | 1294.39×727.50 | +5.0% | +6.4% |
| 390×844 | 327.21×245.07 | 336.81×252.27 | +2.9% | +6.0% |
| 360×800 | 297.21×222.57 | 306.81×229.77 | +3.2% | +6.6% |

Chromium con sesión simulada confirmó los cinco viewports: tres botones visibles, sin overflow horizontal, escritorio sin scroll vertical innecesario y móvil con scroll permitido. El evento CSP externo del overlay de inspección (`codex-browser-sidebar-comments-root`) se filtra en el mock; la aplicación no registró errores ni violaciones CSP. Esta evidencia es de emulación y no sustituye dispositivo físico.

## CV-06.3.9 — proporción nativa y pantalla completa

La medición Chromium local confirmó video sintético 16:9 en cinco viewports y 4:3 en tres comprobaciones adicionales. El escenario, video y Canvas conservaron la relación nativa; la salida expandida ocupó el viewport menos una barra de 65 px, con DETENER accesible y único. La transición detuvo/desarmó y el retorno no rearmó. No hubo errores de consola ni CSP de la aplicación. Estas mediciones son emulación, no prueba física.

## CV-06.3.10 — conexión automática y control real simplificado

La causa fue la dependencia del Modo C respecto de tres casillas, una solicitud y un diálogo, además de la permanencia accidental en simulación tras seleccionar vehículo. Se eliminó la UI redundante, se selecciona el transporte real después de catálogo/WSS y se conserva el armado explícito con calibración obligatoria. API, RDS, WSS y ESP8266 se actualizan con mensajes concretos; la simulación local requiere selección explícita.

Chromium local simulado confirmó vehículo autorizado, catálogo real simulado, WSS autenticado, ESP8266 conectado, cámara apagada y bloqueo de armado solo por calibración. DETENER desarmado devolvió HTTP 201 y ACK WSS; no se interpretó como movimiento físico. Consola: 0 errores. No se probaron servicios reales ni hardware.

## CV-06.3.11 — control gestual continuo

| Bloque | Resultado |
|---|---|
| Suite completa | 107/107 aprobadas |
| STOP → gesto nuevo | Aprobado en simulación; conserva armado tras parada segura |
| STOP fallido / ACK ausente | Aprobado: bloquea reanudación y desarma |
| ACK WSS | Aprobado: filtra vehículo y `id_comando`, con timeout/cierre seguros |
| Renovaciones y respuestas tardías | Aprobado: no reactivan ejecuciones canceladas |
| Reconexión | Aprobado: no rearma ni reproduce comandos |
| Assets | 5/5 hashes correctos |
| Secretos | Sin patrones detectados |
| Chromium | 0 errores de consola y 0 violaciones CSP de la aplicación |

La validación Chromium utilizó HTML y módulos reales con REST/WSS, catálogo, dispositivo y ACK simulados en localhost. Las confirmaciones físicas del usuario se conservan como evidencia histórica, no como resultado nuevo.

## CV-06.3.12 — armado automático después de calibrar

| Bloque | Resultado |
|---|---|
| Suite completa | 110/110 aprobadas |
| Autoarmado tras calibración | Aprobado sintéticamente; ocurre una sola vez |
| Neutral posterior y gesto nuevo | Aprobado; la postura de calibración no ejecuta movimiento |
| Deshabilitación voluntaria | Aprobado; persiste hasta habilitación explícita |
| DETENER manual | Aprobado; detiene y deja `DISARMED` |
| Fallos críticos/reconexión | Aprobado; no hay rearme ni reproducción |
| Assets | 5/5 hashes correctos |
| Secretos | Sin patrones detectados |
| Chromium | 0 errores y 0 violaciones CSP de la aplicación |

La prueba Chromium usó respuestas locales simuladas. El autoarmado con cámara y vehículo reales permanece pendiente de confirmación manual.

## CV-06.3.13 — desarmado involuntario

| Verificación | Resultado |
|---|---|
| Rutas auditadas | `cancelActive`, `immediateStop`, `onSupervisionTick`, `abortAll`, `disable`, `manualStop` |
| Renovación en vuelo + STOP | Corregido: espera renovación; 409 de cancelación no omite STOP |
| ACK anterior/out-of-order | Corregido: frontera temporal + cursor monotónico; ACK anterior ignorado |
| Inferencia lenta ~3.6 FPS | Corregido: no se clasifica como pérdida si el último resultado tenía manos |
| Congelación sin resultados | Mantiene desarme crítico a 1000 ms |
| Diagnóstico sanitizado | Último desarmado, transiciones, REST/WSS, entrega, ACK, edad e FPS |
| Suite automatizada | **114/114** |
| HTML/módulos reales en Chromium | 0 errores, 0 rechazos no controlados, 0 CSP de aplicación |
| Assets/secretos/sintaxis | Pendiente de verificación final de cierre; no se modificaron recursos vendorificados |

La prueba local no equivale a cámara, ACK físico, ESP8266 ni vehículo real. No hay fuentes locales de CONTROL/firmware; contratos históricos permanecen en `docs/contratos-api.md` y `docs/contratos-wss.md`.

## CV-06.3.14 — ACK real de DETENER

| Verificación | Resultado |
|---|---|
| Reproducción antes de corregir | Fallaba: ACK anidado visible, `waitForAck()` vencía |
| AVANZAR → STOP, secuencia 34 | Correlacionado en fixture local |
| RETROCEDER → STOP, secuencia 41 | Correlacionado en fixture local |
| GIRAR_DERECHA → STOP, secuencia 46 | Correlacionado en fixture local |
| ACK anterior/duplicado/otra sesión/código/validez | Rechazado de forma segura |
| Continuidad armada tras ACK | Aprobada sintéticamente; siguiente gesto permitido |
| Suite automatizada | **119/119** |
| Producción/hardware | Pendiente; no ejecutado |

La variante anidada observada se normaliza localmente. No se presenta como contrato autenticado ni como evidencia de movimiento físico.

## CV-07.2-B

- Frontend: **164/164**.
- Backend aislado: **6/6**.
- Backend completo: **166 aprobadas, 43 omitidas, 2 advertencias**.
- DEMO_REMOTA: evento solo para clientes JWT; `entregado=false`, `ejecutado_fisico=false`, `ack=NO_APLICA`.
- WSS externo, REST/WSS de producción y ejecución física: **pendientes**; no se realizaron.
- Cierre 1006: diagnóstico documentado, sin atribución concluyente sin handshake y logs de infraestructura.
