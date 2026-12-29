import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { nextGeneration } from '../core/evolution.js';
import { Pool } from '../core/layers.js';
import { traceSample } from '../core/microscope.js';
import { Network } from '../core/network.js';
import { createRandom, gaussian } from '../core/random.js';
import { Sampler } from '../core/sampler.js';
import { loadMnist, PIXELS, SIDE } from '../exercises/cifre/mnist.js';
import { normalizeDrawing } from '../exercises/cifre/normalize.js';
import { INPUTS, Race } from '../exercises/circuito/race.js';
import { trackFromSketch } from '../exercises/circuito/sketch.js';
import { createTrack, HALF, tracks } from '../exercises/circuito/track.js';
import { encode, images, inputNames, pixelAt } from '../exercises/immagine/images.js';
import { createShapes, kinds, PIXELS as SHAPE_PIXELS, randomVertices, rasterize, shrink, vertexErrors } from '../exercises/linee/shapes.js';
import { createDataset } from '../exercises/punti-2d/datasets.js';

const EPSILON = 1e-5;

// Confronta backward() con la pendenza della loss misurata spostando ogni peso.
function largestGradientError(network, x, y) {
  network.zeroGrad();
  network.forward(x);
  network.backward(y);

  const lossAt = () => {
    network.forward(x);
    return network.loss(y);
  };

  let worst = 0;
  for (const layer of network.layers) {
    for (const [params, grads] of [[layer.W, layer.gradW], [layer.b, layer.gradB]]) {
      for (let k = 0; k < params.length; k++) {
        const original = params[k];
        params[k] = original + EPSILON;
        const up = lossAt();
        params[k] = original - EPSILON;
        const down = lossAt();
        params[k] = original;
        worst = Math.max(worst, Math.abs((up - down) / (2 * EPSILON) - grads[k]));
      }
    }
  }
  return worst;
}

function randomTarget(loss, size, random) {
  const right = Math.floor(random() * size);
  return Array.from({ length: size }, (_, j) => {
    if (loss === 'ce') return j === right ? 1 : 0;
    return loss === 'bce' ? Math.round(random()) : random();
  });
}

for (const loss of ['bce', 'mse', 'ce', 'huber']) {
  for (const activation of ['tanh', 'relu', 'sigmoid']) {
    for (const sizes of [[2, 1], [2, 4, 1], [3, 5, 4, 2]]) {
      test(`gradienti corretti: ${loss} ${activation} ${sizes.join('-')}`, () => {
        const random = createRandom(7);
        for (let round = 0; round < 10; round++) {
          const network = new Network({ sizes, activation, loss, random });
          const x = Array.from({ length: sizes[0] }, () => gaussian(random));
          const y = randomTarget(loss, sizes.at(-1), random);
          const error = largestGradientError(network, x, y);
          assert.ok(error < 1e-7, `errore massimo ${error}`);
        }
      });
    }
  }
}

test('il microscopio aggiorna i pesi esattamente come trainBatch su un esempio', () => {
  const sample = { x: [0.3, -0.7], y: [1] };
  const create = () => new Network({ sizes: [2, 4, 3, 1], random: createRandom(3) });
  const slow = create();
  const fast = create();

  const phases = [...traceSample(slow, sample, () => 0.1)].map((s) => s.phase);
  fast.trainBatch([sample], 0.1);

  assert.deepEqual(phases, [
    'input', 'forward', 'forward', 'forward', 'loss',
    'backward', 'backward', 'backward', 'update',
  ]);
  slow.layers.forEach((layer, l) => {
    assert.deepEqual(layer.W, fast.layers[l].W);
    assert.deepEqual(layer.b, fast.layers[l].b);
  });
});

test('il viewer condivide i pesi ma non le attivazioni', () => {
  const network = new Network({ sizes: [2, 3, 1], random: createRandom(1) });
  const viewer = network.createViewer();
  const before = network.forward([0.5, 0.5]).slice();
  viewer.forward([-1, 1]);
  assert.deepEqual(network.output, before);
  network.trainBatch([{ x: [0.5, 0.5], y: [1] }], 0.5);
  assert.deepEqual(viewer.forward([0.2, 0.1]), network.forward([0.2, 0.1]));
});

