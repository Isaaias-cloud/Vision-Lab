/**
 * MediaPipe Tasks Vision Hand Landmarker. Inicialización asíncrona,
 * inferencia VIDEO con timestamps monotónicos y liberación explícita.
 */

import { MEDIAPIPE } from './config.js';
import { handednessLabel, validateLandmarks } from './geometry.js';

export class HandTracker {
  constructor({ landmarker } = {}) {
    this.landmarker = landmarker;
    this.lastTimestamp = -1;
    this.inferencing = false;
    this.closed = false;
  }

  /** El bundle y el WASM están vendorificados con versión fijada. */
  static async create({
    bundleUrl = MEDIAPIPE.bundleUrl,
    wasmFileset = MEDIAPIPE.wasmFileset,
    modelAssetPath = MEDIAPIPE.modelAssetPath,
    config = {},
  } = {}) {
    const module = await import(/* @vite-ignore */ bundleUrl);
    const vision = module.FilesetResolver
      ? module
      : (module.default ?? {});
    if (!vision.FilesetResolver || !vision.HandLandmarker) {
      throw new Error('El bundle de MediaPipe no expone FilesetResolver/HandLandmarker');
    }
    const wasmBase = String(wasmFileset.wasmLoaderPath).replace(/\/vision_wasm_internal\.js$/, '/');
    const fileset = await vision.FilesetResolver.forVisionTasks(wasmBase);
    const landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath,
        delegate: 'GPU',
      },
      runningMode: config.runningMode ?? MEDIAPIPE.runningMode,
      numHands: config.numHands ?? MEDIAPIPE.numHands,
      minHandDetectionConfidence: config.minHandDetectionConfidence ?? MEDIAPIPE.minHandDetectionConfidence,
      minHandPresenceConfidence: config.minHandPresenceConfidence ?? MEDIAPIPE.minHandPresenceConfidence,
      minTrackingConfidence: config.minTrackingConfidence ?? MEDIAPIPE.minTrackingConfidence,
    });
    return new HandTracker({ landmarker });
  }

  /** Procesa un fotograma nuevo; devuelve null si no hay resultados útiles. */
  detect(video, timestampMs) {
    if (this.closed || !this.landmarker || this.inferencing) return null;
    if (!Number.isFinite(timestampMs) || timestampMs <= this.lastTimestamp) return null;
    if (!video || video.readyState < 2 || !video.videoWidth) return null;
    this.lastTimestamp = timestampMs;
    this.inferencing = true;
    try {
      const result = this.landmarker.detectForVideo(video, timestampMs);
      const hands = [];
      const landmarks = result?.landmarks ?? [];
      for (let i = 0; i < landmarks.length; i += 1) {
        if (!validateLandmarks(landmarks[i])) continue;
        const category = result.handedness?.[i]?.[0] ?? result.handednesses?.[i]?.[0] ?? null;
        hands.push({
          handedness: handednessLabel(category?.categoryName ?? category?.displayName),
          score: Number.isFinite(category?.score) ? category.score : null,
          landmarks: landmarks[i],
          worldLandmarks: result.worldLandmarks?.[i] ?? null,
        });
      }
      return { hands, timestampMs };
    } finally {
      this.inferencing = false;
    }
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try { this.landmarker?.close?.(); } catch { /* no-op */ }
    this.landmarker = null;
  }
}

/** MediaPipe no garantiza handedness perfecto: se documenta y no se invierte. */
export function describeHandedness(hands) {
  return hands.map((hand) => ({
    handedness: hand.handedness,
    confidence: hand.score,
    nota: 'La confianza de handedness no equivale a confianza del gesto.',
  }));
}
