import { ByteImage } from '../../core/byte-image.js';

export const SIDE = 28;
export const PIXELS = SIDE * SIDE;
const THICKNESS = 2.4; // come il tratto del riquadro da disegno

// firstBy indica il vertice da cui partire: la rete ha bisogno di un ordine fisso.
export const kinds = {
  triangoli: { label: 'Triangoli', one: 'triangolo', sides: 3, firstBy: ([, y]) => y },
  quadrilateri: { label: 'Quadrilateri', one: 'quadrilatero', sides: 4, firstBy: ([x, y]) => x + y },
};

// Vertici in [0, 1] con y verso il basso, in senso orario attorno a un centro.
export function randomVertices({ sides, firstBy }, random) {
  const between = (min, max) => min + (max - min) * random();
  const inside = (v) => Math.max(0.05, Math.min(0.95, v));
  const [cx, cy] = [between(0.38, 0.62), between(0.38, 0.62)];
  const turn = between(0, 2 * Math.PI);
  const vertices = Array.from({ length: sides }, (_, i) => {
    const angle = turn + ((2 * Math.PI) / sides) * (i + between(-0.22, 0.22));
    const radius = between(0.18, 0.42);
    return [inside(cx + radius * Math.cos(angle)), inside(cy + radius * Math.sin(angle))];
  });
  const scores = vertices.map(firstBy);
  const first = scores.indexOf(Math.min(...scores));
  return vertices.map((_, i) => vertices[(first + i) % sides]);
}

function distanceToSide(x, y, [ax, ay], [bx, by]) {
  const [dx, dy] = [bx - ax, by - ay];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

// Contorno su una griglia SIDE × SIDE. missing: quota di pixel cancellati.
export function rasterize(vertices, { missing = 0, random = Math.random } = {}) {
  const corners = vertices.map(([x, y]) => [x * SIDE, y * SIDE]);
  const bytes = new Uint8Array(PIXELS);
  for (let i = 0; i < PIXELS; i++) {
    let nearest = Infinity;
    for (let s = 0; s < corners.length; s++) {
      nearest = Math.min(nearest, distanceToSide(
        (i % SIDE) + 0.5, Math.floor(i / SIDE) + 0.5, corners[s], corners[(s + 1) % corners.length]));
    }
    const ink = Math.min(1, THICKNESS / 2 + 0.5 - nearest);
    if (ink > 0 && random() >= missing) bytes[i] = ink * 255;
  }
  return bytes;
}

export function createShapes(count, kind, { missing, random }) {
  return Array.from({ length: count }, () => {
    const vertices = randomVertices(kind, random);
    return new ByteImage(rasterize(vertices, { missing, random }), vertices.flat());
  });
}

// Distanza in pixel fra ogni vertice previsto e quello giusto.
export function vertexErrors(output, target) {
  return Array.from({ length: target.length / 2 }, (_, i) =>
    SIDE * Math.hypot(output[2 * i] - target[2 * i], output[2 * i + 1] - target[2 * i + 1]));
}

// Riduce un disegno size × size a SIDE × SIDE facendo la media.
export function shrink(ink, size) {
  const cell = size / SIDE;
  const result = new Float32Array(PIXELS);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      result[Math.floor(y / cell) * SIDE + Math.floor(x / cell)] += ink[y * size + x] / cell ** 2;
    }
  }
  return result;
}