function accuracyAfterTraining({ dataset, sizes, steps, learningRate = 0.3, activation = 'tanh', seed = 1 }) {
  const random = createRandom(seed);
  const { train, test: unseen } = createDataset(dataset, { noise: 0.03, random });
  const network = new Network({ sizes, activation, random });
  for (let s = 0; s < steps; s++) {
    const batch = Array.from({ length: 10 }, () => train[Math.floor(random() * train.length)]);
    network.trainBatch(batch, learningRate);
  }
  const correct = unseen.filter((p) => (network.forward(p.x)[0] >= 0.5) === (p.y[0] === 1));
  return correct.length / unseen.length;
}

test('impara lo XOR con uno strato nascosto', () => {
  assert.ok(accuracyAfterTraining({ dataset: 'xor', sizes: [2, 4, 1], steps: 5000 }) > 0.95);
});

test('senza strati nascosti lo XOR è impossibile: serve una sola retta', () => {
  assert.ok(accuracyAfterTraining({ dataset: 'xor', sizes: [2, 1], steps: 5000 }) < 0.8);
});

test('un’epoca del sampler contiene ogni esempio una volta', () => {
  const sampler = new Sampler([1, 2, 3, 4, 5, 6], createRandom(2));
  assert.deepEqual([...sampler.next(4), ...sampler.next(2)].sort(), [1, 2, 3, 4, 5, 6]);
  assert.equal(sampler.epoch, 1);
});

function imageError(name, waves, steps = 3000) {
  const random = createRandom(5);
  const size = 24;
  const pixels = Array.from({ length: size * size }, (_, i) => {
    const at = pixelAt(i % size, Math.floor(i / size), size);
    return { x: encode(at, waves), y: images[name].color(...at) };
  });
  const sizes = [inputNames(waves).length, 16, 16, 3];
  const network = new Network({ sizes, loss: 'mse', random });
  const sampler = new Sampler(pixels, random);
  for (let s = 0; s < steps; s++) network.trainBatch(sampler.next(32), 1);
  const total = pixels.reduce((sum, { x, y }) =>
    sum + network.forward(x).reduce((e, v, c) => e + Math.abs(v - y[c]) / 3, 0), 0);
  return total / pixels.length;
}

test('ridisegna il cuore dalle sole coordinate', () => {
  assert.ok(imageError('cuore', 0) < 0.08);
});

test('le onde negli ingressi rendono possibili gli scacchi', () => {
  assert.ok(imageError('scacchi', 0) > 0.25);
  assert.ok(imageError('scacchi', 2) < 0.08);
});

test('softmax: le uscite sono probabilità, anche con pesi enormi', () => {
  const network = new Network({ sizes: [2, 3], loss: 'ce', random: createRandom(1) });
  network.layers[0].W.forEach((w, k, W) => { W[k] = w * 1e4; });
  const output = network.forward([1, -1]);
  assert.ok(Math.abs(output.reduce((a, b) => a + b) - 1) < 1e-12);
  assert.ok(Number.isFinite(network.loss([0, 1, 0])));
});

test('inputGradient coincide con la pendenza numerica', () => {
  const random = createRandom(4);
  const network = new Network({ sizes: [3, 5, 4, 2], loss: 'ce', random });
  const x = [0.2, -0.4, 0.7];
  for (const node of [{ layer: 0, index: 2 }, { layer: 1, index: 3 }, { layer: 2, index: 1 }]) {
    network.forward(x);
    const gradient = network.inputGradient(node);
    x.forEach((value, i) => {
      const zAt = (v) => {
        network.forward(x.with(i, v));
        return network.layers[node.layer].z[node.index];
      };
      const slope = (zAt(value + EPSILON) - zAt(value - EPSILON)) / (2 * EPSILON);
      assert.ok(Math.abs(slope - gradient[i]) < 1e-7);
    });
  }
});

