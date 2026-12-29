import { mix, prepareCanvas, rgb, theme } from '../../viz/canvas.js';
import { SIDE } from './mnist.js';

const SIZE = 280; // risoluzione interna del disegno
const STROKE = 24;

// Riquadro in cui disegnare, che mostra anche le immagini del dataset.
export class DrawingPad {
  // onDraw(ink, size) riceve l'inchiostro come opacità da 0 a 1.
  constructor(canvas, onDraw) {
    this.canvas = canvas;
    this.strokes = [];
    this.buffer = new OffscreenCanvas(SIZE, SIZE);
    this.showingDrawing = false;
    let stroke = null;

    const add = (e) => {
      stroke.push([(e.offsetX / canvas.clientWidth) * SIZE, (e.offsetY / canvas.clientHeight) * SIZE]);
      onDraw(this.readInk(), SIZE);
    };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      if (!this.showingDrawing) this.strokes = [];
      this.strokes.push(stroke = []);
      add(e);
    });
    canvas.addEventListener('pointermove', (e) => stroke && add(e));
    for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { stroke = null; });
  }

  clear() {
    this.strokes = [];
  }

  paintStrokes(ctx, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = STROKE;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const [start, ...rest] of this.strokes) {
      ctx.beginPath();
      ctx.moveTo(...start);
      if (!rest.length) ctx.lineTo(...start); // un tocco lascia un punto
      for (const point of rest) ctx.lineTo(...point);
      ctx.stroke();
    }
  }

  readInk() {
    const ctx = this.buffer.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, SIZE, SIZE);
    this.paintStrokes(ctx, '#000');
    const { data } = ctx.getImageData(0, 0, SIZE, SIZE);
    const ink = new Float32Array(SIZE * SIZE);
    for (let i = 0; i < ink.length; i++) ink[i] = data[i * 4 + 3] / 255;
    return ink;
  }

  draw({ x, drawn }) {
    this.showingDrawing = Boolean(drawn);
    const { ctx, width } = prepareCanvas(this.canvas);
    if (drawn) {
      ctx.scale(width / SIZE, width / SIZE);
      this.paintStrokes(ctx, theme.ink);
      return;
    }
    const cell = width / SIDE;
    x.forEach((value, i) => {
      if (!value) return;
      ctx.fillStyle = rgb(mix(theme.surface, theme.ink, value));
      ctx.fillRect((i % SIDE) * cell, Math.floor(i / SIDE) * cell, cell + 0.5, cell + 0.5);
    });
  }
}
