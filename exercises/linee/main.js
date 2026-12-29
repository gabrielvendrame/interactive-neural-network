import { createRandom, randomSeed } from '../../core/random.js';
import { format, prepareCanvas, theme } from '../../viz/canvas.js';
import { DrawingPad } from '../../viz/drawing-pad.js';
import { runLab } from '../../viz/lab.js';
import { segmented } from '../../viz/layout.js';
import { drawInfluence, drawInk, pixelNames, spread } from '../../viz/pixels.js';
import { createShapes, kinds, PIXELS, shrink, SIDE, vertexErrors } from './shapes.js';

const $ = (id) => document.getElementById(id);
const TRAIN = 10000;
const TEST = 1000;
const GALLERY = 3; // forme per lato
const CLOSE = 3; // pixel entro cui un vertice si considera trovato

const config = { kind: 'triangoli', missing: 0, seed: randomSeed() };
let data; // { train, test }
let checked; // forme usate per misurare
let pad;
let lastViewer;

const average = (values) => values.reduce((a, b) => a + b, 0) / values.length;
const isFound = (errors) => errors.every((e) => e < CLOSE);
const randomTest = () => data.test[Math.floor(Math.random() * data.test.length)];

runLab({
  title: 'Linee sulle forme',
  subtitle: 'La rete cerca i vertici e traccia i lati.',
  loss: 'mse',
  defaults: { hidden: [32, 32], activation: 'relu', learningRate: 1, batchSize: 32 },
  limits: { neurons: 32, batch: 64 },
  series: { train: 'Addestramento', test: 'Verifica' },
  graphHeight: 560,
  measureEvery: 300,

  dataControls: `
    ${segmented('kinds', 'Tipo di forma', Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, v.label])), config.kind)}
    <label class="field"><span>Pixel cancellati <output id="missing-value">0%</output></span>
      <input id="missing" type="range" min="0" max="0.7" step="0.1" value="0">
    </label>
    <p class="hint muted">Con il contorno rovinato la rete deve immaginare le parti mancanti.</p>`,

  view: `
    <h2 id="pad-title"></h2>
    <canvas id="pad" role="img" aria-label="Riquadro per disegnare una forma, con le linee tracciate dalla rete"></canvas>
    <p class="readout" id="readout"></p>
    <div class="actions">
      <button id="clear">Cancella</button>
      <button id="random">Una a caso</button>
      <button id="mistake">Trova un errore</button>
    </div>
    <h2 class="next">Altre forme mai viste</h2>
    <canvas id="gallery" role="img" aria-label="Nove forme con le linee tracciate dalla rete"></canvas>
    <h2 id="reason-title"></h2>
    <canvas id="reason" class="reason" role="img" aria-label="Effetto di ogni pixel sul neurone selezionato"></canvas>
    <p class="hint muted">Blu: inchiostro qui alza il valore. Rosso: lo abbassa.</p>`,

  setup({ reload, pick }) {
    pad = new DrawingPad($('pad'), (ink, size) => pick({ x: shrink(ink, size), drawn: true }));

    const regenerate = () => {
      reload();
      pick(randomTest());
    };
    $('kinds').addEventListener('change', (e) => {
      config.kind = e.target.value;
      regenerate();
    });
    $('missing').addEventListener('input', (e) => {
      $('missing-value').textContent = `${format(e.target.value * 100, 0)}%`;
    });
    $('missing').addEventListener('change', (e) => {
      config.missing = Number(e.target.value);
      regenerate();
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
    $('gallery').addEventListener('click', (e) => {
      const cell = e.target.clientWidth / GALLERY;
      const shape = data.test[Math.floor(e.offsetY / cell) * GALLERY + Math.floor(e.offsetX / cell)];
      if (shape) pick(shape);
    });
  },

  load() {
    const kind = kinds[config.kind];
    const options = { missing: config.missing, random: createRandom(config.seed) };
    data = { train: createShapes(TRAIN, kind, options), test: createShapes(TEST, kind, options) };
    checked = { train: spread(data.train, 300), test: spread(data.test, 500) };
    $('pad-title').textContent = `Disegna un ${kind.one}`;
    const outputs = Array.from({ length: kind.sides }, (_, i) => [`x${i + 1}`, `y${i + 1}`]).flat();
    return {
      samples: data.train,
      names: { inputs: pixelNames(SIDE), outputs, grid: SIDE },
      probe: randomTest(),
    };
  },

  encode: ({ x }) => x,

  measure(viewer) {
    lastViewer = viewer;
    const train = evaluate(viewer, checked.train);
    const test = evaluate(viewer, checked.test);
    return {
      point: { train: train.loss, test: test.loss },
      stats: {
        'Errore sui vertici': `${format(test.distance, 1)} px`,
        'Forme trovate': `${format(test.found * 100, 0)}%`,
      },
    };
  },

  draw({ viewer, network, selected, trace, marker, name }) {
    drawGallery(viewer);
    viewer.forward(marker.x);
    // Nel microscopio le linee compaiono solo quando sono state calcolate.
    const ready = !trace || trace.forwardTo === network.layers.length - 1;
    const empty = !marker.x.some(Boolean);
    const output = (trace ? network : viewer).output;
    pad.draw(marker, ready && !empty ? (ctx, size) => drawOutline(ctx, output, { size, numbers: true }) : null);
    $('reason-title').textContent = selected.layer < 0 ? 'Scegli un neurone' : `Cosa guarda: ${name}`;
    drawInfluence($('reason'), selected.layer < 0 ? null : viewer.inputGradient(selected));
  },

  texts: {
    probe: 'Le uscite sono le coordinate dei vertici, da 0 a 1: x va da sinistra a destra, y dall’alto in basso. Unendole si ottengono le linee.',
    noHidden: 'Nessuno strato nascosto: ogni coordinata è una media pesata dei pixel.',
    input: ({ y }) => `Un ${kinds[config.kind].one}: 784 pixel. La risposta giusta sono le coordinate dei suoi ${y.length / 2} vertici.`,
    loss: (output, { y }) => `I vertici previsti distano in media ${format(average(vertexErrors(output, y)), 1)} pixel da quelli giusti.`,
    outputError: () => 'Per ogni coordinata: δ = (previsione − valore giusto) × pendenza della sigmoide.',
    readout: ({ sample, at, output }) => {
      if (sample) return 'Esempio di addestramento';
      if (!at.drawn) return `Errore medio sui vertici: ${format(average(vertexErrors(output, at.y)), 1)} pixel`;
      return at.x.some(Boolean) ? 'Linee tracciate dalla rete sul tuo disegno' : 'Riquadro vuoto: disegna il contorno di una forma.';
    },
  },
});

function evaluate(viewer, samples) {
  let loss = 0;
  let distance = 0;
  let found = 0;
  for (const { x, y } of samples) {
    const errors = vertexErrors(viewer.forward(x), y);
    loss += viewer.loss(y);
    distance += average(errors);
    if (isFound(errors)) found++;
  }
  return { loss: loss / samples.length, distance: distance / samples.length, found: found / samples.length };
}

// Prima forma non trovata, partendo da un punto casuale.
function findMistake() {
  const offset = Math.floor(Math.random() * TEST);
  for (let i = 0; i < TEST; i++) {
    const shape = data.test[(offset + i) % TEST];
    if (!isFound(vertexErrors(lastViewer.forward(shape.x), shape.y))) return shape;
  }
  return null;
}

function drawOutline(ctx, output, { x = 0, y = 0, size, numbers = false }) {
  const corners = Array.from({ length: output.length / 2 }, (_, i) =>
    [x + output[2 * i] * size, y + output[2 * i + 1] * size]);
  ctx.beginPath();
  corners.forEach((corner, i) => ctx[i ? 'lineTo' : 'moveTo'](...corner));
  ctx.closePath();
  ctx.lineJoin = 'round';
  for (const [color, width] of [[theme.surface, numbers ? 7 : 4], [theme.positive, numbers ? 3.5 : 2]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  if (!numbers) return;

  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  corners.forEach(([cx, cy], i) => {
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, 2 * Math.PI);
    ctx.fillStyle = theme.positive;
    ctx.strokeStyle = theme.surface;
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(i + 1, cx, cy + 0.5);
  });
}

function drawGallery(viewer) {
  const { ctx, width } = prepareCanvas($('gallery'));
  const cell = width / GALLERY;
  const size = cell - 6;
  for (let i = 0; i < GALLERY ** 2; i++) {
    const place = { x: (i % GALLERY) * cell + 3, y: Math.floor(i / GALLERY) * cell + 3, size };
    const pixels = data.test[i].x;
    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    ctx.strokeRect(place.x, place.y, size, size);
    ctx.globalAlpha = 0.45;
    drawInk(ctx, pixels, place);
    ctx.globalAlpha = 1;
    drawOutline(ctx, viewer.forward(pixels), place);
  }
}
