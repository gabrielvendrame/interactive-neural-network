import { traceSample } from '../../core/microscope.js';
import { Network } from '../../core/network.js';
import { createRandom } from '../../core/random.js';
import { format, layerName } from '../../viz/canvas.js';
import { NetworkGraph } from '../../viz/network-graph.js';
import { renderNodeDetail } from '../../viz/node-detail.js';
import { $, onClick } from '../controls.js';
import { phaseStrip } from '../phases.js';

const NAMES = { inputs: ['x', 'y'], outputs: [''] };
const SAMPLE = { x: [0.6, -0.4], y: [1] };
const RATE = 0.3;
const DURATION = 700; // ms dell'animazione di una phase

export default {
  id: 'backprop',
  title: 'Backpropagation',
  stage: `
    <div id="phases"></div>
    <canvas id="graph" class="tall" tabindex="0" role="img" aria-label="Grafo della rete. Frecce per spostarsi fra i neuroni."></canvas>
    <p class="formula" id="formula"></p>
    <div class="actions">
      <button id="next" class="primary">Phase successiva</button>
      <button id="whole">Step intero</button>
      <button id="again">Ricomincia</button>
    </div>
    <div class="legend">
      <span><i class="key positive"></i>Positivo</span>
      <span><i class="key negative"></i>Negativo</span>
      <span><i class="key error"></i>Errore che torna indietro</span>
    </div>
    <div id="detail"></div>`,

  setup() {
    let network;
    let tracer;
    let selected;
    let progress = 1;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

    const lab = {
      // Riparte sempre dagli stessi weight, poi avanza fino alla phase voluta.
      restart(until = ({ phase }) => phase === 'input') {
        network = new Network({ sizes: [2, 3, 2, 1], loss: 'bce', random: createRandom(5) });
        tracer = null;
        lab.steps = 0;
        lab.history = [];
        do lab.next(); while (!until(lab.trace));
        progress = 1;
      },
      next() {
        if (!tracer || lab.trace.phase === 'update') tracer = traceSample(network, SAMPLE, () => RATE);
        lab.trace = tracer.next().value;
        const { phase, layer, loss } = lab.trace;
        if (phase === 'loss') lab.history.push(loss);
        if (phase === 'update') lab.steps++;
        // Il neurone mostrato in tabella segue la phase.
        if (phase === 'input') selected = { layer: 0, index: 0 };
        else if (layer !== undefined) selected = { layer, index: 0 };
        progress = reducedMotion.matches ? 1 : 0;
      },
      get last() { return network.layers.length - 1; },
      tick(elapsed) {
        if (progress >= 1) return false;
        progress = Math.min(1, progress + elapsed / DURATION);
        return true;
      },
      draw() {
        const { trace } = lab;
        $('phases').innerHTML = phaseStrip(trace.phase === 'input' ? 'forward' : trace.phase);
        graph.draw({ network, names: NAMES, selected, trace, progress });
        renderNodeDetail($('detail'), { network, gradients: network, selected, trace, gradientScale: 1, names: NAMES });
        $('formula').innerHTML = describe(trace);
      },
    };
    function describe({ phase, layer, loss }) {
      const output = format(network.output[0]);
      const text = {
        input: () => `Entra l’esempio (${format(SAMPLE.x[0])}; ${format(SAMPLE.x[1])}). La risposta giusta è 1.`,
        forward: () => `Forward: si calcola il layer ${layerName(network, layer)}.`,
        loss: () => `Loss: la rete dice ${output}, la risposta giusta è 1. Loss = <b>${format(loss, 3)}</b>`,
        backward: () => `Backward: l’errore arriva al layer ${layerName(network, layer)}.`,
        update: () => 'Update: ogni weight si sposta di −learning rate × gradient.',
      }[phase]();
      const history = lab.history.length > 1 ? `<br>Loss a ogni step: ${lab.history.map((v) => format(v, 3)).join(' → ')}` : '';
      return `Step ${phase === 'update' ? lab.steps : lab.steps + 1} · ${text}${history}`;
    }
    const graph = new NetworkGraph($('graph'), { onSelect: (node) => { selected = node; } });
    onClick('next', () => lab.next());
    onClick('whole', () => {
      do lab.next(); while (lab.trace.phase !== 'update');
      progress = 1;
    });
    onClick('again', () => lab.restart());
    lab.restart();
    return lab;
  },

  beats: [
    {
      title: 'Forward: dall’input alla risposta',
      text: `<p>Qui vedi il training al rallentatore, una <b>phase</b> alla volta. Si comincia dal <b>forward pass</b>: ogni layer calcola i suoi neuroni e li passa al successivo.</p>`,
      start: (lab) => lab.restart(),
      task: 'Premi «Phase successiva» finché si accende l’output.',
      done: ({ trace, last }) => trace.phase === 'forward' && trace.layer === last,
      after: 'La rete ha dato la sua risposta. È tutto ciò che fa quando la usi: si chiama <b>inference</b>.',
    },
    {
      title: 'Loss: quanto ha sbagliato',
      text: '<p>La risposta giusta era 1. La loss riassume l’errore in un numero, come nella lezione precedente.</p>',
      start: (lab) => lab.restart(({ phase, layer }) => phase === 'forward' && layer === lab.last),
      task: 'Vai alla phase della loss.',
      done: ({ trace }) => trace.phase === 'loss',
      after: 'Ora viene la domanda difficile: di chi è la colpa? La rete ha 20 parameters e tutti hanno contribuito.',
    },
    {
      title: 'Backward: l’errore torna indietro',
      text: `<p>La <b>backpropagation</b> percorre la rete al contrario. Ogni neurone riceve una parte dell’errore attraverso gli stessi weight usati all’andata: chi ha influito di più riceve di più.</p>
        <p>Moltiplicando questa colpa per l’input si ottiene il <b>gradient</b> di ogni weight.</p>`,
      start: (lab) => lab.restart(({ phase }) => phase === 'loss'),
      task: 'Riporta l’errore fino al primo hidden layer.',
      done: ({ trace }) => trace.phase === 'backward' && trace.layer === 0,
      after: 'Anello più spesso = più responsabilità. Nella tabella la colonna Gradient ora è piena, ma i weight non sono ancora cambiati.',
    },
    {
      title: 'Update: si correggono i weight',
      text: '<p>Con tutti i gradient pronti si fa il gradient descent, questa volta su 20 parameters insieme. È l’unica phase in cui la rete cambia davvero.</p>',
      start: (lab) => lab.restart(({ phase, layer }) => phase === 'backward' && layer === 0),
      task: 'Fai l’update e guarda nella tabella vecchio → nuovo.',
      done: ({ trace }) => trace.phase === 'update',
      after: 'I cambiamenti sono piccoli, ed è giusto così: un esempio solo non deve stravolgere la rete.',
    },
    {
      title: 'Quattro phase fanno uno step',
      text: `<p>Forward, loss, backward, update: il giro completo si chiama <b>step</b>. Una phase è un pezzo del lavoro; solo alla fine dello step la rete ha imparato qualcosa.</p>
        <p>Qui, come nel <b>Microscopio</b> degli esercizi, forward e backward avanzano un layer alla volta: per questo servono più clic.</p>`,
      start: (lab) => lab.restart(),
      task: 'Completa 3 step con lo stesso esempio e guarda la loss.',
      done: ({ steps }) => steps >= 3,
      after: 'La loss scende a ogni step. Qui l’esempio è sempre lo stesso: con tanti esempi servono batch ed epoch.',
    },
  ],
};
