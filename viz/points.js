import { theme } from './canvas.js';

// Classe 1 = cerchio, classe 0 = rombo. Pieni i punti di training, vuoti quelli di test.
export function drawPoints(ctx, X, Y, { train, test }) {
  for (const [points, filled] of [[test, false], [train, true]]) {
    for (const { at, y: [label] } of points) {
      const [x, y] = [X(at[0]), Y(at[1])];
      const color = label ? theme.positive : theme.negative;
      ctx.beginPath();
      if (label) {
        ctx.arc(x, y, 3.6, 0, 2 * Math.PI);
      } else {
        ctx.moveTo(x, y - 4.6);
        ctx.lineTo(x + 4.6, y);
        ctx.lineTo(x, y + 4.6);
        ctx.lineTo(x - 4.6, y);
        ctx.closePath();
      }
      ctx.fillStyle = filled ? color : theme.surface;
      ctx.strokeStyle = filled ? theme.surface : color;
      ctx.lineWidth = filled ? 1 : 1.6;
      ctx.fill();
      ctx.stroke();
    }
  }
}

// Loss media e quota di risposte giuste.
export function evaluate(viewer, samples) {
  let loss = 0;
  let correct = 0;
  for (const { x, y } of samples) {
    const [output] = viewer.forward(x);
    loss += viewer.loss(y);
    if ((output >= 0.5) === (y[0] === 1)) correct++;
  }
  return { loss: loss / samples.length, accuracy: correct / samples.length };
}
