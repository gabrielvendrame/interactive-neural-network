import { exercises, kinds, questions } from '../../exercises/list.js';
import { $ } from '../controls.js';

const answersTo = (question) => [...new Set(exercises.map((e) => e[question]))];

// Un gioco: per ogni esercizio si sceglie la risposta a una delle tre domande.
export default {
  id: 'types',
  title: 'Compito, rete, metodo',
  stage: `
    <h2 id="question"></h2>
    <dl class="kinds-list" id="answers"></dl>
    <div id="quiz" class="quiz"></div>`,

  setup() {
    const lab = {
      set(question) {
        lab.question = question;
        lab.choices = {};
        const answers = answersTo(question);
        $('question').textContent = questions[question];
        $('answers').innerHTML = answers.map((key) =>
          `<div><dt>${kinds[key].name}</dt><dd>${kinds[key].text}</dd></div>`).join('');
        $('quiz').innerHTML = exercises.map(({ path, title, subtitle }) => `
          <label><span><b>${title}</b><small>${subtitle}</small></span>
            <select data-path="${path}"><option value="">Scegli…</option>
              ${answers.map((key) => `<option value="${key}">${kinds[key].name}</option>`).join('')}
            </select><i data-mark="${path}"></i></label>`).join('');
      },
      get solved() { return exercises.every((e) => lab.choices[e.path] === e[lab.question]); },
      draw() {
        for (const e of exercises) {
          const choice = lab.choices[e.path];
          document.querySelector(`[data-mark="${e.path}"]`).textContent = !choice ? '' : choice === e[lab.question] ? '✓' : 'riprova';
        }
      },
    };
    $('quiz').addEventListener('change', ({ target }) => { lab.choices[target.dataset.path] = target.value; });
    lab.set('task');
    return lab;
  },

  beats: [
    {
      title: 'Prima domanda: che compito è?',
      text: `<p>Tre cose si confondono spesso: <b>cosa</b> deve fare la rete, <b>com’è fatta</b> e <b>come impara</b>. Sono scelte separate, come la meta di un viaggio, il mezzo e chi ti insegna a guidarlo.</p>
        <p>Cominciamo dalla meta. A destra trovi le risposte possibili, spiegate, e i sette esercizi.</p>`,
      start: (lab) => lab.set('task'),
      task: 'Abbina ogni esercizio al suo compito. Se sbagli puoi riprovare.',
      done: ({ question, solved }) => question === 'task' && solved,
      after: 'Le due versioni delle cifre hanno lo stesso compito, e anche le due versioni delle auto. Cambia tutto il resto.',
    },
    {
      title: 'Seconda domanda: che rete usa?',
      text: `<p>La forma della rete si chiama <b>architecture</b>. Una <b>convolutional network</b> è questo: una forma, adatta alle immagini. Non è un modo di imparare.</p>
        <p>Ne esistono altre. I <b>transformer</b>, per esempio, sono la forma usata dai programmi che scrivono testi.</p>`,
      start: (lab) => lab.set('network'),
      task: 'Trova la rete di ogni esercizio.',
      done: ({ question, solved }) => question === 'network' && solved,
      after: 'Una sola usa i filter. Tutte le altre sono dense network, e fanno compiti diversissimi: la forma non decide il compito.',
    },
    {
      title: 'Terza domanda: come impara?',
      text: `<p>Qui conta da dove arriva l’aiuto: da un maestro con le risposte, da una gara, oppure dai punti presi provando.</p>`,
      start: (lab) => lab.set('learning'),
      task: 'Trova il modo di imparare di ogni esercizio.',
      done: ({ question, solved }) => question === 'learning' && solved,
      after: 'Cinque hanno un maestro, anche la convolutional network. Solo le auto fanno da sé, in due modi diversi.',
    },
  ],
};
