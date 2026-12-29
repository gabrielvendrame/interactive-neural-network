import { exercises } from '../../exercises/list.js';

// [termine, in italiano, spiegazione, lezione]
const TERMS = [
  ['Accuracy', 'accuratezza', 'Percentuale di risposte giuste.', 'loss/4'],
  ['Action', 'azione', 'La mossa scelta fra quelle possibili.', 'reinforcement'],
  ['Activation', 'attivazione', 'Funzione che trasforma la somma z nell’output del neurone.', 'activation'],
  ['Architecture', 'architettura', 'La forma della rete: quanti layer, di che tipo, collegati come.', 'types/2'],
  ['Backpropagation', 'retropropagazione', 'Riporta l’errore indietro per calcolare tutti i gradient.', 'backprop/3'],
  ['Batch', 'lotto', 'Gruppo di esempi usato in uno step.', 'epoch/2'],
  ['Bias', '–', 'Numero aggiunto alla somma: sposta la soglia del neurone.', 'neuron/3'],
  ['Classification', 'classificazione', 'Scegliere una risposta da una lista.', 'softmax'],
  ['CNN', 'rete convoluzionale', 'Convolutional neural network: una rete con i filter, adatta alle immagini.', 'pooling/4'],
  ['Convolution', 'convoluzione', 'Far scorrere un filter sull’immagine.', 'convolution'],
  ['Dense', 'completamente connesso', 'Layer in cui ogni neurone legge tutti quelli prima.', 'layer/2'],
  ['Discount', 'fattore di sconto', 'Quanto contano i punti futuri rispetto a quelli di adesso.', 'reinforcement/4'],
  ['DQN', '–', 'Deep Q-network: una rete che dà un voto a ogni mossa possibile.', 'reinforcement/5'],
  ['Episode', 'episodio', 'Un tentativo intero, dalla partenza alla fine.', 'reinforcement/2'],
  ['Epoch', 'epoca', 'Un giro completo su tutto il training set.', 'epoch/3'],
  ['Exploration', 'esplorazione', 'Provare mosse a caso per scoprire se c’è di meglio.', 'reinforcement/3'],
  ['Feature map', 'mappa', 'Dove, e quanto, un filter ha trovato ciò che cerca.', 'convolution/2'],
  ['Filter, kernel', 'filtro', 'Piccola griglia di weight che scorre sull’immagine.', 'convolution/3'],
  ['Fitness', 'idoneità', 'Il punteggio di una rete nella neuroevolution.', 'evolution'],
  ['Forward pass', 'passaggio in avanti', 'Calcolo dall’input all’output.', 'backprop'],
  ['Generation', 'generazione', 'Un giro di gara, selection e mutation.', 'evolution/2'],
  ['Gradient', 'gradiente', 'Pendenza della loss rispetto a un parameter.', 'descent'],
  ['Hidden layer', 'strato nascosto', 'Layer fra input e output.', 'layer'],
  ['Learning rate', 'tasso di apprendimento', 'Quanto è lungo ogni passo della discesa.', 'descent/2'],
  ['Logits', '–', 'I punteggi z prima di softmax.', 'softmax'],
  ['Loss', 'funzione di costo', 'Misura dell’errore, da abbassare.', 'loss'],
  ['Mutation', 'mutazione', 'Piccoli cambiamenti a caso nei weight delle copie.', 'evolution/3'],
  ['Neuroevolution', 'neuroevoluzione', 'Imparare con una gara: le reti migliori fanno copie un po’ diverse.', 'evolution'],
  ['Overfitting', 'sovradattamento', 'Imparare a memoria invece di capire.', 'overfitting/2'],
  ['Parameters', 'parametri', 'Weight e bias: tutto ciò che la rete impara.', 'layer/3'],
  ['Phase', 'fase', 'Una parte di uno step: forward, loss, backward o update.', 'backprop/5'],
  ['Policy', 'politica', 'Il modo di comportarsi: quale mossa si sceglie in ogni situazione.', 'reinforcement/2'],
  ['Pooling', 'riduzione', 'Rimpicciolisce una feature map.', 'pooling'],
  ['Population', 'popolazione', 'Tutte le reti in gara nello stesso momento.', 'evolution'],
  ['Q-value', 'valore Q', 'Il voto di una mossa: i punti previsti da lì in poi.', 'reinforcement/2'],
  ['Regression', 'regressione', 'Rispondere con un numero invece che con una scelta.', 'loss/3'],
  ['Reinforcement learning', 'apprendimento per rinforzo', 'Imparare provando, con punti e penalità.', 'reinforcement'],
  ['Reward', 'ricompensa', 'I punti ricevuti dopo una mossa.', 'reinforcement'],
  ['Selection', 'selezione', 'Tenere solo le reti con la fitness più alta.', 'evolution/2'],
  ['Softmax', '–', 'Trasforma i punteggi in probabilità che sommano a 100%.', 'softmax'],
  ['State', 'stato', 'La situazione in un certo istante.', 'reinforcement'],
  ['Step', 'passo', 'Le quattro phase su un batch: un solo update dei weight.', 'epoch'],
  ['Supervised learning', 'apprendimento supervisionato', 'Imparare da esempi con la risposta giusta.', 'types/3'],
  ['Test set', 'dati di verifica', 'Esempi mai studiati, per misurare la rete.', 'overfitting'],
  ['Training', 'addestramento', 'Ripetere step finché la loss scende.', 'epoch'],
  ['Weight', 'peso', 'Quanto conta un input per un neurone.', 'neuron/2'],
];

const table = (rows) => `<div class="table-scroll"><table class="glossary">
  <thead><tr><th>Termine</th><th>In italiano</th><th>Cos’è</th></tr></thead>
  <tbody>${rows.map(([term, italian, text, lesson]) => `<tr>
    <th scope="row">${lesson ? `<a href="#${lesson}">${term}</a>` : term}</th><td>${italian}</td><td>${text}</td></tr>`).join('')}</tbody>
</table></div>`;

export default {
  id: 'glossary',
  title: 'Glossario',
  stage: `
    <h2>Tutti i termini</h2>
    ${table(TERMS)}`,

  setup: () => ({ draw() {} }),

  beats: [
    {
      title: 'E adesso gli esercizi',
      text: `<p>Qui ritrovi ogni termine, con il link alla sua lezione. Negli esercizi il «?» accanto ai nomi ti riporta nel punto giusto del tour.</p>
        <p>Comincia dal Microscopio dei punti 2D: vedrai le phase su una rete che puoi cambiare come vuoi.</p>
        <ol>${exercises.map(({ path, title }) => `<li><a href="../exercises/${path}/index.html">${title}</a></li>`).join('')}</ol>
        <p>In cima a ogni esercizio c’è la scheda «Cosa impari qui»: racconta cosa succede, spiega le parole e dice cosa provare.</p>`,
    },
  ],
};
