import { Network } from '../../core/network.js';
import { createRandom } from '../../core/random.js';
import { Sampler } from '../../core/sampler.js';
import { createDataset } from '../../exercises/punti-2d/datasets.js';
import { format } from '../../viz/canvas.js';
import { evaluate } from '../../viz/points.js';
import { $, onClick, onSlider, showSlider, slider, stats } from '../controls.js';
import { PHASE_COUNT, phaseAt, phaseStrip } from '../phases.js';

const TOTAL = 60;
const BATCHES = [1, 5, 10, 20, 30, 60]; // divisori di 60: ogni epoch finisce con un batch pieno
const RATE = 0.3;
const { train } = createDataset('cerchi', { noise: 0.03, random: createRandom(7) });
const samples = train.slice(0, TOTAL);

// Rete e ordine degli esempi sempre uguali, per confrontare solo la batch size.
export function createTrainer(batch) {
  const random = createRandom(2);
  const network = new Network({ sizes: [2, 6, 1], loss: 'bce', random });
  const sampler = new Sampler(samples, random);
  return {
    next: () => sampler.next(batch),
    train: (examples) => network.trainBatch(examples, RATE),
    loss: () => evaluate(network, samples).loss,
  };
}

export default {
  id: 'epoch',
  title: 'Step, batch, epoch',
  stage: `
    <div id="phases"></div>
    <h2>Il dataset: ${TOTAL} esempi</h2>
    <div id="dataset" class="dataset" role="img" aria-label="Esempi già visti in questa epoch"></div>
    <div class="legend">
      <span><i class="key cell now"></i>Batch in corso</span>
      <span><i class="key cell seen"></i>Già visti in questa epoch</span>
      <span><i class="key cell"></i>Da vedere</span>
    </div>
    <dl class="stats three" id="stats"></dl>
    <div class="row">
      ${slider('batch', 'Batch size', { min: 0, max: BATCHES.length - 1, step: 1 })}
      <div class="actions">
        <button id="step" class="primary">Uno step</button>
        <button id="epoch">Fino a fine epoch</button>
      </div>
    </div>
    <div id="results"></div>`,

  setup() {
    let trainer;
    let current = []; // batch in corso
    let pending = 0; // step ancora da fare
    let phase = -1;
    let wait = 0;
    let slow = true; // con pochi step si vedono le phase, con tanti si va veloci
    const lab = {
      set(batch) {
        lab.results = new Map(); // batch size → loss dopo un'epoch
        restart(batch);
      },
      get epochs() { return (lab.steps * lab.batch) / TOTAL; },
      tick(elapsed) {
        if (!pending) return false;
        wait -= elapsed;
        if (wait > 0) return false;
        wait = slow ? 380 : 0;
        if (phase < 0) begin();
        else phase++;
        if (!slow) phase = PHASE_COUNT;
        if (phase === PHASE_COUNT) finish();
        return true;
      },
      draw() {
        showSlider('batch', BATCHES.indexOf(lab.batch), lab.batch);
        $('phases').innerHTML = phaseStrip(phaseAt(phase));
        const now = new Set(current);
        $('dataset').innerHTML = samples.map((s) =>
          `<i class="${now.has(s) ? 'now' : lab.seen.has(s) ? 'seen' : ''}"></i>`).join('');
        $('stats').innerHTML = stats({ Step: lab.steps, Epoch: format(lab.epochs, 2), Loss: format(trainer.loss(), 3) });
        $('step').disabled = $('epoch').disabled = pending > 0;
        const rows = [...lab.results].sort(([a], [b]) => a - b);
        $('results').innerHTML = rows.length ? `<table>
          <thead><tr><th>Batch size</th><th>Step per epoch</th><th>Loss dopo la prima epoch</th></tr></thead>
          <tbody>${rows.map(([batch, loss]) => `<tr><th scope="row">${batch}</th><td>${TOTAL / batch}</td><td>${format(loss, 3)}</td></tr>`).join('')}</tbody>
        </table>` : '';
      },
    };
    function restart(batch) {
      lab.batch = batch;
      lab.steps = 0;
      lab.seen = new Set();
      current = [];
      pending = 0;
      phase = -1;
      trainer = createTrainer(batch);
    }
    function begin() {
      if (lab.seen.size === TOTAL) lab.seen.clear();
      current = trainer.next();
      phase = 0;
    }
    function finish() {
      trainer.train(current);
      for (const example of current) lab.seen.add(example);
      current = [];
      phase = -1;
      lab.steps++;
      pending--;
      if (lab.epochs === 1) lab.results.set(lab.batch, trainer.loss());
    }
    onSlider('batch', (index) => restart(BATCHES[index]));
    const run = (steps) => {
      pending = steps;
      slow = steps <= 6;
    };
    onClick('step', () => run(1));
    onClick('epoch', () => run((TOTAL - (lab.seen.size % TOTAL)) / lab.batch));
    return lab;
  },

  beats: [
    {
      title: 'Phase e step',
      text: `<p>Ripasso: le <b>phase</b> sono i quattro momenti del lavoro, lo <b>step</b> è il giro completo. A ogni step i weight cambiano una volta sola.</p>
        <p>Qui però nello step entrano più esempi insieme: sono i quadratini evidenziati.</p>`,
      start: (lab) => lab.set(20),
      task: 'Fai uno step e guarda le quattro phase accendersi.',
      done: ({ steps }) => steps >= 1,
      after: 'Quattro phase, uno step, un solo update. E 20 esempi già visti.',
    },
    {
      title: 'Batch: quanti esempi per step',
      text: `<p>La rete non corregge i weight dopo ogni esempio: ne guarda un gruppo, il <b>batch</b>, e usa la media dei loro gradient. Un esempio strano pesa meno.</p>
        <p>La <b>batch size</b> è quanti esempi contiene.</p>`,
      start: (lab) => lab.set(5),
      task: 'Porta la batch size a 30 e fai uno step.',
      done: ({ batch, steps }) => batch === 30 && steps >= 1,
      after: 'Metà dataset in uno step solo. Gli esempi sono presi a caso, senza ripeterli.',
    },
    {
      title: 'Epoch: tutto il dataset una volta',
      text: `<p>Quando la rete ha visto ogni esempio una volta è finita un’<b>epoch</b>. Poi si rimescola e si ricomincia: di solito servono molte epoch.</p>`,
      start: (lab) => lab.set(20),
      task: 'Completa un’epoch.',
      done: ({ epochs }) => epochs >= 1,
      after: '60 esempi diviso 20 per step: 3 step per epoch.',
    },
    {
      title: 'Metti insieme i pezzi',
      text: `<p class="center">step per epoch = esempi ÷ batch size</p>
        <p>Sulle cifre, 60.000 immagini con batch size 32 fanno 1.875 step per epoch.</p>`,
      start: (lab) => lab.set(20),
      task: 'Completa un’epoch in esattamente 6 step.',
      done: ({ steps, epochs }) => steps === 6 && epochs === 1,
      after: '60 ÷ 10 = 6. Se ti dicono «10 epoch», ora sai che gli step dipendono dalla batch size.',
    },
    {
      title: 'Batch piccolo o grande?',
      text: `<p>Piccolo: tanti update, ma ognuno un po’ impreciso. Grande: pochi update, ognuno più affidabile, e sulle schede grafiche si calcola in fretta.</p>`,
      start: (lab) => lab.set(20),
      task: 'Completa un’epoch con batch size 1 e una con 60, poi confronta la loss nella tabella.',
      done: ({ results }) => results.has(1) && results.has(60),
      after: 'Stessi 60 esempi visti, ma con batch size 1 la rete si è corretta 60 volte, con 60 una volta sola. Le vie di mezzo, come 32, sono le più usate.',
    },
  ],
};
