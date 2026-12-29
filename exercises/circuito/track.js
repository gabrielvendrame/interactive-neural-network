export const WIDTH = 1000;
export const HEIGHT = 620;
export const HALF = 34; // metà larghezza della pista
const CELL = 4; // lato delle caselle della mappa delle distanze

export const tracks = {
  ovale: {
    label: 'Ovale',
    points: [[260, 120], [740, 120], [900, 310], [740, 500], [260, 500], [100, 310]],
  },
  misto: {
    label: 'Misto',
    points: [[130, 460], [110, 230], [240, 100], [400, 150], [470, 290], [600, 310], [680, 160], [820, 90], [915, 220], [870, 430], [700, 530], [400, 510], [240, 550]],
  },
  tornanti: {
    label: 'Tornanti',
    points: [[90, 480], [90, 170], [185, 75], [280, 170], [285, 340], [370, 430], [455, 340], [460, 170], [555, 75], [650, 170], [660, 300], [760, 350], [860, 280], [935, 380], [880, 520], [700, 550], [200, 560]],
  },
};

// Circuito chiuso che passa per i punti dati, con la distanza dal centro
// già calcolata per ogni casella: i sensori diventano semplici letture.
// perCurve: punti da creare fra due punti dati.
export function createTrack(points, perCurve = 24) {
  const center = smooth(points, perCurve);
  const count = center.length;
  const steps = center.map((p, i) => distance(p, center[(i + 1) % count]));
  const length = steps.reduce((a, b) => a + b, 0);
  const along = steps.map((_, i) => steps.slice(0, i).reduce((a, b) => a + b, 0));

  const columns = WIDTH / CELL;
  const rows = HEIGHT / CELL;
  const toCenter = new Float32Array(columns * rows);
  const nearest = new Uint16Array(columns * rows);
  for (let k = 0; k < toCenter.length; k++) {
    const p = [((k % columns) + 0.5) * CELL, (Math.floor(k / columns) + 0.5) * CELL];
    let best = Infinity;
    for (let i = 0; i < count; i++) {
      const d = distance(p, center[i]);
      if (d < best) [best, nearest[k]] = [d, i];
    }
    toCenter[k] = best;
  }

  const cellAt = (x, y) => {
    if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return -1;
    return Math.floor(y / CELL) * columns + Math.floor(x / CELL);
  };
  const [first, second] = center;
  return {
    center,
    length,
    start: { x: first[0], y: first[1], angle: Math.atan2(second[1] - first[1], second[0] - first[0]) },
    // Spazio libero fino al bordo: negativo fuori pista.
    room(x, y) {
      const k = cellAt(x, y);
      return k < 0 ? -HALF : HALF - toCenter[k];
    },
    // Strada percorsa lungo il circuito, da 0 a length.
    position(x, y) {
      const k = cellAt(x, y);
      return k < 0 ? 0 : along[nearest[k]];
    },
  };
}

export const distance = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, ay - by);

// Curva chiusa di Catmull-Rom.
function smooth(points, perCurve) {
  const n = points.length;
  return points.flatMap((p1, i) => {
    const [p0, p2, p3] = [points[(i + n - 1) % n], points[(i + 1) % n], points[(i + 2) % n]];
    return Array.from({ length: perCurve }, (_, s) => {
      const t = s / perCurve;
      return [0, 1].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t
        + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t ** 2
        + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t ** 3));
    });
  });
}
