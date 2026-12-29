import { createRandom, randomSeed } from '../../core/random.js';
import { format, theme } from '../../viz/canvas.js';
import { FieldView, neuronColor } from '../../viz/field-view.js';
import { runLab } from '../../viz/lab.js';
import { segmented } from '../../viz/layout.js';
import { createDataset, datasets } from './datasets.js';

const $ = (id) => document.getElementById(id);
const config = { dataset: 'xor', noise: 0.03, seed: randomSeed() };
let data; // { train, test }
let plane;

runLab({
  title: 'Punti 2D',
  subtitle: 'La rete impara a separare due classi di punti.',
  loss: 'bce',
  defaults: { hidden: [4, 3], activation: 'tanh', learningRate: 0.1, batchSize: 10 },
  limits: { neurons: 8, batch: 50 },
  series: { train: 'Addestramento', test: 'Verifica' },

  dataControls: `
    ${segmented('datasets', 'Forma dei dati', datasets, config.dataset)}
    <label class="field"><span>Rumore <output id="noise-value">${format(config.noise)}</output></span>
      <input id="noise" type="range" min="0" max="0.2" step="0.01" value="${config.noise}">
    </label>
    <button id="new-data">Genera altri punti</button>`,

  view: `
    <h2 id="plane-title"></h2>
    <canvas id="plane" tabindex="0" role="img" aria-label="Piano dei punti. Frecce per spostare il punto di prova."></canvas>
    <p class="readout" id="readout"></p>
    <div class="legend">
      <span><i class="key positive"></i>Classe 1</span>
      <span><i class="key negative diamond"></i>Classe 0</span>
      <span>Vuoti: punti di verifica</span>
    </div>`,

  setup({ reload, pick }) {
    plane = new FieldView($('plane'), { cells: 64, range: 1.1, smooth: true, onPick: pick });
    $('datasets').addEventListener('change', (e) => {
      config.dataset = e.target.value;
      reload();
    });
    $('noise').addEventListener('input', (e) => {
      config.noise = Number(e.target.value);
      $('noise-value').textContent = format(config.noise);
      reload();
    });
    $('new-data').addEventListener('click', () => {
      config.seed = randomSeed();
      reload();
    });
  },

  load() {
    data = createDataset(config.dataset, { noise: config.noise, random: createRandom(config.seed) });
    return { samples: data.train, names: { inputs: ['x', 'y'], outputs: [''] }, probe: [0.5, 0.5] };
  },

  encode: (at) => at,

  measure(viewer) {
    const train = evaluate(viewer, data.train);
    const test = evaluate(viewer, data.test);
    return {
      point: { train: train.loss, test: test.loss },
      stats: {
        'Loss di verifica': format(test.loss, 3),
        'Corretti in verifica': `${format(test.accuracy * 100, 0)}%`,
      },
    };
  },

  draw({ viewer, selected, marker, name }) {
    $('plane-title').textContent = name === 'Uscita' ? 'Decisione della rete' : `Cosa riconosce: ${name}`;
    // Sfondo attenuato, così i punti restano leggibili.
    plane.draw({ colorAt: neuronColor(viewer, selected, 0.6), marker, overlay: drawPoints });
  },

  texts: {
    probe: 'I nodi mostrano come la rete valuta il punto cerchiato sul piano. Clicca sul piano per spostarlo, clicca un neurone per vedere cosa riconosce.',
    noHidden: 'Nessuno strato nascosto: può tracciare solo una retta.',
    input: ({ at, y }) => `Il punto (${format(at[0])}; ${format(at[1])}) è di classe ${y[0]}. La rete deve indovinarlo dalle sole coordinate.`,
    loss: ([output], { y }) => `La rete dice ${format(output)}, la risposta giusta è ${y[0]}.`,
    outputError: ([output], { y }) => `Errore δ = previsione − risposta giusta = ${format(output)} − ${y[0]} = ${format(output - y[0])}.`,
    readout: ({ sample, at, output }) => (sample
      ? `Esempio (${format(sample.at[0])}; ${format(sample.at[1])}), classe ${sample.y[0]}`
      : `Punto di prova (${format(at[0])}; ${format(at[1])}): ${format(output[0] * 100, 0)}% classe 1`),
  },
});

function evaluate(viewer, samples) {
  let loss = 0;
  let correct = 0;
  for (const { x, y } of samples) {
    const [output] = viewer.forward(x);
    loss += viewer.loss(y);
    if ((output >= 0.5) === (y[0] === 1)) correct++;
  }
  return { loss: loss / samples.length, accuracy: correct / samples.length };
}

// Classe 1 = cerchio, classe 0 = rombo. Vuoti i punti di verifica.
function drawPoints(ctx, X, Y) {
  for (const [points, filled] of [[data.test, false], [data.train, true]]) {
    for (const { at, y: [label] } of points) {
      const [x, y] = [X(at[0]), Y(at[1])];
      const color = label ? theme.positive : theme.negative;
      ctx.beginPath();
      if (label) {
        ctx.arc(x, y, 3.6, 0, 2 * Math.PI);
      } else {
        ctx.moveTo(x, y - 4.6);
        ctx.lineTo(x + 4.6, y);
        ctx.lineTo(x, y + 4.6);
        ctx.lineTo(x - 4.6, y);
        ctx.closePath();
      }
      ctx.fillStyle = filled ? color : theme.surface;
      ctx.strokeStyle = filled ? theme.surface : color;
      ctx.lineWidth = filled ? 1 : 1.6;
      ctx.fill();
      ctx.stroke();
    }
  }
}
