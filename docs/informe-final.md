# Informe consolidado — IoT Vision Lab

Fecha de actualización: 2026-12-01.

## Alcance y estado

IoT Vision Lab es un laboratorio web independiente para visión por computadora y simulación local. CV-06.2.1 rediseña el reconocimiento gestual sin modificar CONTROL, FastAPI, RDS, EC2, Caddy, CORS, firmware ni hardware. El modo local permanece predeterminado y el envío remoto está bloqueado para esta fase.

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

## Evidencia automatizada

La regresión cubre geometría, calibración, los 12 gestos habilitados, tres intentos sintéticos por gesto, código 7, Spider-Man aislado/dual, ausencia, puños, conflictos, lateralidad, catálogo local/remoto, controlador, autenticación simulada, autorización simulada, REST/WSS y respuestas tardías. Los resultados finales se registran en `docs/evidencias/resultados-pruebas.md`.

Las pruebas sintéticas no demuestran precisión física de cámara, iluminación, distancia, lateralidad humana ni FPS sostenido.

## Evidencia de navegador local

El usuario confirmó video, una y dos manos, 42 landmarks, lateralidad anatómica, vista espejo, alineación Canvas/video, calibración automática, neutral sin manos/palma izquierda y DETENER con ambos puños. La nueva tabla CV-06.2.1 aún requiere validación guiada individual por el usuario; ningún gesto físico nuevo se declara aprobado en este informe.

Responsividad en 360, 390, 768, 1024 px y escritorio, accesibilidad de teclado, cierre de cámara, cambio de pestaña, pérdida de foco, pérdida de seguimiento, cambios rápidos y medición de 60 s permanecen pendientes. La emulación del navegador no equivale a una prueba en dispositivo físico.

## REST, WSS y autorización

Los contratos se revisaron por código fuente y pruebas simuladas. Las consultas públicas de documentación/OpenAPI, si se realizan, no constituyen validación autenticada de REST/WSS. No hubo login real, JWT real, sesión WSS autenticada, comando remoto ni conexión de producción. La autorización efectiva de ADMIN/USUARIO y la integridad actual de CONTROL/FastAPI permanecen desconocidas; se conserva la evidencia histórica disponible.

## Limitaciones y pendientes

| Ítem | Estado |
|---|---|
| Validación física de los gestos CV-06.2.1 | Pendiente de confirmación del usuario |
| REST/WSS autenticados y producción | Bloqueado por restricciones de fase |
| Hardware, COM y ejecución física | No realizado; fuera de alcance |
| Responsividad y accesibilidad en dispositivo real | Pendiente; solo emulación cuando se ejecute |
| GitHub Pages/Vercel | No publicado; requiere CV-07.1 |
| Integridad actual de CONTROL/backend | Desconocida; no se accedió directamente |

## Conclusión

El laboratorio queda preparado para la validación guiada CV-06.2.1 en simulación local. No se presenta como validada ninguna integración autenticada remota ni ejecución física. El siguiente paso autorizado es completar las pruebas manuales y documentar cada resultado como aprobado, fallido o pendiente según evidencia.
