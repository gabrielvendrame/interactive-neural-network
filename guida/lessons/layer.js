import { Network } from '../../core/network.js';
import { createRandom } from '../../core/random.js';
import { Sampler } from '../../core/sampler.js';
import { createDataset } from '../../exercises/punti-2d/datasets.js';
import { format } from '../../viz/canvas.js';
import { FieldView, neuronColor } from '../../viz/field-view.js';
import { NetworkGraph } from '../../viz/network-graph.js';
import { drawPoints, evaluate } from '../../viz/points.js';
import { $, onClick, stats } from '../controls.js';

const NAMES = { inputs: ['x', 'y'], outputs: [''] };
const MAX_STEPS = 4000;
const data = createDataset('xor', { noise: 0.03, random: createRandom(7) });

export default {
  id: 'layer',
  title: 'Layer e network',
  stage: `
    <div class="split">
      <canvas id="graph" class="tall" tabindex="0" role="img" aria-label="Grafo della rete. Frecce per spostarsi fra i neuroni."></canvas>
      <canvas id="plane" class="square" tabindex="0" role="img" aria-label="Decisione della rete sui punti XOR"></canvas>
    </div>
    <div class="row">
      <div id="hidden" class="field"></div>
      <div class="field">
        <div class="pair"><button id="add">+ Layer</button><button id="remove">− Layer</button></div>
        <button id="train" class="primary"></button>
      </div>
    </div>
    <p class="formula" id="formula"></p>
    <dl class="stats three" id="stats"></dl>`,

  setup() {
    let network;
    let viewer;
    let sampler;
    let selected;
    const lab = {
      hidden: [2],
      at: [0.5, 0.5],
      set(hidden) {
        lab.hidden = hidden;
        build();
      },
      get parameters() { return network.weightCount; },
      tick() {
        if (!lab.training) return false;
        for (let i = 0; i < 8; i++) network.trainBatch(sampler.next(10), 0.3);
        lab.steps += 8;
        if (lab.steps >= MAX_STEPS) lab.training = false;
        return true;
      },
      draw() {
        lab.accuracy = evaluate(viewer, data.train).accuracy;
        plane.draw({
          colorAt: neuronColor(viewer, selected, 0.6),
          marker: lab.at,
          overlay: (ctx, X, Y) => drawPoints(ctx, X, Y, { train: data.train, test: [] }),
        });
        viewer.forward(lab.at);
        graph.draw({ network: viewer, names: NAMES, selected, trace: null, progress: 1 });

        $('hidden').innerHTML = lab.hidden.map((count, i) => `<div class="layer-row">
            <span>Hidden ${i + 1}</span>
            <button data-layer="${i}" data-change="-1" aria-label="Togli un neurone da hidden ${i + 1}" ${count === 1 ? 'disabled' : ''}>−</button>
            <span>${count}</span>
            <button data-layer="${i}" data-change="1" aria-label="Aggiungi un neurone a hidden ${i + 1}" ${count === 8 ? 'disabled' : ''}>+</button>
          </div>`).join('') || '<span class="muted">Nessun hidden layer: gli input arrivano direttamente all’output.</span>';
        $('add').disabled = lab.hidden.length === 3;
        $('remove').disabled = !lab.hidden.length;
        $('train').textContent = lab.training ? 'Pausa' : 'Avvia il training';
        $('formula').innerHTML = `Parameters: ${network.layers.map(({ nIn, nOut }) => `(${nIn} × ${nOut} + ${nOut})`).join(' + ')} = <b>${lab.parameters}</b>`;
        $('stats').innerHTML = stats({ Parameters: lab.parameters, Step: format(lab.steps, 0), Accuracy: `${format(lab.accuracy * 100, 0)}%` });
      },
    };
    function build() {
      const random = createRandom(4);
      network = new Network({ sizes: [2, ...lab.hidden, 1], loss: 'bce', random });
      viewer = network.createViewer();
      sampler = new Sampler(data.train, random);
      selected = { layer: network.layers.length - 1, index: 0 };
      lab.steps = 0;
      lab.training = false;
    }
    const graph = new NetworkGraph($('graph'), { onSelect: (node) => { selected = node; } });
    const plane = new FieldView($('plane'), { cells: 48, range: 1.1, smooth: true, onPick: (at) => { lab.at = at; } });
    $('hidden').addEventListener('click', ({ target: { dataset } }) => {
      if (!dataset.change) return;
      lab.hidden[dataset.layer] += Number(dataset.change);
      build();
    });
    onClick('add', () => lab.set([...lab.hidden, 4]));
    onClick('remove', () => lab.set(lab.hidden.slice(0, -1)));
    onClick('train', () => {
      if (lab.steps >= MAX_STEPS) build();
      lab.training = !lab.training;
    });
    build();
    return lab;
  },

  beats: [
    {
      title: 'Layer: neuroni affiancati',
      text: `<p>Un <b>layer</b> (strato) è un gruppo di neuroni che leggono gli stessi input. Ognuno ha i propri weight, quindi ognuno nota una cosa diversa.</p>
        <p>L’<b>input layer</b> contiene i dati, l’<b>output layer</b> la risposta. Quelli in mezzo si chiamano <b>hidden layer</b>, perché da fuori non si vedono.</p>`,
      start: (lab) => lab.set([2]),
      task: 'Porta l’hidden layer a 5 neuroni.',
      done: ({ hidden }) => hidden[0] === 5,
      after: 'Clicca un neurone nel grafo: il piano a destra mostra cosa riconosce solo lui. Finché la rete non è allenata, sono risposte a caso.',
    },
    {
      title: 'Network: layer in fila',
      text: `<p>In una <b>network</b> (rete) l’output di un layer diventa l’input del successivo. Il primo combina i dati, il secondo combina ciò che ha trovato il primo, e così via.</p>
        <p>Tanti layer uno dopo l’altro fanno una rete <i>deep</i>: da qui <b>deep learning</b>. Quando ogni neurone è collegato a tutti quelli prima, il layer si dice <b>dense</b> o fully connected.</p>`,
      start: (lab) => lab.set([4]),
      task: 'Aggiungi un secondo hidden layer.',
      done: ({ hidden }) => hidden.length === 2,
      after: 'Ora il segnale fa due passaggi prima della risposta. Ogni linea in più è un weight in più da imparare.',
    },
    {
      title: 'Parameters: i numeri da imparare',
      text: `<p>Weight e bias insieme sono i <b>parameters</b>. Fra due layer dense sono <i>neuroni prima × neuroni dopo</i> weight, più un bias per ogni neurone dopo.</p>
        <p>Il learning rate o il numero di layer invece li scegli tu: sono gli <b>hyperparameters</b>.</p>`,
      start: (lab) => lab.set([2]),
      task: 'Costruisci una rete con esattamente 17 parameters.',
      done: ({ parameters }) => parameters === 17,
      after: 'Con un hidden layer da 4: 2 × 4 + 4 = 12, più 4 × 1 + 1 = 5. Quando si parla di un modello «da 7 miliardi» si contano proprio questi.',
    },
    {
      title: 'Senza hidden layer c’è solo una retta',
      text: `<p>In questi punti, chiamati <b>XOR</b>, ogni classe occupa due angoli opposti. Nessuna retta può separarle.</p>
        <p>Vediamo cosa combina una rete senza hidden layer.</p>`,
      start: (lab) => lab.set([]),
      task: 'Avvia il training e lascialo andare per almeno 600 step.',
      done: ({ hidden, steps }) => !hidden.length && steps >= 600,
      after: 'L’accuracy oscilla intorno al 50%, come tirare una moneta. Non le serve più tempo: le manca la forma giusta.',
    },
    {
      title: 'Con un hidden layer il confine si piega',
      text: `<p>Ogni neurone nascosto traccia la sua retta. L’output le combina, e la activation permette di farne una forma chiusa o piegata.</p>`,
      start: (lab) => lab.set([]),
      task: 'Aggiungi un hidden layer, riavvia il training e supera il 95% di accuracy.',
      done: ({ hidden, accuracy, steps }) => hidden.length > 0 && steps > 0 && accuracy >= 0.95,
      after: 'Clicca i neuroni nascosti per vedere le singole rette. Poi prova con 2 neuroni soli: di solito non bastano.',
    },
  ],
};
