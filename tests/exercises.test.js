import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { best, Agent } from '../core/q-learning.js';
import { losses } from '../core/network.js';
import { createRandom } from '../core/random.js';
import { exercises, kinds, questions } from '../exercises/list.js';
import { createTrack, tracks } from '../exercises/circuito/track.js';
import { Driver } from '../exercises/rinforzo/driver.js';
import { GridWorld, PRIZES, START } from '../guida/grid-world.js';

globalThis.document = { createElement: () => ({}) };
const { lessons } = await import('../guida/lessons.js');
const { createPopulation, evolve, fitness } = await import('../guida/lessons/evolution.js');

const at = (path) => new URL(`../${path}`, import.meta.url);

test('ogni cartella di esercizio ha la sua scheda, e viceversa', () => {
  const folders = readdirSync(at('exercises'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  assert.deepEqual(exercises.map((e) => e.path).sort(), folders.sort());
  for (const { path } of exercises) assert.ok(existsSync(at(`exercises/${path}/index.html`)), path);
});

test('ogni scheda è completa: tre etichette, racconto, concetti e cose da provare', () => {
  for (const exercise of exercises) {
    for (const question of Object.keys(questions)) assert.ok(kinds[exercise[question]], `${exercise.path}: ${question}`);
    assert.ok(exercise.story && exercise.subtitle, exercise.path);
    assert.ok(exercise.concepts.length >= 4 && exercise.steps.length >= 3, exercise.path);
  }
});

test('i rimandi delle schede portano a tappe esistenti', () => {
  const inAbout = [...readFileSync(at('viz/about.js'), 'utf8').match(/const LESSONS = \{([^}]+)\}/)[1].matchAll(/: '([^']+)'/g)].map(([, a]) => a);
  const inConcepts = exercises.flatMap(({ concepts }) => concepts.flatMap(([, , lesson]) => lesson ?? []));
  for (const address of [...inAbout, ...inConcepts]) {
    const [id, number = '1'] = address.split('/');
    assert.ok(lessons.find((l) => l.id === id)?.beats[number - 1], address);
  }
});

test('grid world: con molta exploration trova il premio grande, senza si ferma a quello piccolo', () => {
  const prizes = (exploration) => Array.from({ length: 20 }, (_, seed) => {
    const world = new GridWorld(createRandom(seed + 1));
    for (let i = 0; i < 200; i++) world.run({ exploration, discount: 0.9 });
    return world.plan.prize;
  });
  assert.ok(prizes(1).every((p) => p === 10));
  assert.ok(prizes(0).filter((p) => p === 1).length >= 16);
});

test('grid world: la correzione del voto segue la regola del Q-learning', () => {
  const world = new GridWorld(createRandom(1));
  world.values[START + 1][0] = 4; // voto migliore nella casella di arrivo
  world.move(1, 0.5);
  assert.equal(world.values[START][1], 0.5 * (0 + 0.5 * 4 - 0));
  assert.ok(!(START in PRIZES));
});

test('evolution: senza mutation la fitness resta ferma, con la mutation arriva alla stella', () => {
  const top = (population) => Math.max(...population.map(({ network }) => fitness(network)));
  const after = (mutation, generations) => {
    const random = createRandom(3);
    let population = createPopulation(random);
    const first = top(population);
    for (let i = 0; i < generations; i++) population = evolve(population, mutation, random);
    return [first, top(population)];
  };
  const [first, last] = after(0, 5);
  assert.equal(first, last);
  assert.ok(after(0.12, 25)[1] > 95);
});

test('huber: il gradient è la differenza, limitata a ±1, e un target NaN non corregge', () => {
  const { delta, value } = losses.huber;
  assert.deepEqual([[0.4, 0], [9, 0], [-9, 0], [3, NaN]].map(([a, y]) => delta(a, y)), [0.4, 1, -1, 0]);
  assert.equal(value(3, 3, NaN), 0);
});

test('agent: impara che una mossa vale più dell’altra', () => {
  const agent = new Agent({ sizes: [1, 8, 2], activation: 'relu', random: createRandom(2) });
  for (let i = 0; i < 1500; i++) {
    const action = i % 2;
    agent.remember({ state: [1], action, reward: action, next: null });
    agent.learn({ learningRate: 0.05, discount: 0.9 });
  }
  assert.equal(agent.act([1], 0).action, 1);
  assert.equal(best([0.1, 0.9, 0.3]), 1);
});

test('driver: provando impara a completare un giro, e nella prova d’esame non impara', () => {
  const settings = { exploration: 'auto', discount: 0.95, penalty: 1 };
  const driver = new Driver(createTrack(tracks.misto.points), settings, createRandom(11));
  const run = (options) => {
    driver.start(options);
    while (!driver.finished) driver.step();
    return driver.laps;
  };
  let laps = 0;
  while (laps < 1 && driver.episode < 80) laps = run();
  assert.ok(laps >= 1, `giri: ${laps}`);
  const before = driver.agent.updates;
  run({ exam: true });
  assert.equal(driver.agent.updates, before);
});
