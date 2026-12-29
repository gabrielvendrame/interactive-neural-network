import { activations, softmax } from '../../core/activations.js';
import { format } from '../../viz/canvas.js';
import { segmented } from '../../viz/layout.js';
import { $, onChoice, onSlider, showChoice, showSlider, slider } from '../controls.js';

const CLASSES = ['Gatto', 'Cane', 'Pesce'];

export default {
  id: 'softmax',
  title: 'Softmax',
  stage: `
    ${segmented('kind', 'Activation dell’output', { softmax: 'softmax', sigmoid: 'sigmoid' })}
    <div class="row">${CLASSES.map((name, i) => slider(`z${i}`, `z di ${name}`, { min: -5, max: 5, step: 0.1 })).join('')}</div>
    <div class="bars wide" id="bars"></div>
    <p class="formula" id="formula"></p>`,

  setup() {
    const lab = {
      kind: 'softmax',
      z: [0, 0, 0],
      a: [0, 0, 0],
      set(kind, ...z) {
        Object.assign(lab, { kind, z });
      },
      draw() {
        if (lab.kind === 'softmax') softmax(lab.z, lab.a);
        else lab.a = lab.z.map(activations.sigmoid.f);
        showChoice('kind', lab.kind);
        lab.z.forEach((z, i) => showSlider(`z${i}`, z, format(z, 1)));
        const top = Math.max(...lab.a);
        $('bars').innerHTML = CLASSES.map((name, i) => `<div class="${lab.a[i] === top ? 'winner' : ''}">
          <span>${name}</span><i style="--value: ${lab.a[i]}"></i><span>${format(lab.a[i] * 100, 1)}%</span></div>`).join('');
        $('formula').innerHTML = `Somma delle tre: <b>${format(lab.a.reduce((x, y) => x + y) * 100, 0)}%</b>`;
      },
    };
    CLASSES.forEach((_, i) => onSlider(`z${i}`, (v) => { lab.z[i] = v; }));
    onChoice('kind', (kind) => { lab.kind = kind; });
    return lab;
  },

  beats: [
    {
      title: 'Scegliere una classe fra tante',
      text: `<p>Per riconoscere una cifra servono dieci output, uno per classe. I loro z sono punteggi liberi, detti <b>logits</b>.</p>
        <p><b>softmax</b> li trasforma in probabilità che insieme fanno 100%. È una activation particolare: guarda tutto il layer, non un neurone alla volta.</p>`,
      start: (lab) => lab.set('softmax', 0, 0, 0),
      task: 'Convinci la rete che è un gatto: più del 90%.',
      done: ({ kind, a }) => kind === 'softmax' && a[0] > 0.9,
      after: 'Alzando il gatto, cane e pesce sono scesi da soli: la probabilità totale è sempre 100%.',
    },
    {
      title: 'Contano le differenze',
      text: `<p>A softmax non importa quanto vale un punteggio, ma quanto è distante dagli altri. Ogni punto di vantaggio moltiplica la probabilità per circa 2,7.</p>`,
      start: (lab) => lab.set('softmax', 3, -1, 1),
      task: 'Rendi la rete del tutto indecisa: un terzo a testa.',
      done: ({ kind, a }) => kind === 'softmax' && Math.max(...a) - Math.min(...a) < 0.03,
      after: 'Tre z uguali danno tre probabilità uguali, che valgano 5 o −5.',
    },
    {
      title: 'softmax o sigmoid?',
      text: `<p>Con <b>softmax</b> le classi sono in gara: ne vince una. Con <b>sigmoid</b> ogni output risponde al proprio sì o no, senza guardare gli altri.</p>
        <p>Una foto può contenere sia un gatto sia un cane: in quel caso serve sigmoid.</p>`,
      start: (lab) => lab.set('softmax', 4, 4, -2),
      task: 'Ottieni gatto e cane tutti e due sopra il 90%.',
      done: ({ a }) => a[0] > 0.9 && a[1] > 0.9,
      after: 'Con softmax era impossibile: due classi non possono superare entrambe il 50%.',
    },
  ],
};
