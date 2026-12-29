import { format, prepareCanvas, signedColor } from '../../viz/canvas.js';
import { runLab } from '../../viz/lab.js';
import { segmented } from '../../viz/layout.js';
import { loadMnist, PIXELS, SIDE } from './mnist.js';
import { normalizeDrawing } from './normalize.js';
import { DrawingPad } from './pad.js';

const $ = (id) => document.getElementById(id);
const DIGITS = Array.from({ length: 10 }, (_, digit) => String(digit));
const AMOUNTS = { 500: '500', 5000: '5.000', 60000: '60.000' };

const config = { amount: 60000 };
let data; // { train, test }
let studied; // immagini usate per addestrare
let checked; // immagini usate per misurare
let pad;
let lastViewer;

const best = (output) => output.indexOf(Math.max(...output));
const percent = (value) => `${format(value * 100, 0)}%`;
const every = (samples, count) => {
  const stride = Math.max(1, Math.floor(samples.length / count));
  return samples.filter((_, i) => i % stride === 0).slice(0, count);
};

try {
  data = await loadMnist(fetchBytes);
  start();
} catch (error) {
  console.error(error);
  document.body.innerHTML = `<main class="menu"><h1>Mancano le immagini delle cifre</h1>
    <p>Scaricale con <code>npm run data</code> nella cartella del progetto (circa 12 MB), poi ricarica la pagina.</p>
    <p><a href="../../index.html">Tutti gli esercizi</a></p></main>`;
}

