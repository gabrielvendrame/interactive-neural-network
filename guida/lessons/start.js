import { format } from '../../viz/canvas.js';
import { $, onClick, onSlider, showSlider, slider } from '../controls.js';

const EXAMPLES = [[1, 2], [2, 4], [3, 6]]; // numero che entra, risposta giusta
const PACE = 350; // ms fra due correzioni
const RATE = 0.08;

export default {
  id: 'start',
  title: 'Si parte da zero',
  stage: `
    <table class="machine">
      <thead><tr><th>Entra</th><th>La macchina dice</th><th>Risposta giusta</th><th>Errore</th></tr></thead>
      <tbody id="examples"></tbody>
    </table>
    <p class="formula" id="formula"></p>
    ${slider('knob', 'La manopola', { min: -1, max: 4, step: 0.1 })}
    <div class="actions"><button id="auto" class="primary"></button></div>
    <div id="trial">
      ${slider('fresh', 'Un numero nuovo da far entrare', { min: 1, max: 20, step: 1 })}
      <p class="formula" id="answer"></p>
    </div>`,

  setup() {
    let wait = 0;
    const errors = () => EXAMPLES.map(([x, y]) => lab.knob * x - y);
    const lab = {
      set(knob, { trial = false } = {}) {
        Object.assign(lab, { knob, fresh: 1, alone: false, running: false });
        $('trial').hidden = !trial;
      },
      get error() { return errors().reduce((sum, e) => sum + Math.abs(e), 0); },
      // La macchina gira la manopola da sola, un po' alla volta, contro il gradient.
      tick(elapsed) {
        if (!lab.running) return false;
        wait -= elapsed;
        if (wait > 0) return false;
        wait = PACE;
        lab.knob -= RATE * EXAMPLES.reduce((sum, [x, y]) => sum + (lab.knob * x - y) * x, 0) / EXAMPLES.length;
        if (lab.error < 0.05) {
          lab.knob = 2;
          lab.running = false;
          lab.alone = true;
        }
        return true;
      },
      draw() {
        showSlider('knob', lab.knob, format(lab.knob, 1));
        showSlider('fresh', lab.fresh, lab.fresh);
        $('examples').innerHTML = EXAMPLES.map(([x, y], i) =>
          `<tr><th scope="row">${x}</th><td>${format(lab.knob * x, 1)}</td><td>${y}</td><td>${format(Math.abs(errors()[i]), 1)}</td></tr>`).join('');
        $('formula').innerHTML = `La macchina moltiplica il numero per la manopola. Errore in tutto: <b>${format(lab.error, 1)}</b>`;
        $('auto').textContent = lab.running ? 'Sta imparando…' : 'Impara da sola';
        $('auto').disabled = lab.running;
        $('answer').innerHTML = `Entra ${lab.fresh}, esce <b>${format(lab.knob * lab.fresh, 1)}</b>`;
      },
    };
    onSlider('knob', (v) => {
      lab.knob = v;
      lab.running = false;
    });
    onSlider('fresh', (v) => { lab.fresh = v; });
    onClick('auto', () => {
      lab.running = true;
      wait = 0;
    });
    lab.set(0.5);
    return lab;
  },

  beats: [
    {
      title: 'Una macchina con una manopola',
      text: `<p>Un programma normale segue le istruzioni di chi lo scrive. Una <b>rete neurale</b> no: riceve degli <b>esempi</b> e cerca da sola la regola.</p>
        <p>Cominciamo dalla più piccola possibile. Entra un numero, esce un altro numero. In mezzo c’è una sola manopola.</p>`,
      start: (lab) => lab.set(0.5),
      task: 'Gira la manopola finché la macchina dà tutte le risposte giuste.',
      done: ({ error, alone }) => !alone && error < 0.05,
      after: 'La manopola giusta è 2: la regola era «il doppio». Tu l’hai trovata guardando l’errore, non leggendo la regola.',
    },
    {
      title: 'Adesso fa da sola',
      text: `<p>Una rete impara così: prova, guarda quanto ha sbagliato, gira un po’ la manopola dalla parte giusta e riprova. Tante volte.</p>
        <p>Le manopole si chiamano <b>weight</b>. Questa macchina ne ha una, le reti degli esercizi da poche decine a decine di migliaia.</p>`,
      start: (lab) => lab.set(-0.5),
      task: 'Premi «Impara da sola» e guarda l’errore scendere.',
      done: ({ alone }) => alone,
      after: 'Nessuno le ha detto «fai il doppio». Ha solo cercato di sbagliare meno: questo è <b>imparare</b>, per una rete.',
    },
    {
      title: 'E con un numero mai visto?',
      text: `<p>Gli esempi erano solo 1, 2 e 3. Se la macchina ha capito la regola, deve saper rispondere anche agli altri numeri.</p>`,
      start: (lab) => lab.set(2, { trial: true }),
      task: 'Fai entrare un numero più grande di 10.',
      done: ({ fresh }) => fresh > 10,
      after: 'Risposta giusta, anche se quel numero non l’aveva mai visto. È lo scopo di tutto. Ora vediamo di cosa è fatta una rete vera.',
    },
  ],
};
