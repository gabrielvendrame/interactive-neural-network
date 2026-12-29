import { Network } from '../../core/network.js';
import { createRandom } from '../../core/random.js';
import { Sampler } from '../../core/sampler.js';
import { createDataset } from '../../exercises/punti-2d/datasets.js';
import { format } from '../../viz/canvas.js';
import { FieldView, neuronColor } from '../../viz/field-view.js';
import { segmented } from '../../viz/layout.js';
import { LossChart } from '../../viz/loss-chart.js';
import { drawPoints, evaluate } from '../../viz/points.js';
import { $, onChoice, onClick, showChoice, stats } from '../controls.js';

const AMOUNTS = { 20: '20 esempi', 210: '210 esempi' };
const MAX_STEPS = 6000;
const MEASURE = 40; // step fra due misure
const points = createDataset('cerchi', { noise: 0.18, random: createRandom(7) });

export default {
  id: 'overfitting',
  title: 'Overfitting',
  stage: `
    <div class="split">
      <div>
        <canvas id="plane" class="square" tabindex="0" role="img" aria-label="Decisione della rete sui punti"></canvas>
        <div class="legend"><span>Pieni: training</span><span>Vuoti: test</span></div>
      </div>
      <div>
        <dl class="stats" id="stats"></dl>
        <h2>Loss</h2>
        <div class="chart">
          <canvas id="loss" role="img" aria-label="Andamento della loss di training e di test"></canvas>
          <div class="tooltip" id="loss-tooltip" hidden></div>
        </div>
        <div class="legend"><span><i class="key train"></i>Training</span><span><i class="key test"></i>Test</span></div>
      </div>
    </div>
    <div class="row">
      ${segmented('amount', 'Esempi di training', AMOUNTS)}
      <div class="actions">
        <button id="train" class="primary"></button>
        <button id="again">Ricomincia</button>
      </div>
    </div>`,

  setup() {
    let network;
    let viewer;
    let sampler;
    let data;
    let at = [0, 0];
    const lab = {
      set(amount) {
        lab.amount = amount;
        data = { train: points.train.slice(0, amount), test: points.test };
        restart();
      },
      tick() {
        if (!lab.running) return false;
        for (let i = 0; i < 10; i++) network.trainBatch(sampler.next(10), 0.3);
        lab.steps += 10;
        if (lab.steps % MEASURE === 0) measure();
        if (lab.steps >= MAX_STEPS) lab.running = false;
        return true;
      },
      draw() {
        showChoice('amount', lab.amount);
        plane.draw({
          colorAt: neuronColor(viewer, { layer: 2, index: 0 }, 0.6),
          marker: at,
          overlay: (ctx, X, Y) => drawPoints(ctx, X, Y, data),
        });
        chart.draw();
        const percent = ({ accuracy }) => `${format(accuracy * 100, 0)}%`;
        $('stats').innerHTML = stats({
          'Training accuracy': percent(lab.train), 'Test accuracy': percent(lab.test),
          'Training loss': format(lab.train.loss), 'Test loss': format(lab.test.loss),
        });
        $('train').textContent = lab.running ? 'Pausa' : 'Avvia il training';
      },
    };
    function restart() {
      const random = createRandom(3);
      network = new Network({ sizes: [2, 8, 8, 1], loss: 'bce', random });
      viewer = network.createViewer();
      sampler = new Sampler(data.train, random);
      lab.steps = 0;
      lab.running = false;
      lab.lowest = Infinity;
      chart.reset();
      measure();
    }
    function measure() {
      lab.train = evaluate(viewer, data.train);
      lab.test = evaluate(viewer, data.test);
      lab.lowest = Math.min(lab.lowest, lab.test.loss);
      chart.add({ step: lab.steps, train: lab.train.loss, test: lab.test.loss });
    }
    const chart = new LossChart($('loss'), $('loss-tooltip'), { train: 'Training', test: 'Test' });
    const plane = new FieldView($('plane'), { cells: 48, range: 1.2, smooth: true, onPick: (p) => { at = p; } });
    onChoice('amount', (amount) => lab.set(Number(amount)));
    onClick('train', () => {
      if (lab.steps >= MAX_STEPS) restart();
      lab.running = !lab.running;
    });
    onClick('again', restart);
    lab.set(210);
    return lab;
  },

  beats: [
    {
      title: 'Studiare e fare l’esame',
      text: `<p>Gli esempi si dividono in due gruppi. Con il <b>training set</b> la rete impara. Il <b>test set</b> non lo studia mai: serve solo a misurare come se la cava su dati nuovi.</p>
        <p>Riuscire sui dati nuovi si chiama <b>generalization</b>, ed è l’unica cosa che conta davvero.</p>`,
      start: (lab) => lab.set(210),
      task: 'Avvia il training e arriva a 500 step.',
      done: ({ steps }) => steps >= 500,
      after: 'Sono scese tutte e due, restando vicine: ciò che la rete impara vale anche per i punti che non ha mai visto.',
    },
    {
      title: 'Overfitting: imparare a memoria',
      text: `<p>Con pochi esempi una rete grande trova una scorciatoia: li ricorda uno per uno, compresi gli errori e il rumore.</p>
        <p>Il segnale è nelle curve: la training loss scende, la test loss risale.</p>`,
      start: (lab) => lab.set(20),
      task: 'Avvia il training con 20 esempi e aspetta che le due curve si separino.',
      done: ({ train, test, lowest }) => train.loss < 0.1 && test.loss > 1.5 * lowest,
      after: 'Guarda il confine: gira attorno ai singoli punti pieni e sbaglia molti di quelli vuoti.',
    },
    {
      title: 'Come si evita',
      text: `<ul>
          <li><b>Più dati</b>: il rimedio migliore, quando ci sono.</li>
          <li><b>Early stopping</b>: fermarsi quando la test loss smette di scendere. In un progetto vero si usa un terzo gruppo, il <b>validation set</b>.</li>
          <li><b>Regularization</b>: tecniche che frenano la rete, come il dropout, che spegne neuroni a caso durante il training.</li>
        </ul>`,
      start: (lab) => lab.set(20),
      task: 'Passa a 210 esempi, fai almeno 1.000 step e supera l’80% di test accuracy.',
      done: ({ amount, steps, test }) => amount === 210 && steps >= 1000 && test.accuracy > 0.8,
      after: 'Stessa rete, stesso training, più esempi. Al 100% non arriva: qui le due classi si mescolano, e un po’ di errore è inevitabile.',
    },
  ],
};
