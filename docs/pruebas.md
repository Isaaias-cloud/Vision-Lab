# Pruebas

## 1. Unitarias automatizadas (ejecutadas)

Comando: `npm test` → `node --test tests/*.test.js`.
**Resultado observado: 56 pruebas, 56 aprobadas, 0 fallidas** (ver `docs/evidencias/resultados-pruebas.md`).

| Archivo | Cobertura |
|---|---|
| `geometry.test.js` | distancias, vectores, ángulos, normalización, palma, dedos, pinza, puño, profundidad, datos inválidos, división por cero, escala/traslación |
| `calibration.test.js` | defaults, umbrales inconsistentes, zona muerta, histéresis, captura, persistencia numérica |
| `gesture-engine.test.js` | 12 gestos habilitados, neutral, ambigüedad, lateralidad, conflicto, ambos puños, códigos 7/11 |
| `command-controller.test.js` | desarmado inicial, estabilidad 250 ms, único movimiento, STOP prioritario/deduplicado, renovaciones secuenciales, respuestas tardías, cambio de dirección, pérdida, supervisión, errores, cámara, modo diagnóstico, dispositivo |
| `api-client.test.js` | validadores, payload exacto, POST/Bearer, 401/403/404/409/422/429/5xx, redacción, timeout, adaptador remoto |
| `ws-client.test.js` | URL, eventos válidos, filtros, 4401, backoff, obsoletos |
| `integration.test.js` | flujo local completo, catálogo simulado, conflictos |

## 2. Funcionales en navegador

**Estado: pendiente de ejecución con participación del usuario** (sin cámara física ni autorización de escrituras en producción).

Procedimiento guiado:

1. Abrir `http://127.0.0.1:4173/` y confirmar modo «Simulación local», cámara apagada.
2. Conceder permiso de cámara; repetir inicio/cierre 3 veces y comprobar que no hay tracks vivos ni errores.
3. Mostrar una mano: verificar 21 landmarks y etiqueta correcta. Mostrar dos: 42 landmarks, izquierda/derecha anatómicas.
4. Verificar vista espejo en el canvas sin invertir la interpretación.
5. Calibrar con el control desarmado; cambiar un parámetro y comprobar que se desarma.
6. Ejecutar cada gesto de `tabla-gestos.md`, neutral y ambos puños; revisar consola.
7. Probar teclado: Tab, foco visible, Escape = STOP; móvil 360 px sin desbordamiento horizontal.
8. Comprobar en DevTools que no hay peticiones de video/imágenes ni errores JS.

**No se declaran aprobadas** pruebas físicas de gestos que no se realizaron.

## 3. REST/WSS sin hardware

**Estado: pendiente y bloqueado** (sin conectividad remota ni autorización de escrituras en producción).

Orden previsto:

1. Adaptadores simulados (ya cubiertos por unitarias).
2. Entorno local autorizado de CONTROL si está disponible, sin crear backend ni BD.
3. Producción **solo con autorización expresa**: ESP8266 apagado, sin otros controladores, sin demos, aceptación de efectos sobre historial/auditoría.
4. Abrir sesión WSS del laboratorio + cliente independiente (Postman/extensiones) con autenticación legítima.
5. Registrar por comando: código, `id_comando` real, gesto, hora, solicitud, HTTP, respuesta sanitizada, `entregado`, evento, correlación y estado final. **Sin credenciales en evidencias.**

Si el dispositivo está desconectado y no se publica un evento esperado, clasificar como «limitado por contrato», no inventarlo ni alterar el backend.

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
| Cámara/lateralidad real | procedimiento guiado | Pendiente |
| CORS remoto | auditoría | Bloqueado |
| GitHub/Vercel | `despliegue.md` | Pendiente de autorización |
