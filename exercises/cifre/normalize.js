import { PIXELS, SIDE } from './mnist.js';

const BOX = 20; // in MNIST la cifra sta in 20 × 20, con il baricentro al centro
const SAMPLES = 4; // campioni per lato in ogni pixel di arrivo

// Prepara un disegno come le immagini di MNIST: ritaglia, riduce e centra.
// ink: opacità da 0 a 1, size × size. Restituisce null se il disegno è vuoto.
export function normalizeDrawing(ink, size) {
  let [left, right, top, bottom] = [size, -1, size, -1];
  let [mass, massX, massY] = [0, 0, 0];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = ink[y * size + x];
      if (v <= 0.05) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      mass += v;
      massX += v * (x + 0.5);
      massY += v * (y + 0.5);
    }
  }
  if (!mass) return null;

  const scale = Math.max(right - left + 1, bottom - top + 1) / BOX; // pixel del disegno per pixel finale
  const [centerX, centerY] = [massX / mass, massY / mass];

  const result = new Float32Array(PIXELS);
  for (let row = 0; row < SIDE; row++) {
    for (let col = 0; col < SIDE; col++) {
      let sum = 0;
      for (let s = 0; s < SAMPLES * SAMPLES; s++) {
        const x = Math.floor(centerX + (col + ((s % SAMPLES) + 0.5) / SAMPLES - SIDE / 2) * scale);
        const y = Math.floor(centerY + (row + (Math.floor(s / SAMPLES) + 0.5) / SAMPLES - SIDE / 2) * scale);
        if (x >= 0 && x < size && y >= 0 && y < size) sum += ink[y * size + x];
      }
      result[row * SIDE + col] = sum / SAMPLES ** 2;
    }
  }
  return result;
}
