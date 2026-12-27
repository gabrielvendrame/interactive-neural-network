import { gaussian, shuffle } from '../../core/random.js';

// Ogni generatore restituisce il punto i di n per la classe 0 o 1.
const generators = {
  nuvole(label, i, n, random) {
    const centre = label ? 0.45 : -0.45;
    return [centre + gaussian(random) * 0.16, centre + gaussian(random) * 0.16];
  },
  cerchi(label, i, n, random) {
    const radius = label ? 0.35 * Math.sqrt(random()) : 0.65 + 0.25 * random();
    const angle = 2 * Math.PI * random();
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  },
  xor(label, i, n, random) {
    const x = 0.08 + 0.82 * random();
    const y = 0.08 + 0.82 * random();
    const flip = i % 2 ? 1 : -1;
    return [x * flip, y * flip * (label ? 1 : -1)];
  },
  spirali(label, i, n, random) {
    const t = i / n;
    const angle = 1.5 * 2 * Math.PI * t + (label ? Math.PI : 0);
    const radius = 0.08 + 0.84 * t;
    return [radius * Math.sin(angle), radius * Math.cos(angle)];
  },
};

export const datasets = {
  nuvole: 'Nuvole',
  cerchi: 'Cerchi',
  xor: 'XOR',
  spirali: 'Spirali',
};

// 70% dei punti per addestrare, 30% per verificare.
export function createDataset(name, { noise, random, perClass = 150 }) {
  const points = [];
  for (const label of [0, 1]) {
    for (let i = 0; i < perClass; i++) {
      const [x, y] = generators[name](label, i, perClass, random);
      const at = [x + gaussian(random) * noise, y + gaussian(random) * noise];
      points.push({ at, x: at, y: [label] });
    }
  }
  shuffle(points, random);
  const split = Math.round(points.length * 0.7);
  return { train: points.slice(0, split), test: points.slice(split) };
}
