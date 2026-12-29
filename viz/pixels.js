import { mix, prepareCanvas, rgb, signedColor, theme } from './canvas.js';

// Disegna un'immagine di valori da 0 a 1 in un quadrato.
export function drawInk(ctx, pixels, { x = 0, y = 0, size }) {
  const side = Math.sqrt(pixels.length);
  const cell = size / side;
  pixels.forEach((value, i) => {
    if (!value) return;
    ctx.fillStyle = rgb(mix(theme.surface, theme.ink, value));
    ctx.fillRect(x + (i % side) * cell, y + Math.floor(i / side) * cell, cell + 0.5, cell + 0.5);
  });
}

// Mostra l'effetto di ogni pixel su un neurone: blu lo spinge su, rosso giù.
export function drawInfluence(canvas, gradient) {
  const { ctx, width } = prepareCanvas(canvas);
  if (!gradient) return;
  const side = Math.sqrt(gradient.length);
  const cell = width / side;
  const largest = Math.max(1e-9, ...gradient.map(Math.abs));
  gradient.forEach((value, i) => {
    ctx.fillStyle = rgb(signedColor(value / largest));
    ctx.fillRect((i % side) * cell, Math.floor(i / side) * cell, cell + 0.5, cell + 0.5);
  });
}

export const pixelNames = (side) => Array.from({ length: side * side }, (_, i) =>
  `pixel riga ${Math.floor(i / side) + 1}, col. ${(i % side) + 1}`);

// Al massimo count elementi, presi a distanza regolare.
export function spread(items, count) {
  const stride = Math.max(1, Math.floor(items.length / count));
  return items.filter((_, i) => i % stride === 0).slice(0, count);
}
