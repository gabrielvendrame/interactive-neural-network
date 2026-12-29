import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

// Alcuni moduli creano un canvas appena caricati: qui basta un segnaposto.
globalThis.document = { createElement: () => ({}) };
const { lessons } = await import('../guida/lessons.js');
const { valleys } = await import('../guida/lessons/descent.js');
const { convolve, createFilter, sides, square, VERTICAL } = await import('../guida/lessons/convolution.js');
const { createMap, pool } = await import('../guida/lessons/pooling.js');
const { createTrainer } = await import('../guida/lessons/epoch.js');

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function assertExists(address) {
  const [id, number = '1'] = address.split('/');
  const lesson = lessons.find((l) => l.id === id);
  assert.ok(lesson?.beats[number - 1], `lezione inesistente: ${address}`);
}

test('i rimandi al tour portano a tappe esistenti', () => {
  const pages = ['viz/layout.js', ...readdirSync(new URL('../exercises', import.meta.url), { withFileTypes: true })
    .filter((entry) => entry.isDirectory()).map(({ name }) => `exercises/${name}/main.js`), 'exercises/cifre/digits.js'];
  const links = pages.flatMap((page) => [...read(page).matchAll(/\blearn\('([^']+)'/g)]);
  const phases = read('viz/lab.js').match(/const LESSONS = \{([^}]+)\}/)[1].matchAll(/: '([^']+)'/g);
  const terms = lessons.at(-1).stage.matchAll(/href="#([^"]+)"/g);
  const all = [...links, ...phases, ...terms].map(([, address]) => address);
  assert.ok(all.length > 30);
  all.forEach(assertExists);
});

test('ogni prova ha un controllo e un commento finale', () => {
  for (const { id, beats } of lessons) {
    for (const { task, done, after } of beats) {
      assert.equal(Boolean(task), Boolean(done && after), id);
    }
  }
});

test('gradient descent: le pendenze coincidono con quelle numeriche', () => {
  const h = 1e-5;
  for (const { loss, gradient } of Object.values(valleys)) {
    for (const w of [-4, -1, 0.5, 3]) {
      assert.ok(Math.abs((loss(w + h) - loss(w - h)) / (2 * h) - gradient(w)) < 1e-6);
    }
  }
});

test('convolution: ogni filter accende solo i lati che cerca', () => {
  const horizontal = [-1, -1, -1, 1, 1, 1, -1, -1, -1];
  assert.deepEqual(sides(convolve(createFilter(horizontal), square()), 10), { horizontal: 3, vertical: 0 });
  assert.deepEqual(sides(convolve(createFilter(VERTICAL), square()), 10), { horizontal: 0, vertical: 3 });
});

test('pooling: lo spostamento di una casella non cambia il risultato, quello di due sì', () => {
  for (const kind of ['max', 'average']) {
    assert.deepEqual(pool(kind, createMap(1)), pool(kind, createMap(0)));
    assert.notDeepEqual(pool(kind, createMap(2)), pool(kind, createMap(0)));
  }
});

test('epoch: con batch size 1 la rete impara più che con 60', () => {
  const lossAfterEpoch = (batch) => {
    const trainer = createTrainer(batch);
    for (let i = 0; i < 60 / batch; i++) trainer.train(trainer.next());
    return trainer.loss();
  };
  assert.ok(lossAfterEpoch(1) < lossAfterEpoch(60));
});
