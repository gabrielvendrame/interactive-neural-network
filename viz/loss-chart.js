import { format, prepareCanvas, theme } from './canvas.js';

const FONT = '11px system-ui, -apple-system, "Segoe UI", sans-serif';
const PAD = { left: 34, right: 10, top: 8, bottom: 20 };
const MAX_POINTS = 800;

// Curva della loss, o di un altro punteggio, nel tempo. series: { chiave: etichetta }, con chiavi train e test.
export class LossChart {
  constructor(canvas, tooltip, series, { step = 'passo', digits = 4 } = {}) {
    this.stepName = step;
    this.digits = digits;
    this.canvas = canvas;
    this.tooltip = tooltip;
    this.series = series;
    this.history = [];
    this.pointer = null;
    canvas.addEventListener('pointermove', (e) => {
      this.pointer = e.offsetX;
      this.draw();
    });
    canvas.addEventListener('pointerleave', () => {
      this.pointer = null;
      this.draw();
    });
  }

  reset() {
    this.history = [];
  }

  add(point) {
    this.history.push(point);
    // Oltre il limite tiene un punto su due, ultimo compreso.
    if (this.history.length > MAX_POINTS) {
      const last = this.history.length - 1;
      this.history = this.history.filter((_, i) => (last - i) % 2 === 0);
    }
  }

  draw() {
    const { ctx, width, height } = prepareCanvas(this.canvas);
    const { history } = this;
    this.tooltip.hidden = true;
    if (!width || !history.length) return;

    const maxStep = Math.max(1, history.at(-1).step);
    const keys = Object.keys(this.series);
    const highest = Math.max(1e-4, ...history.flatMap((p) => keys.map((key) => p[key])));
    const tick = niceStep(highest / 3);
    const maxLoss = tick * Math.ceil(highest / tick);
    const digits = Math.max(1, -Math.floor(Math.log10(tick)));
    const X = (step) => PAD.left + (step / maxStep) * (width - PAD.left - PAD.right);
    const Y = (loss) => height - PAD.bottom - (loss / maxLoss) * (height - PAD.top - PAD.bottom);

    ctx.font = FONT;
    ctx.lineWidth = 1;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    for (let v = 0; v <= maxLoss + 1e-9; v += tick) {
      ctx.strokeStyle = v === 0 ? theme.axis : theme.grid;
      line(ctx, PAD.left, Y(v), width - PAD.right, Y(v));
      ctx.fillStyle = theme.muted;
      ctx.fillText(format(v, digits), PAD.left - 6, Y(v));
    }
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`${this.stepName} ${format(maxStep, 0)}`, width - PAD.right, height - 4);
    ctx.textAlign = 'left';
    ctx.fillText('0', PAD.left, height - 4);

    ctx.lineJoin = 'round';
    for (const key of keys) {
      ctx.strokeStyle = theme[key];
      ctx.lineWidth = 2;
      ctx.beginPath();
      history.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](X(p.step), Y(p[key])));
      ctx.stroke();
    }

    const focus = this.pointer === null ? null : nearest(history, this.pointer, X);
    if (focus) {
      ctx.strokeStyle = theme.axis;
      ctx.lineWidth = 1;
      line(ctx, X(focus.step), PAD.top, X(focus.step), height - PAD.bottom);
      this.showTooltip(focus, X(focus.step), width);
    }
    const marked = focus ?? history.at(-1);
    for (const key of keys) {
      ctx.fillStyle = theme[key];
      ctx.strokeStyle = theme.surface;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(X(marked.step), Y(marked[key]), 4.5, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
    }
  }

  showTooltip(point, x, width) {
    this.tooltip.hidden = false;
    const rows = Object.entries(this.series).map(([key, label]) =>
      `<br><i class="key ${key}"></i>${label} <b>${format(point[key], this.digits)}</b>`);
    this.tooltip.innerHTML = `${this.stepName[0].toUpperCase()}${this.stepName.slice(1)} ${format(point.step, 0)}${rows.join('')}`;
    const w = this.tooltip.offsetWidth;
    this.tooltip.style.left = `${x + w + 12 > width ? x - w - 8 : x + 8}px`;
  }
}

function nearest(history, pointer, X) {
  return history.reduce((best, p) =>
    (Math.abs(X(p.step) - pointer) < Math.abs(X(best.step) - pointer) ? p : best));
}

function niceStep(raw) {
  const power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].find((m) => m * power >= raw) * power;
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
