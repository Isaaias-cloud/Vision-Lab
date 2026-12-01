/** Ciclo de vida de la cámara: permiso explícito, apertura, cierre y tracks. */

export function cameraErrorMessage(error) {
  const name = error?.name ?? 'Error';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Permiso de cámara denegado. Habilítalo en el navegador e inténtalo de nuevo.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No se encontró ninguna cámara disponible.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'La cámara está ocupada o no puede iniciarse.';
  }
  if (name === 'SecurityError') {
    return 'La cámara requiere un contexto seguro (HTTPS o localhost).';
  }
  return `No se pudo iniciar la cámara (${name}).`;
}

export class CameraController {
  constructor({ video, onError = () => {}, onTrackEnded = () => {} } = {}) {
    if (!video) throw new TypeError('Se requiere el elemento <video>');
    this.video = video;
    this.onError = onError;
    this.onTrackEnded = onTrackEnded;
    this.stream = null;
    this.starting = false;
  }

  isSecure() {
    return Boolean(globalThis.isSecureContext || ['localhost', '127.0.0.1'].includes(globalThis.location?.hostname));
  }

  async start() {
    if (this.stream || this.starting) return this.stream;
    if (!navigator.mediaDevices?.getUserMedia) {
      const error = new Error('getUserMedia no disponible');
      this.onError('Este navegador no expone getUserMedia.', error);
      throw error;
    }
    if (!this.isSecure()) {
      const error = new Error('Contexto no seguro');
      this.onError(cameraErrorMessage({ name: 'SecurityError' }), error);
      throw error;
    }
    this.starting = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false, // Nunca se solicita micrófono.
      });
      this.stream = stream;
      this.video.srcObject = stream;
      this.video.muted = true;
      this.video.playsInline = true;
      await this.video.play();
      for (const track of stream.getVideoTracks()) {
        track.addEventListener('ended', () => this.onTrackEnded(track), { once: true });
      }
      return stream;
    } catch (error) {
      this.onError(cameraErrorMessage(error), error);
      throw error;
    } finally {
      this.starting = false;
    }
  }

  stop() {
    const stream = this.stream;
    this.stream = null;
    if (this.video) {
      try { this.video.pause(); } catch { /* no-op */ }
      this.video.srcObject = null;
    }
    if (stream) {
      for (const track of stream.getTracks()) {
        try { track.stop(); } catch { /* no-op */ }
      }
    }
  }

  get active() {
    return Boolean(this.stream && this.stream.getVideoTracks().some((track) => track.readyState === 'live'));
  }
}
