// Un'immagine è una funzione: da (x, y) in [-1, 1] a un colore [r, g, b] in [0, 1].
const hex = (code) => [1, 3, 5].map((i) => parseInt(code.slice(i, i + 2), 16) / 255);
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

const CREAM = hex('#fff3dc');
const RED = hex('#e0314b');
const SKY = hex('#2b3a67');
const YELLOW = hex('#ffcc33');
const DARK = hex('#33261d');
const DUSK = hex('#f58a4b');
const SUN = hex('#fff0a8');
const SEA = hex('#1c5d7a');
const GREEN = hex('#1f7a5c');

export const images = {
  cuore: {
    label: 'Cuore',
    color(x, y) {
      const u = x * 1.45;
      const v = y * 1.45 + 0.15;
      return (u * u + v * v - 1) ** 3 - u * u * v ** 3 < 0 ? RED : CREAM;
    },
  },
  faccina: {
    label: 'Faccina',
    color(x, y) {
      const r = Math.hypot(x, y);
      if (r > 0.85) return SKY;
      if (Math.hypot(Math.abs(x) - 0.32, y - 0.25) < 0.13) return DARK;
      if (y < -0.12 && r > 0.42 && r < 0.6) return DARK;
      return YELLOW;
    },
  },
  tramonto: {
    label: 'Tramonto',
    color(x, y) {
      if (y < -0.25) return blend(SEA, SKY, (-0.25 - y) / 0.75);
      if (Math.hypot(x - 0.2, y + 0.05) < 0.35) return SUN;
      return blend(DUSK, SKY, (y + 0.25) / 1.25);
    },
  },
  scacchi: {
    label: 'Scacchi',
    color: (x, y) => ((Math.floor(x * 2.5 + 10) + Math.floor(y * 2.5 + 10)) % 2 ? GREEN : CREAM),
  },
};

// Coordinate del centro del pixel (col, row) in una griglia size × size.
export const pixelAt = (col, row, size) => [
  ((col + 0.5) / size) * 2 - 1,
  1 - ((row + 0.5) / size) * 2,
];

// Aggiunge a (x, y) onde sempre più fitte: aiutano la rete a vedere i dettagli.
export function encode([x, y], waves) {
  const inputs = [x, y];
  for (let k = 0; k < waves; k++) {
    const f = Math.PI * 2 ** k;
    inputs.push(Math.sin(f * x), Math.cos(f * x), Math.sin(f * y), Math.cos(f * y));
  }
  return inputs;
}

export function inputNames(waves) {
  const names = ['x', 'y'];
  for (let k = 0; k < waves; k++) {
    const n = 2 ** k === 1 ? '' : 2 ** k;
    names.push(`sin ${n}x`, `cos ${n}x`, `sin ${n}y`, `cos ${n}y`);
  }
  return names;
}
