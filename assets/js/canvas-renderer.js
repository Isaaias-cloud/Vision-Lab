/** Render 2D de landmarks, conexiones, lateralidad y orientación. */

export const HAND_CONNECTIONS = Object.freeze([
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
]);

const COLORS = Object.freeze({
  LEFT: '#22d3ee',
  RIGHT: '#f472b6',
  UNKNOWN: '#fbbf24',
});

export class CanvasRenderer {
  constructor({ canvas, video } = {}) {
    if (!canvas || !video) throw new TypeError('Se requieren canvas y video');
    this.canvas = canvas;
    this.video = video;
    this.ctx = canvas.getContext('2d');
    this.lastSize = { width: 0, height: 0 };
  }

  /** Alinea el canvas a la resolución real del vídeo (no al CSS). */
  syncSize() {
    const width = this.video.videoWidth || 0;
    const height = this.video.videoHeight || 0;
    if (!width || !height || (width === this.lastSize.width && height === this.lastSize.height)) return false;
    this.canvas.width = width;
    this.canvas.height = height;
    this.lastSize = { width, height };
    return true;
  }

  clear() {
    if (!this.ctx) return;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  _point(landmark, mirrored) {
    const x = mirrored ? (1 - landmark.x) * this.canvas.width : landmark.x * this.canvas.width;
    return { x, y: landmark.y * this.canvas.height };
  }

  draw({ hands = [], interpretation = null, mirrored = true, showCalibration = false } = {}) {
    if (!this.ctx) return;
    this.syncSize();
    this.clear();
    if (!this.canvas.width || !this.canvas.height) return;

    const scale = Math.max(1, this.canvas.width / 640);
    for (const hand of hands) {
      const points = hand.landmarks;
      if (!Array.isArray(points) || points.length !== 21) continue;
      const color = COLORS[hand.handedness] ?? COLORS.UNKNOWN;
      const screen = points.map((point) => this._point(point, mirrored));

      this.ctx.lineWidth = 2 * scale;
      this.ctx.strokeStyle = color;
      this.ctx.globalAlpha = 0.85;
      this.ctx.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        this.ctx.moveTo(screen[a].x, screen[a].y);
        this.ctx.lineTo(screen[b].x, screen[b].y);
      }
      this.ctx.stroke();

      this.ctx.fillStyle = color;
      this.ctx.globalAlpha = 1;
      for (const point of screen) {
        this.ctx.beginPath();
        this.ctx.arc(point.x, point.y, 3.2 * scale, 0, Math.PI * 2);
        this.ctx.fill();
      }

      // Vector de orientación muñeca (0) → MCP medio (9).
      this.ctx.strokeStyle = '#ffffff';
      this.ctx.lineWidth = 2 * scale;
      this.ctx.beginPath();
      this.ctx.moveTo(screen[0].x, screen[0].y);
      this.ctx.lineTo(screen[9].x, screen[9].y);
      this.ctx.stroke();

      const label = hand.handedness === 'LEFT' ? 'Izquierda' : hand.handedness === 'RIGHT' ? 'Derecha' : '?';
      this.ctx.font = `${Math.round(14 * scale)}px system-ui, sans-serif`;
      this.ctx.fillStyle = '#0b1220';
      const labelWidth = this.ctx.measureText(label).width + 12 * scale;
      this.ctx.fillRect(screen[0].x - 4 * scale, screen[0].y - 24 * scale, labelWidth, 20 * scale);
      this.ctx.fillStyle = color;
      this.ctx.fillText(label, screen[0].x + 2 * scale, screen[0].y - 10 * scale);
    }

    if (showCalibration) {
      this.ctx.font = `${Math.round(13 * scale)}px system-ui, sans-serif`;
      this.ctx.fillStyle = '#facc15';
      this.ctx.fillText('CALIBRACIÓN ACTIVA', 12 * scale, 24 * scale);
    }
    if (interpretation?.name) {
      this.ctx.font = `600 ${Math.round(16 * scale)}px system-ui, sans-serif`;
      this.ctx.fillStyle = interpretation.stop ? '#f87171' : '#34d399';
      this.ctx.fillText(interpretation.name, 12 * scale, (this.canvas.height - 14 * scale));
    }
  }
}
