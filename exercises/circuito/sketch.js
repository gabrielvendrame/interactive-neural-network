import { createTrack, distance, HALF, HEIGHT, WIDTH } from './track.js';

const MARGIN = HALF + 8; // dal bordo del riquadro
const SPACING = 24; // fra due punti dopo il ricampionamento
const SHORTEST = 900;
const TIGHTEST = 42; // raggio minimo delle curve
const CLEARANCE = 2 * HALF + 10; // fra due tratti diversi della pista

// Trasforma un tratto a mano libera in un circuito chiuso.
// Restituisce { track } oppure { error } con il motivo.
export function trackFromSketch(stroke) {
  if (stroke.length < 3) return { error: 'Tieni premuto e trascina per disegnare tutto il giro.' };
  const clamped = stroke.map(([x, y]) => [
    Math.max(MARGIN, Math.min(WIDTH - MARGIN, x)),
    Math.max(MARGIN, Math.min(HEIGHT - MARGIN, y)),
  ]);
  let points = resample(trimOverlap(clamped));
  if (points.length * SPACING < SHORTEST) return { error: 'La pista è troppo corta: disegna un giro più grande.' };

  // Leviga il tremolio della mano, e di più se restano curve troppo strette.
  for (let round = 0; round < 60 && (round < 4 || tightest(points) < TIGHTEST); round++) {
    points = points.map((p, i) => {
      const [before, after] = [points.at(i - 1), points[(i + 1) % points.length]];
      return [0, 1].map((c) => p[c] / 2 + (before[c] + after[c]) / 4);
    });
  }
  points = resample(points);
  if (tooClose(points)) return { error: 'La pista si incrocia o passa troppo vicino a se stessa.' };
  return { track: createTrack(points, 3) };
}

// Se il tratto supera la partenza, lo taglia dove ci ripassa vicino.
function trimOverlap(stroke) {
  let end = stroke.length - 1;
  for (let i = Math.ceil(stroke.length * 0.65); i < stroke.length; i++) {
    if (distance(stroke[i], stroke[0]) < distance(stroke[end], stroke[0])) end = i;
  }
  return distance(stroke[end], stroke[0]) < 2 * HALF ? stroke.slice(0, end + 1) : stroke;
}

// Punti a distanza regolare lungo la linea chiusa.
function resample(line) {
  const closed = [...line, line[0]];
  const lengths = line.map((p, i) => distance(p, closed[i + 1]));
  const total = lengths.reduce((a, b) => a + b, 0);
  const count = Math.max(3, Math.round(total / SPACING));
  let i = 0;
  let passed = 0;
  return Array.from({ length: count }, (_, n) => {
    const target = (n * total) / count;
    while (i < line.length - 1 && passed + lengths[i] < target) passed += lengths[i++];
    const t = lengths[i] ? (target - passed) / lengths[i] : 0;
    return [0, 1].map((c) => line[i][c] + (closed[i + 1][c] - line[i][c]) * t);
  });
}

// Raggio della curva più stretta: cerchio per un punto e i due vicini.
function tightest(points) {
  return Math.min(...points.map((b, i) => {
    const [a, c] = [points.at(i - 2), points[(i + 2) % points.length]];
    const doubleArea = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    return (distance(a, b) * distance(b, c) * distance(a, c)) / (2 * doubleArea + 1e-9);
  }));
}

function tooClose(points) {
  const far = Math.ceil(160 / SPACING);
  return points.some((p, i) => points.some((q, j) => {
    const apart = Math.min(Math.abs(i - j), points.length - Math.abs(i - j));
    return apart > far && distance(p, q) < CLEARANCE;
  }));
}
