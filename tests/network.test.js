import assert from 'node:assert/strict';
import { test } from 'node:test';
import { traceSample } from '../core/microscope.js';
import { Network } from '../core/network.js';
import { createRandom, gaussian } from '../core/random.js';
import { Sampler } from '../core/sampler.js';
import { encode, images, inputNames, pixelAt } from '../exercises/immagine/images.js';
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

for (const loss of ['bce', 'mse']) {
  for (const activation of ['tanh', 'relu', 'sigmoid']) {
    for (const sizes of [[2, 1], [2, 4, 1], [3, 5, 4, 2]]) {
      test(`gradienti corretti: ${loss} ${activation} ${sizes.join('-')}`, () => {
        const random = createRandom(7);
        for (let round = 0; round < 10; round++) {
          const network = new Network({ sizes, activation, loss, random });
          const x = Array.from({ length: sizes[0] }, () => gaussian(random));
          const y = Array.from({ length: sizes.at(-1) }, () => (loss === 'bce' ? Math.round(random()) : random()));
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