async function fetchBytes(name) {
  const response = await fetch(`../../data/mnist/${name}`);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function start() {
  runLab({
    title: 'Cifre scritte a mano',
    subtitle: 'Disegna un numero: la rete prova a leggerlo.',
    loss: 'ce',
    defaults: { hidden: [32], activation: 'relu', learningRate: 0.1, batchSize: 32 },
    limits: { neurons: 32, batch: 64 },
    series: { train: 'Addestramento', test: 'Verifica' },
    graphHeight: 560,
    measureEvery: 400,

    dataControls: `
      <span>Immagini da studiare</span>
      ${segmented('amount', 'Immagini da studiare', AMOUNTS, String(config.amount))}
      <p class="hint muted">Con poche immagini la rete le impara a memoria e sbaglia su quelle nuove.</p>`,

    view: `
      <h2>Disegna qui un numero</h2>
      <canvas id="pad" role="img" aria-label="Riquadro per disegnare una cifra"></canvas>
      <p class="readout" id="readout"></p>
      <div class="actions">
        <button id="clear">Cancella</button>
        <button id="random">Una a caso</button>
        <button id="mistake">Trova un errore</button>
      </div>
      <div id="bars" class="bars" aria-label="Probabilità di ogni cifra"></div>
      <h2 id="reason-title"></h2>
      <canvas id="reason" class="reason" role="img" aria-label="Effetto di ogni pixel sul neurone selezionato"></canvas>
      <p class="hint muted">Blu: inchiostro qui lo spinge su. Rosso: lo spinge giù.</p>`,

    setup({ reload, pick }) {
      pad = new DrawingPad($('pad'), (ink, size) => {
        pick({ x: normalizeDrawing(ink, size) ?? new Float32Array(PIXELS), drawn: true });
      });
      $('amount').addEventListener('change', (e) => {
        config.amount = Number(e.target.value);
        reload();
      });
      $('clear').addEventListener('click', () => {
        pad.clear();
        pick({ x: new Float32Array(PIXELS), drawn: true });
      });
      $('random').addEventListener('click', () => pick(randomTest()));
      $('mistake').addEventListener('click', () => {
        const wrong = findMistake();
        if (wrong) pick(wrong);
      });
    },

    load() {
      studied = data.train.slice(0, config.amount);
      checked = { train: every(studied, 500), test: every(data.test, 1000) };
      const inputs = Array.from({ length: PIXELS }, (_, i) =>
        `pixel riga ${Math.floor(i / SIDE) + 1}, col. ${(i % SIDE) + 1}`);
      return { samples: studied, names: { inputs, outputs: DIGITS, grid: SIDE }, probe: randomTest() };
    },

    encode: ({ x }) => x,

    measure(viewer) {
      lastViewer = viewer;
      const train = evaluate(viewer, checked.train);
      const test = evaluate(viewer, checked.test);
      return {
        point: { train: train.loss, test: test.loss },
        stats: { 'Corretti, già viste': percent(train.accuracy), 'Corretti, mai viste': `${format(test.accuracy * 100, 1)}%` },
      };
    },

    draw({ viewer, network, selected, trace, marker, name }) {
      viewer.forward(marker.x);
      pad.draw(marker);
      // Nel microscopio le probabilità compaiono solo quando sono state calcolate.
      const ready = !trace || trace.forwardTo === network.layers.length - 1;
      drawBars(ready ? (trace ? network : viewer).output : null);
      $('reason-title').textContent = selected.layer < 0 ? 'Scegli un neurone' : `Cosa cerca: ${name}`;
      drawReason(selected.layer < 0 ? null : viewer.inputGradient(selected));
    },

    texts: {
      probe: 'I nodi mostrano come la rete legge l’immagine nel riquadro. Dai 784 pixel partono solo i collegamenti più influenti: clicca un neurone per vederne di più.',
      noHidden: 'Nessuno strato nascosto: ogni cifra ha un solo stampo di pixel.',
      input: ({ label }) => `Un ${label} scritto a mano: 784 pixel, da 0 (vuoto) a 1 (inchiostro pieno).`,
      loss: (output, { label }) => `La rete dice ${best(output)}, la risposta giusta è ${label}, a cui ha dato il ${percent(output[label])}.`,
      outputError: (output, { label }) => `Per ogni cifra: δ = probabilità prevista − probabilità giusta, cioè 1 per il ${label} e 0 per le altre.`,
      readout: ({ sample, at, output }) => {
        if (sample) return `Esempio di addestramento: è un ${sample.label}`;
        if (at.drawn && !at.x.some(Boolean)) return 'Riquadro vuoto: disegna con il mouse o con il dito.';
        const guess = `La rete legge ${best(output)} (${percent(Math.max(...output))})`;
        if (at.drawn) return guess;
        return `${guess}, ${best(output) === at.label ? 'giusto' : `ma è un ${at.label}`}`;
      },
    },
  });
}

function randomTest() {
  return data.test[Math.floor(Math.random() * data.test.length)];
}

// Prima immagine di verifica sbagliata, partendo da un punto casuale.
function findMistake() {
  const { test } = data;
  const offset = Math.floor(Math.random() * test.length);
  for (let i = 0; i < test.length; i++) {
    const digit = test[(offset + i) % test.length];
    if (best(lastViewer.forward(digit.x)) !== digit.label) return digit;
  }
  return null;
}

function evaluate(viewer, samples) {
  let loss = 0;
  let correct = 0;
  for (const digit of samples) {
    const output = viewer.forward(digit.x);
    loss += viewer.loss(digit.y);
    if (best(output) === digit.label) correct++;
  }
  return { loss: loss / samples.length, accuracy: correct / samples.length };
}

function drawBars(output) {
  const winner = output && best(output);
  $('bars').innerHTML = DIGITS.map((digit, i) => `<div class="${i === winner ? 'winner' : ''}">
      <span>${digit}</span><i style="--value: ${output ? output[i] : 0}"></i><span>${output ? percent(output[i]) : '–'}</span>
    </div>`).join('');
}

function drawReason(gradient) {
  const { ctx, width, height } = prepareCanvas($('reason'));
  if (!gradient) return;
  const cell = width / SIDE;
  const largest = Math.max(1e-9, ...gradient.map(Math.abs));
  gradient.forEach((value, i) => {
    ctx.fillStyle = `rgb(${signedColor(value / largest).join(' ')})`;
    ctx.fillRect((i % SIDE) * cell, Math.floor(i / SIDE) * (height / SIDE), cell + 0.5, height / SIDE + 0.5);
  });
}
