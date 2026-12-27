import { activationKind, brightness, prepareCanvas, signedColor, theme } from './canvas.js';

// Quadrato cliccabile che colora ogni punto (x, y) del piano.
export class FieldView {
  constructor(canvas, { cells, range = 1, smooth = false, onPick }) {
    Object.assign(this, { canvas, cells, range, smooth });
    this.buffer = document.createElement('canvas');
    this.buffer.width = this.buffer.height = cells;

    canvas.addEventListener('click', (e) => onPick([
      ((e.offsetX / canvas.clientWidth) * 2 - 1) * range,
      (1 - (e.offsetY / canvas.clientHeight) * 2) * range,
    ]));
    canvas.addEventListener('keydown', (e) => {
      const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (!move || !this.marker) return;
      e.preventDefault();
      onPick(this.marker.map((v, i) => Math.max(-range, Math.min(range, v + move[i] * 0.05))));
    });
  }

  // colorAt(at, index) → [r, g, b] da 0 a 255; overlay disegna sopra lo sfondo.
  draw({ colorAt, marker, overlay }) {
    const { ctx, width, height } = prepareCanvas(this.canvas);
    if (!width) return;
    this.marker = marker;
    this.paint(colorAt);
    ctx.imageSmoothingEnabled = this.smooth;
    ctx.drawImage(this.buffer, 0, 0, width, height);

    const X = (x) => ((x / this.range + 1) / 2) * width;
    const Y = (y) => ((1 - y / this.range) / 2) * height;
    overlay?.(ctx, X, Y);

    const radius = Math.min(10, width / 20);
    for (const [color, line] of [[theme.surface, 6], [theme.ink, 2.5]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = line;
      ctx.beginPath();
      ctx.arc(X(marker[0]), Y(marker[1]), radius, 0, 2 * Math.PI);
      ctx.stroke();
    }
  }

  paint(colorAt) {
    const { cells, range } = this;
    const ctx = this.buffer.getContext('2d');
    const image = ctx.createImageData(cells, cells);
    for (let i = 0; i < cells * cells; i++) {
      const x = (((i % cells) + 0.5) / cells) * 2 - 1;
      const y = 1 - ((Math.floor(i / cells) + 0.5) / cells) * 2;
      const [r, g, b] = colorAt([x * range, y * range], i);
      image.data[i * 4] = r;
      image.data[i * 4 + 1] = g;
      image.data[i * 4 + 2] = b;
      image.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }
}

// Colore della risposta di un neurone a un ingresso.
export function neuronColor(viewer, { layer, index }, strength = 1) {
  const kind = activationKind(viewer, layer);
  const values = viewer.inputOf(layer + 1);
  return (input) => {
    viewer.forward(input);
    return signedColor(brightness(values[index], kind) * strength, theme.surface);
  };
}
