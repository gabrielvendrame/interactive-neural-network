import { format, prepareCanvas, theme } from '../viz/canvas.js';

const FONT = '11px system-ui, -apple-system, "Segoe UI", sans-serif';
const PAD = { left: 34, right: 12, top: 20, bottom: 34 };

// Grafico di una funzione y = f(x), su cui si può cliccare per scegliere x.
export class Plot {
  constructor(canvas, { x, y, xName, yName, xTicks, yTicks, onPick }) {
    Object.assign(this, { canvas, x, y, xName, yName, xTicks, yTicks });
    canvas.addEventListener('click', (e) => {
      const t = (e.offsetX - PAD.left) / (canvas.clientWidth - PAD.left - PAD.right);
      onPick(this.x[0] + Math.max(0, Math.min(1, t)) * (this.x[1] - this.x[0]));
    });
  }

  // curves: { f, color, dash }; point: { x, y }; tangent: pendenza nel punto; trail: punti già visitati.
  draw({ curves, point, tangent, trail = [] }) {
    const { ctx, width, height } = prepareCanvas(this.canvas);
    if (!width) return;
    const [x0, x1] = this.x;
    const [y0, y1] = this.y;
    const X = (x) => PAD.left + ((x - x0) / (x1 - x0)) * (width - PAD.left - PAD.right);
    const Y = (y) => height - PAD.bottom - ((y - y0) / (y1 - y0)) * (height - PAD.top - PAD.bottom);

    ctx.font = FONT;
    ctx.textBaseline = 'middle';
    for (const v of this.yTicks) {
      ctx.strokeStyle = v === 0 ? theme.axis : theme.grid;
      line(ctx, X(x0), Y(v), X(x1), Y(v));
      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'right';
      ctx.fillText(format(v, Number.isInteger(v) ? 0 : 1), PAD.left - 6, Y(v));
    }
    ctx.textAlign = 'center';
    for (const v of this.xTicks) {
      if (v === 0 && x0 < 0) {
        ctx.strokeStyle = theme.axis;
        line(ctx, X(0), Y(y0), X(0), Y(y1));
      }
      ctx.fillText(format(v, Number.isInteger(v) ? 0 : 1), X(v), height - PAD.bottom + 11);
    }
    ctx.fillText(this.xName, (X(x0) + X(x1)) / 2, height - 7);
    ctx.textAlign = 'left';
    ctx.fillText(this.yName, 4, 8);

    ctx.save();
    ctx.beginPath();
    ctx.rect(X(x0), Y(y1) - 6, X(x1) - X(x0), Y(y0) - Y(y1) + 12);
    ctx.clip();
    ctx.lineJoin = 'round';
    for (const { f, color, dash = [] } of curves) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash(dash);
      ctx.beginPath();
      for (let px = X(x0); px <= X(x1); px++) {
        ctx.lineTo(px, Y(f(x0 + ((px - X(x0)) / (X(x1) - X(x0))) * (x1 - x0))));
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);

    if (tangent !== undefined) {
      const reach = (x1 - x0) * 0.14;
      ctx.strokeStyle = theme.ink;
      ctx.lineWidth = 1.5;
      line(ctx, X(point.x - reach), Y(point.y - reach * tangent), X(point.x + reach), Y(point.y + reach * tangent));
    }
    if (trail.length) {
      ctx.strokeStyle = ctx.fillStyle = theme.error;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const p of [...trail, point]) ctx.lineTo(X(p.x), Y(p.y));
      ctx.stroke();
      for (const p of trail) dot(ctx, X(p.x), Y(p.y), 3);
    }
    ctx.restore();

    // Un punto fuori scala resta sul bordo.
    ctx.fillStyle = theme.ink;
    ctx.strokeStyle = theme.surface;
    ctx.lineWidth = 2;
    dot(ctx, X(Math.max(x0, Math.min(x1, point.x))), Y(Math.max(y0, Math.min(y1, point.y))), 7);
    ctx.stroke();
  }
}

function dot(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fill();
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
