import { format, theme } from '../../viz/canvas.js';
import { $, onClick, onSlider, showSlider, slider } from '../controls.js';
import { Plot } from '../plot.js';

// Loss in funzione di un solo weight, con la sua pendenza.
export const valleys = {
  one: { loss: (w) => 0.5 * (w - 1) ** 2, gradient: (w) => w - 1, y: [0, 14], yTicks: [0, 4, 8, 12] },
  two: {
    loss: (w) => 0.02 * (w * w - 9) ** 2 + 0.25 * w + 1,
    gradient: (w) => 0.08 * w * (w * w - 9) + 0.25,
    y: [0, 8], yTicks: [0, 2, 4, 6, 8],
  },
};
const GOAL = { one: 1, two: -3.16 };
const LOST = 50; // oltre, il weight è esploso
const PACE = 300; // ms fra due step automatici

export default {
  id: 'descent',
  title: 'Gradient descent',
  stage: `
    <canvas id="curve" class="plot" role="img" aria-label="Loss per ogni valore del weight, con la discesa"></canvas>
    <p class="formula" id="formula"></p>
    <div class="row">
      ${slider('rate', 'Learning rate', { min: 0.05, max: 2.4, step: 0.05 })}
      <div class="actions">
        <button id="step">Uno step</button>
        <button id="run" class="primary"></button>
        <button id="again">Ricomincia</button>
      </div>
    </div>
    <p class="hint-line muted">Clicca sul grafico per scegliere da dove partire.</p>`,

  setup() {
    let wait = 0;
    const lab = {
      set(valley, from, rate) {
        Object.assign(lab, { valley, from, rate });
        restart();
      },
      get distance() { return Math.abs(lab.w - GOAL[lab.valley]); },
      step() {
        if (Math.abs(lab.w) > LOST) {
          lab.running = false;
          return;
        }
        lab.trail.push(lab.w);
        lab.w -= lab.rate * valleys[lab.valley].gradient(lab.w);
      },
      tick(elapsed) {
        if (!lab.running) return false;
        wait -= elapsed;
        if (wait > 0) return false;
        wait = PACE;
        lab.step();
        if (Math.abs(valleys[lab.valley].gradient(lab.w)) < 0.02 || lab.trail.length > 200) lab.running = false;
        return true;
      },
      draw() {
        const { loss, gradient, y, yTicks } = valleys[lab.valley];
        const at = (w) => ({ x: w, y: loss(w) });
        showSlider('rate', lab.rate);
        Object.assign(plot, { y, yTicks });
        plot.draw({
          curves: [{ f: loss, color: theme.train }],
          point: at(lab.w),
          tangent: gradient(lab.w),
          trail: lab.trail.map(at),
        });
        $('run').textContent = lab.running ? 'Pausa' : 'Avvia';
        const slope = gradient(lab.w);
        $('formula').innerHTML = Math.abs(lab.w) > LOST
          ? `Dopo ${lab.trail.length} step il weight è <b>fuori scala</b>: la loss è esplosa.`
          : `Step ${lab.trail.length} · weight <b>${format(lab.w)}</b> · loss <b>${format(loss(lab.w))}</b> · gradient <b>${format(slope)}</b>
            <br>prossimo weight = ${format(lab.w)} − ${format(lab.rate)} × (${format(slope)}) = <b>${format(lab.w - lab.rate * slope)}</b>`;
      },
    };
    function restart() {
      lab.w = lab.from;
      lab.trail = [];
      lab.running = false;
      wait = 0;
    }
    const plot = new Plot($('curve'), {
      x: [-5, 5], y: [0, 14], xTicks: [-4, -2, 0, 2, 4], yTicks: [], xName: 'weight', yName: 'loss',
      onPick: (w) => {
        lab.from = w;
        restart();
      },
    });
    onSlider('rate', (rate) => {
      lab.rate = rate;
      restart();
    });
    onClick('step', () => {
      lab.running = false;
      lab.step();
    });
    onClick('run', () => { lab.running = !lab.running; });
    onClick('again', restart);
    return lab;
  },

  beats: [
    {
      title: 'Scendere seguendo la pendenza',
      text: `<p>Qui c’è un solo weight. La curva dice quanto vale la loss per ogni suo valore, e noi cerchiamo il punto più basso.</p>
        <p>Il <b>gradient</b> è la pendenza nel punto in cui siamo: indica da che parte la loss sale. Basta muoversi al contrario. Questo è il <b>gradient descent</b>.</p>`,
      start: (lab) => lab.set('one', -4, 0.4),
      task: 'Fai degli step fino in fondo alla valle.',
      done: ({ distance }) => distance < 0.2,
      after: 'Hai visto gli step accorciarsi? Vicino al fondo la curva è meno ripida, quindi la correzione è più piccola.',
    },
    {
      title: 'Learning rate: quanto è lungo lo step',
      text: `<p>Il <b>learning rate</b> moltiplica il gradient. Con un valore troppo piccolo si scende nella direzione giusta, ma non si arriva mai.</p>`,
      start: (lab) => lab.set('one', -4, 0.05),
      task: 'Trova un learning rate che arriva in fondo in 5 step al massimo.',
      done: ({ distance, trail, valley }) => valley === 'one' && trail.length > 0 && trail.length <= 5 && distance < 0.2,
      after: 'Su questa curva 1 è perfetto: un solo step. In una rete vera la curva non si conosce, e il learning rate si trova provando.',
    },
    {
      title: 'Troppo grande: si esplode',
      text: `<p>Con uno step troppo lungo si scavalca il fondo e ci si ritrova dall’altra parte, a volte più in alto di prima.</p>`,
      start: (lab) => lab.set('one', -1, 0.5),
      task: 'Fai esplodere la loss: ogni step deve portarti più lontano.',
      done: ({ distance }) => distance > 6,
      after: 'Oltre 2, su questa curva, ogni step peggiora il precedente. Se in un esercizio la loss sale o impazzisce, prova ad abbassare il learning rate.',
    },
    {
      title: 'Più di una valle',
      text: `<p>La loss di una rete vera ha tantissime valli. Il gradient descent vede solo la pendenza sotto i piedi, quindi può fermarsi in un <b>local minimum</b>: un fondo, ma non il più basso.</p>`,
      start: (lab) => lab.set('two', 4, 0.2),
      task: 'Clicca sul grafico per scegliere una partenza che porti nella valle più profonda.',
      done: ({ valley, distance }) => valley === 'two' && distance < 0.15,
      after: 'Conta da dove si parte. I weight iniziali sono casuali: ecco perché «Ricomincia», negli esercizi, può dare risultati diversi.',
    },
  ],
};