test('normalizeDrawing centra e ridimensiona come MNIST', () => {
  const size = 280;
  const ink = new Float32Array(size * size);
  for (let y = 10; y < 90; y++) for (let x = 200; x < 220; x++) ink[y * size + x] = 1; // barra in alto a destra
  const image = normalizeDrawing(ink, size);
  const filled = [...image.keys()].filter((i) => image[i] > 0.5);
  const rows = filled.map((i) => Math.floor(i / SIDE));
  const cols = filled.map((i) => i % SIDE);
  assert.deepEqual([Math.min(...rows), Math.max(...rows)], [4, 23]);
  assert.equal(Math.min(...cols) + Math.max(...cols), SIDE - 1);
  assert.equal(normalizeDrawing(new Float32Array(size * size), size), null);
});

const mnist = await loadMnist(async (name) =>
  new Uint8Array(gunzipSync(await readFile(new URL(`../data/mnist/${name}`, import.meta.url))))).catch(() => null);

test('riconosce le cifre mai viste', { skip: !mnist && 'manca il dataset: npm run data' }, () => {
  assert.deepEqual([mnist.train.length, mnist.test.length], [60000, 10000]);
  const random = createRandom(3);
  const network = new Network({ sizes: [PIXELS, 32, 10], activation: 'relu', loss: 'ce', random });
  const sampler = new Sampler(mnist.train, random);
  for (let s = 0; s < 600; s++) network.trainBatch(sampler.next(32), 0.1);
  const correct = mnist.test.filter(({ x, label }) => {
    const output = network.forward(x);
    return output.indexOf(Math.max(...output)) === label;
  });
  assert.ok(correct.length / mnist.test.length > 0.88);
});

test('i vertici partono sempre dallo stesso angolo e girano in senso orario', () => {
  const random = createRandom(8);
  for (const kind of Object.values(kinds)) {
    for (let n = 0; n < 300; n++) {
      const vertices = randomVertices(kind, random);
      const scores = vertices.map(kind.firstBy);
      assert.equal(Math.min(...scores), scores[0]);
      const area = vertices.reduce((sum, [x, y], i) => {
        const [nx, ny] = vertices[(i + 1) % vertices.length];
        return sum + x * ny - nx * y;
      }, 0);
      assert.ok(area > 0);
    }
  }
});

test('rasterize disegna il contorno e lascia vuoto l’interno', () => {
  const bytes = rasterize([[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]]);
  const at = (x, y) => bytes[Math.floor(y * SIDE) * SIDE + Math.floor(x * SIDE)];
  assert.ok(at(0.2, 0.5) > 200 && at(0.5, 0.2) > 200);
  assert.equal(at(0.5, 0.5), 0);
  assert.equal(at(0.02, 0.02), 0);
});

test('shrink conserva posizione e quantità di inchiostro', () => {
  const ink = new Float32Array(280 * 280);
  for (let y = 50; y < 60; y++) for (let x = 100; x < 110; x++) ink[y * 280 + x] = 1;
  const small = shrink(ink, 280);
  assert.ok(Math.abs(small[5 * SIDE + 10] - 1) < 1e-6);
  assert.ok(Math.abs(small.reduce((a, b) => a + b) - 1) < 1e-6);
});

test('trova i vertici di triangoli mai visti', () => {
  const random = createRandom(3);
  const shapes = createShapes(3300, kinds.triangoli, { missing: 0, random });
  const network = new Network({ sizes: [SHAPE_PIXELS, 32, 6], activation: 'relu', loss: 'mse', random });
  const sampler = new Sampler(shapes.slice(300), random);
  for (let s = 0; s < 700; s++) network.trainBatch(sampler.next(32), 1);
  const errors = shapes.slice(0, 300).flatMap(({ x, y }) => vertexErrors(network.forward(x), y));
  assert.ok(errors.reduce((a, b) => a + b) / errors.length < 3.5);
});

