import { Network } from '../../core/network.js';
import { createRandom } from '../../core/random.js';
import { createDataset } from '../../exercises/punti-2d/datasets.js';
import { format } from '../../viz/canvas.js';
import { FieldView, neuronColor } from '../../viz/field-view.js';
import { NetworkGraph } from '../../viz/network-graph.js';
import { drawPoints, evaluate } from '../../viz/points.js';
import { $, onSlider, showSlider, slider } from '../controls.js';

const RANGE = { min: -5, max: 5, step: 0.1 };
const NAMES = { inputs: ['x', 'y'], outputs: [''] };
const NEURON = { layer: 0, index: 0 };

export default {
  id: 'neuron',
  title: 'Neuron',
  stage: `
    <div class="split">
      <canvas id="graph" class="tall" role="img" aria-label="Un neurone con due input"></canvas>
      <canvas id="plane" class="square" tabindex="0" role="img" aria-label="Output del neurone in ogni punto del piano. Frecce per spostare il punto."></canvas>
    </div>
    <p class="formula" id="formula"></p>
    <div class="row">
      ${slider('wx', 'weight di x', RANGE)}
      ${slider('wy', 'weight di y', RANGE)}
      ${slider('bias', 'bias', RANGE)}
    </div>
    <p class="hint-line muted">A destra, l’output in ogni punto del piano: blu verso 1, rosso verso 0. Clicca per spostare il punto in esame.</p>`,

  setup() {
    const network = new Network({ sizes: [2, 1], loss: 'bce' });
    const [{ W, b, z }] = network.layers;
    const { train, test } = createDataset('nuvole', { noise: 0, random: createRandom(3), perClass: 40 });
    const clouds = [...train, ...test];

    const lab = {
      at: [0.5, 0.5],
      showClouds: false,
      get z() { return z[0]; },
      get output() { return network.output[0]; },
      get wy() { return W[1]; },
      get weights() { return `${W}`; },
      set(wx, wy, bias, showClouds = false) {
        W.set([wx, wy]);
        b[0] = bias;
        lab.at = [0.5, 0.5];
        lab.showClouds = showClouds;
      },
      draw() {
        showSlider('wx', W[0], format(W[0], 1));
        showSlider('wy', W[1], format(W[1], 1));
        showSlider('bias', b[0], format(b[0], 1));
        lab.accuracy = evaluate(network, clouds).accuracy;
        plane.draw({
          colorAt: neuronColor(network, NEURON, 0.6),
          marker: lab.at,
          overlay: (ctx, X, Y) => lab.showClouds && drawPoints(ctx, X, Y, { train: clouds, test: [] }),
        });
        network.forward(lab.at);
        graph.draw({ network, names: NAMES, selected: NEURON, trace: null, progress: 1 });
        const [x, y] = lab.at;
        $('formula').innerHTML = `z = ${format(x)} × ${format(W[0], 1)} + ${format(y)} × ${format(W[1], 1)} + ${format(b[0], 1)} = <b>${format(z[0])}</b>
          <br>output = sigmoid(z) = <b>${format(network.output[0])}</b>${lab.showClouds ? ` · punti giusti: <b>${format(lab.accuracy * 100, 0)}%</b>` : ''}`;
      },
    };
    const plane = new FieldView($('plane'), { cells: 48, range: 1.1, smooth: true, onPick: (at) => { lab.at = at; } });
    const graph = new NetworkGraph($('graph'), { onSelect() {} });
    onSlider('wx', (v) => { W[0] = v; });
    onSlider('wy', (v) => { W[1] = v; });
    onSlider('bias', (v) => { b[0] = v; });
    return lab;
  },

  beats: [
    {
      title: 'Un neurone fa una somma',
      text: `<p>Riceve dei numeri, gli <b>input</b>, e moltiplica ognuno per un suo <b>weight</b> (peso). Somma tutto, aggiunge un numero fisso chiamato <b>bias</b> e ottiene <b>z</b>.</p>
        <p>L’<b>output</b> è z passato attraverso una funzione, che vedrai nella prossima lezione.</p>`,
      start: (lab) => lab.set(1, 1, 0),
      task: 'Muovi i weight finché z supera 2.',
      done: ({ z }) => z > 2,
      after: 'Hai cambiato la risposta senza toccare gli input. Una rete impara proprio così: i dati restano quelli, cambiano i weight.',
    },
    {
      title: 'Weight: quanto conta un input',
      text: `<p>Un weight grande rende importante quell’input. Uno negativo ne rovescia l’effetto: più l’input cresce, più il neurone si spegne.</p>
        <p>Nel grafo la linea è blu se il weight è positivo, rossa se è negativo, e più è spessa più il weight è forte.</p>`,
      start: (lab) => lab.set(3, 3, 0),
      task: 'Fai in modo che il neurone ignori del tutto y.',
      done: ({ wy }) => Math.abs(wy) < 0.05,
      after: 'Con weight 0 l’input non conta più. Sul piano il confine è diventato verticale: decide solo x.',
    },
    {
      title: 'Bias: quanto è facile accenderlo',
      text: `<p>I weight decidono in che direzione guarda il neurone. Il bias sposta il confine avanti e indietro, senza ruotarlo.</p>
        <p>Senza bias il confine passerebbe sempre dal centro del piano.</p>`,
      start: (lab) => lab.set(3, 3, 0),
      task: 'Lascia stare i weight e porta l’output del punto cerchiato sotto 0,5 usando solo il bias.',
      done: ({ output, weights }) => weights === '3,3' && output < 0.5,
      after: 'Il bias negativo ha alzato la soglia: ora serve una somma più grande per accendere il neurone.',
    },
    {
      title: 'Adesso la rete sei tu',
      text: `<p>Questi punti hanno due <b>classi</b>: cerchi blu (1) e rombi rossi (0). Il neurone deve rispondere 1 sui cerchi e 0 sui rombi.</p>
        <p>Trovare a mano i tre numeri giusti è quello che il <b>training</b> fa da solo.</p>`,
      start: (lab) => lab.set(-2, 1.5, 1.5, true),
      task: 'Separa le due classi: 100% di punti giusti.',
      done: ({ accuracy }) => accuracy === 1,
      after: 'Qui i numeri da trovare erano 3. La rete delle cifre ne ha 25.450: a mano è impossibile, e servono le prossime lezioni.',
    },
  ],
};
