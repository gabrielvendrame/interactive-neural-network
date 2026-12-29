import { activations } from '../../core/activations.js';
import { format, theme } from '../../viz/canvas.js';
import { segmented } from '../../viz/layout.js';
import { $, onChoice, onSlider, showChoice, showSlider, slider } from '../controls.js';
import { Plot } from '../plot.js';

const functions = {
  none: { label: 'Nessuna', f: (z) => z, derivative: () => 1 },
  ...activations,
};
const REAL = Object.keys(activations);

export default {
  id: 'activation',
  title: 'Activation',
  stage: `
    ${segmented('kind', 'Activation', Object.fromEntries(Object.entries(functions).map(([k, v]) => [k, v.label])))}
    <canvas id="curve" class="plot" role="img" aria-label="Curva della activation e della sua pendenza"></canvas>
    <div class="legend">
      <span><i class="key train"></i>Activation: a = f(z)</span>
      <span><i class="key test"></i>Pendenza (derivative)</span>
    </div>
    <p class="formula" id="formula"></p>
    ${slider('z', 'z, la somma del neurone', { min: -5, max: 5, step: 0.05 })}`,

  setup() {
    const lab = {
      kind: 'none',
      z: 1,
      seen: new Set(),
      set(kind, z) {
        Object.assign(lab, { kind, z });
        lab.seen = new Set([kind]);
      },
      get a() { return functions[lab.kind].f(lab.z); },
      get slope() { return functions[lab.kind].derivative(lab.z, lab.a); },
      draw() {
        const { label, f, derivative } = functions[lab.kind];
        showChoice('kind', lab.kind);
        showSlider('z', lab.z);
        plot.draw({
          curves: [
            { f: (z) => derivative(z, f(z)), color: theme.test, dash: [6, 5] },
            { f, color: theme.train },
          ],
          point: { x: lab.z, y: lab.a },
          tangent: lab.slope,
        });
        $('formula').innerHTML = `${lab.kind === 'none' ? 'a = z' : `a = ${label}(${format(lab.z)})`} = <b>${format(lab.a)}</b> · pendenza <b>${format(lab.slope)}</b>`;
      },
    };
    const plot = new Plot($('curve'), {
      x: [-5, 5], y: [-1.5, 3], xTicks: [-4, -2, 0, 2, 4], yTicks: [-1, 0, 1, 2, 3], xName: 'z', yName: 'a',
      onPick: (z) => { lab.z = z; },
    });
    onSlider('z', (z) => { lab.z = z; });
    onChoice('kind', (kind) => {
      lab.kind = kind;
      lab.seen.add(kind);
    });
    return lab;
  },

  beats: [
    {
      title: 'Perché serve una curva',
      text: `<p>La <b>activation function</b> trasforma la somma z nell’output <b>a</b> del neurone.</p>
        <p>Senza, una rete di tanti strati sarebbe una somma di somme, cioè ancora una somma sola: potrebbe tracciare soltanto una retta. È la curva che le permette di piegare i confini.</p>`,
      start: (lab) => lab.set('none', 1),
      task: 'Guarda la forma delle tre activation: tanh, ReLU e sigmoid.',
      done: ({ seen }) => REAL.every((kind) => seen.has(kind)),
      after: 'Tutte e tre piegano la retta, ognuna a modo suo. Vediamole una per una.',
    },
    {
      title: 'tanh: da −1 a 1',
      text: `<p>Schiaccia qualsiasi numero fra −1 e 1, con lo 0 al centro. Il neurone può quindi dire sì, no oppure «non so».</p>
        <p>Va bene negli hidden layer delle reti piccole, come quella dei punti 2D.</p>`,
      start: (lab) => lab.set('tanh', 0),
      task: 'Trova uno z che accende il neurone oltre 0,95.',
      done: ({ kind, a }) => kind === 'tanh' && a > 0.95,
      after: 'Basta z intorno a 1,8. Oltre, l’output quasi non cambia più: il neurone è <b>saturo</b>.',
    },
    {
      title: 'sigmoid: da 0 a 1',
      text: `<p>Ha la stessa forma a S, ma va da 0 a 1. Per questo si legge come una probabilità.</p>
        <p>Si usa soprattutto nell’output, quando la domanda è un sì o un no.</p>`,
      start: (lab) => lab.set('sigmoid', 3),
      task: 'Trova lo z in cui la rete è del tutto indecisa: 50%.',
      done: ({ kind, a }) => kind === 'sigmoid' && Math.abs(a - 0.5) < 0.02,
      after: 'z = 0 vale 0,5. Il confine che hai mosso nella prima lezione era la linea dei punti in cui z = 0.',
    },
    {
      title: 'ReLU: passa solo il positivo',
      text: `<p><b>Rectified Linear Unit</b>: se z è positivo lo lascia com’è, altrimenti dà 0. È velocissima da calcolare e non si satura verso l’alto.</p>
        <p>È la scelta più comune negli hidden layer delle reti profonde. Leaky ReLU e GELU sono varianti che lasciano passare qualcosa anche sotto lo zero.</p>`,
      start: (lab) => lab.set('relu', 2),
      task: 'Spegni il neurone.',
      done: ({ kind, a }) => kind === 'relu' && a === 0,
      after: 'Sotto lo zero anche la pendenza è 0: per questo esempio il neurone non impara nulla. Se succede con tutti gli esempi si parla di <b>dead ReLU</b>.',
    },
    {
      title: 'La pendenza decide quanto si impara',
      text: `<p>La linea tratteggiata è la <b>derivative</b>, cioè la pendenza della curva. Durante il training la correzione di ogni weight viene moltiplicata per questo numero.</p>
        <p>Dove la curva è piatta, la correzione quasi sparisce.</p>`,
      start: (lab) => lab.set('tanh', 0),
      task: 'Con tanh, trova un punto in cui la pendenza scende sotto 0,05.',
      done: ({ kind, slope }) => kind === 'tanh' && slope < 0.05,
      after: 'È il <b>vanishing gradient</b>: con molti layer saturi, ai primi arriva una correzione quasi nulla. È uno dei motivi del successo di ReLU, che da accesa ha pendenza 1.',
    },
  ],
};