for (const activation of ['tanh', 'relu']) {
  test(`gradienti corretti con filtri e riduzione: ${activation}`, () => {
    const random = createRandom(5);
    for (let round = 0; round < 3; round++) {
      const network = new Network({ sizes: [144, 3], filters: [2, 3], activation, loss: 'ce', random });
      assert.deepEqual(network.sizes, [144, 128, 32, 12, 3, 3]);
      const x = Array.from({ length: 144 }, () => gaussian(random));
      assert.ok(largestGradientError(network, x, randomTarget('ce', 3, random)) < 1e-6);
    }
  });
}

test('un filtro calcola la stessa somma dei suoi collegamenti', () => {
  const random = createRandom(4);
  const network = new Network({ sizes: [144, 3], filters: [2, 3], activation: 'tanh', loss: 'ce', random });
  network.forward(Array.from({ length: 144 }, () => gaussian(random)));
  network.layers.filter((l) => l.kind === 'conv').forEach((layer) => {
    const input = network.inputOf(network.layers.indexOf(layer));
    layer.z.forEach((z, j) => {
      const sum = layer.links(j).reduce((total, { i, k }) => total + layer.W[k] * input[i], layer.b[layer.biasOf(j)]);
      assert.ok(Math.abs(sum - z) < 1e-9);
    });
  });
});

test('la riduzione tiene il valore più grande di ogni quadratino', () => {
  const pool = new Pool({ from: { maps: 1, side: 4 } });
  pool.combine([1, 2, 0, 0, 3, -1, 0, 5, -4, -2, 7, 7, -3, -9, 7, 6]);
  assert.deepEqual([...pool.z], [3, 5, -2, 7]);
  assert.deepEqual([...pool.toInputs([1, 0, 2, 0])].flatMap((v, i) => (v ? [[i, v]] : [])), [[4, 1], [9, 2]]);
});

test('inputGradient corrisponde alla pendenza misurata anche con i filtri', () => {
  const random = createRandom(6);
  const network = new Network({ sizes: [144, 3], filters: [2, 3], activation: 'tanh', loss: 'ce', random });
  const x = Array.from({ length: 144 }, () => gaussian(random));
  for (const node of [{ layer: 0, index: 70 }, { layer: 2, index: 5 }, { layer: 4, index: 1 }]) {
    network.forward(x);
    const gradient = network.inputGradient(node);
    for (let i = 0; i < x.length; i += 7) {
      const zAt = (shift) => {
        network.forward(x.with(i, x[i] + shift));
        return network.layers[node.layer].z[node.index];
      };
      assert.ok(Math.abs((zAt(EPSILON) - zAt(-EPSILON)) / (2 * EPSILON) - gradient[i]) < 1e-6);
    }
  }
});

test('i filtri imparano a riconoscere le cifre', { skip: !mnist && 'manca il dataset: npm run data' }, () => {
  const random = createRandom(2);
  const network = new Network({ sizes: [PIXELS, 10], filters: [8, 8], activation: 'relu', loss: 'ce', random });
  const sampler = new Sampler(mnist.train.slice(0, 10000), random);
  for (let s = 0; s < 300; s++) network.trainBatch(sampler.next(16), 0.1);
  const correct = mnist.test.slice(0, 500).filter(({ x, label }) => {
    const output = network.forward(x);
    return output.indexOf(Math.max(...output)) === label;
  });
  assert.ok(correct.length / 500 > 0.8);
});

const createBrain = (random) => new Network({ sizes: [INPUTS.length, 6, 2], activation: 'tanh', loss: 'bce', random });

function runRace(track, brains) {
  const race = new Race(track, brains);
  while (!race.finished) race.step();
  return race;
}

