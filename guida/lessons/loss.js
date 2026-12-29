import { losses } from '../../core/network.js';
import { format, theme } from '../../viz/canvas.js';
import { segmented } from '../../viz/layout.js';
import { $, onChoice, onSlider, showChoice, showSlider, slider } from '../controls.js';
import { Plot } from '../plot.js';

const KINDS = { bce: 'Binary cross-entropy', mse: 'Mean squared error' };
const logit = (p) => Math.log(p / (1 - p));

export default {
  id: 'loss',
  title: 'Loss',
  stage: `
    ${segmented('kind', 'Loss', KINDS)}
    <canvas id="curve" class="plot" role="img" aria-label="Loss per ogni possibile output"></canvas>
    <p class="formula" id="formula"></p>
    <div class="row">
      ${slider('output', 'Output della rete', { min: 0.01, max: 0.99, step: 0.01 })}
      <div class="field"><span>Risposta giusta (target)</span>${segmented('target', 'Risposta giusta', { 0: '0', 1: '1' })}</div>
    </div>`,

  setup() {
    const value = (output) => losses[lab.kind].value(logit(output), output, lab.target);
    const lab = {
      set(kind, output, target) {
        Object.assign(lab, { kind, output, target });
      },
      get loss() { return value(lab.output); },
      draw() {
        showChoice('kind', lab.kind);
        showChoice('target', lab.target);
        showSlider('output', lab.output);
        plot.draw({ curves: [{ f: value, color: theme.train }], point: { x: lab.output, y: lab.loss } });
        $('formula').innerHTML = `La rete dice ${format(lab.output)}, la risposta giusta è ${lab.target}: loss = <b>${format(lab.loss)}</b>`;
      },
    };
    const pick = (output) => { lab.output = Math.max(0.01, Math.min(0.99, output)); };
    const plot = new Plot($('curve'), {
      x: [0.005, 0.995], y: [0, 5], xTicks: [0.2, 0.4, 0.6, 0.8], yTicks: [0, 1, 2, 3, 4, 5],
      xName: 'output', yName: 'loss', onPick: pick,
    });
    onSlider('output', pick);
    onChoice('kind', (kind) => { lab.kind = kind; });
    onChoice('target', (target) => { lab.target = Number(target); });
    return lab;
  },

  beats: [
    {
      title: 'Un numero che dice quanto hai sbagliato',
      text: `<p>La <b>loss</b> confronta l’output con la risposta giusta, il <b>target</b>. Vale 0 se la rete è perfetta e cresce con l’errore.</p>
        <p>Tutto il training ha un solo scopo: abbassare questo numero.</p>`,
      start: (lab) => lab.set('bce', 0.4, 1),
      task: 'La risposta giusta è 1. Porta la loss sotto 0,1.',
      done: ({ loss, target }) => target === 1 && loss < 0.1,
      after: 'Serve un output sopra 0,9. Dire 0,6 sarebbe già «giusto», ma la loss chiede anche sicurezza.',
    },
    {
      title: 'Sbagliare con sicurezza costa caro',
      text: `<p>La <b>binary cross-entropy</b> (BCE) è la loss per le domande sì o no. Cresce sempre più in fretta quando la rete è sicura della risposta sbagliata.</p>`,
      start: (lab) => lab.set('bce', 0.6, 1),
      task: 'Fai salire la loss sopra 3.',
      done: ({ kind, loss }) => kind === 'bce' && loss > 3,
      after: 'Un errore indeciso costa 0,7, uno sicurissimo più di 3. Più la loss è ripida, più forte è la correzione.',
    },
    {
      title: 'Ogni domanda ha la sua loss',
      text: `<ul>
          <li><b>BCE</b>: sì o no. La usano i punti 2D.</li>
          <li><b>Cross-entropy</b>: una classe fra tante, insieme a softmax. La usano le cifre.</li>
          <li><b>Mean squared error</b> (MSE): valori continui. La usano i colori dell’immagine e i vertici delle forme.</li>
        </ul>`,
      start: (lab) => lab.set('bce', 0.03, 1),
      task: 'Lascia l’output dov’è e confronta lo stesso errore con la mean squared error.',
      done: ({ kind }) => kind === 'mse',
      after: 'Lo stesso errore passa da 3,51 a 0,47. Per un sì o no la MSE è troppo gentile; per un colore va benissimo.',
    },
    {
      title: 'Loss o accuracy?',
      text: `<p>L’<b>accuracy</b> è la percentuale di risposte giuste: si capisce al volo, ma cambia a scatti. Se l’output passa da 0,2 a 0,4 l’accuracy resta ferma, la loss invece migliora.</p>
        <p>Per questo la rete impara dalla loss, e l’accuracy serve a noi per giudicarla.</p>`,
      start: (lab) => lab.set('bce', 0.2, 1),
    },
  ],
};
