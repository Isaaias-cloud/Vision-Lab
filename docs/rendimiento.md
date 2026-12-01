# Informe de rendimiento

## Estado de las mediciones

- **Mediciones reales de cámara/inferencia:** pendientes; la confirmación local de video/manos no constituye una medición FPS.
- **Pruebas unitarias:** evidencia histórica CV-01 a CV-05 y CV-06.1 conservada; CV-06.2.1 registra la última ejecución real en `docs/evidencias/resultados-pruebas.md`.
- **Cualquier cifra de FPS que no aparezca aquí es una estimación, no un resultado.**

## Estrategia implementada

- `requestAnimationFrame` para el bucle de video.
- `detectForVideo` con timestamps monotónicos de `performance.now()`.
- Límite configurable `MEDIAPIPE.maxInferenceFps = 20` para evitar saturación de CPU.
- Una sola inferencia en vuelo (`HandTracker.inferencing`); fotogramas obsoletos se descartan.
- Sin solicitudes HTTP por fotograma: una inicial y renovaciones secuenciales de 500 ms.
- Vision local en el navegador: sin envío de imágenes a EC2.

## Indicadores expuestos en la interfaz

|FPS de cámara, FPS de inferencia, latencia de interpretación| — se calculan con contadores y `performance.now()`.

## Protocolo de medición (cuando haya cámara)

1. 60 s en modo local con dos manos visibles; registrar FPS cámara, FPS inferencia, media/p95 de `detectForVideo`.
2. Repetir con una mano y sin manos.
3. Registrar solicitudes por ejecución (esperado: 1 inicial + N renovaciones secuenciales).
4. Registrar latencia HTTP y hasta evento WSS en entorno autorizado.
5. Comprobar que una caída de FPS no mantiene un movimiento indefinidamente: la supervisión temporal independiente fuerza parada a los 200 ms de pérdida.

No se exige 30 FPS si el equipo no los sostiene; se prioriza interfaz responsiva y resultados recientes.