test('nextGeneration conserva le migliori e muta solo le copie', () => {
  const random = createRandom(1);
  const ranked = Array.from({ length: 10 }, () => createBrain(random));
  const weights = ranked.map((n) => n.layers.map((l) => [...l.W, ...l.b]));
  const next = nextGeneration(ranked, { survivors: 3, mutation: 0.2, size: 12, random });
  assert.equal(next.length, 12);
  next.slice(0, 3).forEach(({ network, parent }, i) => assert.ok(network === ranked[i] && parent === null));
  for (const { network, parent } of next.slice(3)) {
    assert.ok(ranked.indexOf(parent) < 3);
    assert.notDeepEqual([...network.layers[0].W], [...parent.layers[0].W]);
  }
  assert.deepEqual(ranked.map((n) => n.layers.map((l) => [...l.W, ...l.b])), weights);
});

test('i tratti dei circuiti non si toccano fra loro', () => {
  for (const { points } of Object.values(tracks)) {
    const { center, length } = createTrack(points);
    center.forEach(([ax, ay], i) => center.forEach(([bx, by], j) => {
      const apart = (Math.min(Math.abs(i - j), center.length - Math.abs(i - j)) * length) / center.length;
      if (apart > 250) assert.ok(Math.hypot(ax - bx, ay - by) > 2 * HALF + 20);
    }));
  }
});

test('la strada percorsa cresce lungo il circuito e si azzera al traguardo', () => {
  const track = createTrack(tracks.misto.points);
  const positions = track.center.map(([x, y]) => track.position(x, y));
  const last = positions.length - 1;
  for (let i = 10; i < last; i += 10) assert.ok(positions[i] > positions[i - 10]);
  assert.ok(positions[0] < 20 && positions[last] > track.length - 30);
});

test('la stessa rete ottiene sempre lo stesso punteggio', () => {
  const track = createTrack(tracks.ovale.points);
  const brain = { network: createBrain(createRandom(5)), parent: null };
  assert.equal(runRace(track, [brain]).cars[0].distance, runRace(track, [brain]).cars[0].distance);
});

test('l’evoluzione impara a completare un giro senza mai peggiorare', () => {
  const random = createRandom(2);
  const track = createTrack(tracks.ovale.points);
  let brains = Array.from({ length: 30 }, () => ({ network: createBrain(random), parent: null }));
  let best = 0;
  for (let g = 0; g < 10; g++) {
    const { ranking } = runRace(track, brains);
    assert.ok(ranking[0].distance >= best);
    best = ranking[0].distance;
    brains = nextGeneration(ranking.map((car) => car.network), { survivors: 4, mutation: 0.3, random });
  }
  assert.ok(best > track.length);
});

// Tratto a mano libera attorno a (500, 310), con un po' di tremolio.
function handDrawn({ turns = 1, radius = () => 1, random = createRandom(9) } = {}) {
  return Array.from({ length: 200 }, (_, i) => {
    const angle = (2 * Math.PI * turns * i) / 199;
    const r = radius(angle);
    return [500 + 380 * r * Math.cos(angle) + 6 * random(), 310 + 220 * r * Math.sin(angle) + 6 * random()];
  });
}

test('un disegno diventa un circuito percorribile, anche se supera la partenza', () => {
  const expected = trackFromSketch(handDrawn()).track.length;
  for (const turns of [0.93, 1.08]) {
    const { track, error } = trackFromSketch(handDrawn({ turns }));
    assert.equal(error, undefined);
    assert.ok(Math.abs(track.length - expected) < 0.05 * expected);
    assert.ok(track.center.every(([x, y]) => track.room(x, y) > HALF - 8));
    const positions = track.center.map(([x, y]) => track.position(x, y));
    for (let i = 5; i < positions.length - 1; i += 5) assert.ok(positions[i] > positions[i - 5]);
  }
});

test('i disegni non validi sono rifiutati con un motivo', () => {
  assert.match(trackFromSketch([[10, 10]]).error, /trascina/);
  assert.match(trackFromSketch(handDrawn({ radius: () => 0.2 })).error, /corta/);
  const eight = Array.from({ length: 200 }, (_, i) => {
    const t = (2 * Math.PI * i) / 200;
    return [500 + 380 * Math.sin(t), 310 + 220 * Math.sin(2 * t)];
  });
  assert.match(trackFromSketch(eight).error, /incrocia/);
});
