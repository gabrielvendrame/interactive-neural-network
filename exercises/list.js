// Scheda di ogni esercizio, nell'ordine consigliato. Le tre etichette sono
// chiavi di kinds: il compito, il tipo di rete e il modo di imparare.

export const questions = {
  task: 'Che compito è?',
  network: 'Che rete usa?',
  learning: 'Come impara?',
};

export const kinds = {
  // Compito: che cosa deve rispondere la rete.
  binary: { name: 'Binary classification', text: 'Scegliere fra due risposte: sì o no, blu o rosso.' },
  multiclass: { name: 'Multiclass classification', text: 'Scegliere una risposta fra tante: 0, 1, 2… fino a 9.' },
  regression: { name: 'Regression', text: 'Rispondere con un numero, non con una scelta. Per esempio quanto rosso c’è in un colore.' },
  keypoints: { name: 'Keypoint detection', text: 'Dire dove si trovano dei punti in un’immagine. È una regression in cui i numeri sono posizioni.' },
  control: { name: 'Control', text: 'Decidere cosa fare, un istante dopo l’altro.' },

  // Tipo di rete: come sono collegati i neuroni.
  dense: { name: 'Dense network', text: 'La rete più semplice: ogni neurone è collegato a tutti quelli del layer prima.' },
  cnn: { name: 'Convolutional network (CNN)', text: 'Una rete fatta per le immagini: piccoli filter le scorrono pezzo per pezzo. È un tipo di rete, non un modo di imparare.' },

  // Modo di imparare: come si trovano i weight giusti.
  supervised: { name: 'Supervised learning', text: 'C’è la risposta giusta per ogni esempio, come con un maestro che corregge i compiti.' },
  evolution: { name: 'Neuroevolution', text: 'Tante reti fanno una gara. Le migliori restano e fanno delle copie un po’ diverse, come in natura.' },
  reinforcement: { name: 'Reinforcement learning', text: 'Una rete sola prova, prende punti o li perde, e la volta dopo fa meglio. Come insegnare un gioco a un cane con i biscotti.' },
};

// Concetti già spiegati altrove, riusati in più schede: [nome, spiegazione, lezione del tour].
const LOSS = ['Loss', 'Un numero che dice quanto la rete ha sbagliato. Più è basso, meglio è.', 'loss'];
const TEST = ['Training e test', 'Con alcuni esempi la rete studia, con altri fa l’esame. Così si scopre se ha capito o ha solo imparato a memoria.', 'overfitting'];
const SENSORS = ['Input e output', 'L’auto riceve sei numeri: quanta strada libera c’è in cinque direzioni e quanto va veloce.', 'neuron'];

export const exercises = [
  {
    path: 'punti-2d',
    title: 'Punti 2D',
    subtitle: 'Dividere i punti blu da quelli rossi.',
    task: 'binary', network: 'dense', learning: 'supervised',
    story: 'Su un foglio ci sono punti blu e punti rossi. La rete guarda dove si trova un punto e deve indovinare il suo colore. All’inizio tira a caso; poi le diciamo ogni volta la risposta giusta e lei si corregge.',
    concepts: [
      ['Neuron', 'Un piccolo calcolatore: riceve numeri, li somma e ne manda avanti uno.', 'neuron'],
      ['Weight', 'Quanto conta ogni numero che arriva. Imparare vuol dire cambiare i weight.', 'neuron/2'],
      ['Hidden layer', 'I neuroni in mezzo. Senza di loro la rete sa tracciare solo una riga dritta.', 'layer/4'],
      ['Activation', 'La curva che permette di piegare quella riga.', 'activation'],
      LOSS,
      ['Backpropagation', 'L’errore torna indietro nella rete, per capire quale weight ha sbagliato e di quanto.', 'backprop/3'],
    ],
    steps: [
      'Premi «Phase successiva» più volte: vedi un punto entrare, la risposta uscire e l’errore tornare indietro.',
      'Passa a «Training» e premi «Avvia»: lo sfondo si colora mentre la rete impara.',
      'Premi due volte «− Layer», poi di nuovo «Avvia»: senza hidden layer la rete non ce la fa più.',
    ],
  },
  {
    path: 'immagine',
    title: 'Ridisegna un’immagine',
    subtitle: 'Imparare il colore di ogni quadratino.',
    task: 'regression', network: 'dense', learning: 'supervised',
    story: 'Diamo alla rete un posto nell’immagine, per esempio «in alto a destra», e lei deve dire di che colore è. Se impara il colore di tutti i posti, ha ridisegnato l’immagine da sola.',
    concepts: [
      ['Regression', 'La risposta è un numero. Qui sono tre: quanto rosso, quanto verde e quanto blu.', 'loss/3'],
      ['Mean squared error', 'La loss per i numeri: conta quanto è distante il colore detto da quello giusto.', 'loss/3'],
      ['Learning rate', 'Quanto è grande ogni correzione. Troppo piccola: lentissima. Troppo grande: impazzisce.', 'descent/2'],
      ['Batch', 'La rete guarda un gruppetto di pixel, poi si corregge una volta sola.', 'epoch/2'],
      ['Epoch', 'Un giro completo su tutti i pixel dell’immagine.', 'epoch/3'],
      ['Feature engineering', 'Preparare meglio gli input. Le «onde» aiutano la rete a vedere i dettagli piccoli.'],
    ],
    steps: [
      'Scegli «Training», velocità massima, e premi «Avvia»: l’immagine appare a poco a poco.',
      'Scegli «Scacchi»: la rete fa fatica, perché ci sono troppi dettagli.',
      'Porta «Onde negli input» a 2 e riavvia: ora ci riesce.',
    ],
  },
  {
    path: 'cifre',
    title: 'Cifre scritte a mano',
    subtitle: 'Leggere il numero che disegni.',
    task: 'multiclass', network: 'dense', learning: 'supervised',
    story: 'La rete guarda migliaia di numeri scritti da persone vere, e per ognuno le diciamo che numero è. Poi ne disegni uno tu, che non ha mai visto, e lei prova a leggerlo.',
    concepts: [
      ['Pixel', 'I quadratini di cui è fatta un’immagine. Qui sono 784, e ognuno è un input: 0 se è vuoto, 1 se è pieno di inchiostro.'],
      ['Classification', 'Scegliere una risposta da una lista. Qui la lista ha dieci voci, le cifre da 0 a 9.', 'softmax'],
      ['Softmax', 'Trasforma i punteggi in percentuali: «al 90% è un 3».', 'softmax'],
      ['Cross-entropy', 'La loss per quando si sceglie: punisce molto chi è sicuro e sbaglia.', 'loss/2'],
      TEST,
      ['Overfitting', 'Imparare a memoria. Va benissimo sui numeri già visti, male su quelli nuovi.', 'overfitting/2'],
    ],
    steps: [
      'Scegli «Training», velocità massima, premi «Avvia» e aspetta una ventina di secondi.',
      'Disegna un numero nel riquadro e guarda le percentuali.',
      'Scegli 500 immagini e riavvia: quelle già viste arrivano al 100%, quelle nuove no. È l’overfitting.',
    ],
  },
  {
    path: 'linee',
    title: 'Linee sulle forme',
    subtitle: 'Trovare gli angoli di un triangolo.',
    task: 'keypoints', network: 'dense', learning: 'supervised',
    story: 'La rete guarda il disegno di una forma e dice dove sono i suoi angoli. Noi li uniamo con delle righe e vediamo se combaciano con il disegno.',
    concepts: [
      ['Keypoint', 'Un punto importante in un’immagine. Qui sono gli angoli; in una foto possono essere occhi, mani o ginocchia.'],
      ['Regression con tanti output', 'Ogni angolo ha due numeri: quanto è a destra e quanto è in basso. Un triangolo ne ha sei in tutto.', 'loss/3'],
      ['Synthetic data', 'Gli esempi li disegna il computer, quindi conosce già la risposta giusta.'],
      ['Rumore', 'Parti rovinate del disegno. La rete impara a immaginare quello che manca.'],
      TEST,
    ],
    steps: [
      'Scegli «Training», velocità massima, e premi «Avvia»: le righe si avvicinano ai bordi.',
      'Disegna tu un triangolo nel riquadro.',
      'Alza «Pixel cancellati» e riavvia: la rete ritrova gli angoli anche se manca metà del disegno.',
    ],
  },
  {
    path: 'convoluzione',
    title: 'Cifre con i filter',
    subtitle: 'Leggere i numeri guardandoli un pezzetto alla volta.',
    task: 'multiclass', network: 'cnn', learning: 'supervised',
    story: 'Il compito è lo stesso delle cifre scritte a mano, e anche il modo di imparare. Cambia la rete: invece di guardare tutti i pixel insieme, fa scorrere delle piccole lenti sull’immagine. Ogni lente impara a cercare una cosa, per esempio un bordo.',
    concepts: [
      ['Filter', 'La piccola lente: una griglia di 5 × 5 weight che si accende quando trova ciò che cerca.', 'convolution/3'],
      ['Convolution', 'Far scorrere la lente su tutta l’immagine.', 'convolution'],
      ['Feature map', 'Il disegno che ne esce: mostra dove la lente ha trovato qualcosa.', 'convolution/2'],
      ['Weight sharing', 'La lente è sempre la stessa in ogni punto. Per questo servono molti meno weight.', 'convolution/4'],
      ['Pooling', 'Rimpicciolire il disegno tenendo solo i valori più forti.', 'pooling'],
      ['ReLU', 'Spegne i valori negativi e lascia passare quelli positivi.', 'activation/4'],
    ],
    steps: [
      'Premi «Phase successiva» un po’ di volte: vedi le lenti scorrere e le feature map riempirsi.',
      'Passa a «Training», velocità massima, e premi «Avvia» per una ventina di secondi.',
      'Clicca un punto di una feature map per scoprire quale pezzetto dell’immagine sta guardando.',
    ],
  },
  {
    path: 'circuito',
    title: 'Auto in gara',
    subtitle: 'Cinquanta auto corrono: le migliori passano il turno.',
    task: 'control', network: 'dense', learning: 'evolution',
    story: 'Cinquanta auto partono insieme, ognuna con la sua rete. All’inizio guidano a caso. Quelle che fanno più strada restano; le altre diventano copie delle migliori, con piccoli cambiamenti. Gara dopo gara, le auto guidano meglio. Nessuna auto impara mentre corre: migliora il gruppo.',
    concepts: [
      SENSORS,
      ['Population', 'Tutte le auto in gara insieme.', 'evolution'],
      ['Fitness', 'Il punteggio di ogni auto: quanta strada ha fatto.', 'evolution'],
      ['Selection', 'Si tengono solo le auto con la fitness più alta.', 'evolution/2'],
      ['Mutation', 'Le copie hanno i weight cambiati un pochino a caso. Qualche cambiamento, per fortuna, migliora.', 'evolution/3'],
      ['Generation', 'Una gara intera, poi si riparte con le auto nuove.', 'evolution/2'],
    ],
    steps: [
      'Premi «Avvia» e guarda la prima gara: quasi tutte finiscono fuori.',
      'Alza la velocità e aspetta una quindicina di generation.',
      'Porta «Mutation» a 0: tutte le copie sono uguali e nessuno migliora più.',
    ],
  },
  {
    path: 'rinforzo',
    title: 'Un’auto che impara provando',
    subtitle: 'Una sola auto, tanti tentativi, punti e penalità.',
    task: 'control', network: 'dense', learning: 'reinforcement',
    story: 'La pista è la stessa della gara, ma c’è una sola auto. Prende punti quando avanza e li perde quando esce. A ogni mossa la rete dà un voto a «sinistra», «dritto» e «destra»; poi vede quanti punti arrivano davvero e corregge i voti. Qui l’auto impara mentre guida.',
    concepts: [
      ['State', 'Quello che l’auto vede in questo momento: la strada libera intorno e la sua velocità.', 'reinforcement'],
      ['Action', 'La mossa che sceglie: sinistra, dritto o destra.', 'reinforcement'],
      ['Reward', 'I punti che riceve dopo la mossa. Sono il suo unico maestro.', 'reinforcement'],
      ['Episode', 'Un tentativo intero, dalla partenza fino a quando esce o scade il tempo.', 'reinforcement/2'],
      ['Q-value', 'Il voto di una mossa: quanti punti l’auto pensa di raccogliere da lì in poi.', 'reinforcement/2'],
      ['Exploration', 'Provare ogni tanto una mossa a caso, per scoprire se ce n’è una migliore.', 'reinforcement/3'],
      ['Discount', 'Quanto contano i punti di dopo rispetto a quelli di adesso.', 'reinforcement/4'],
      ['Deep Q-network (DQN)', 'Il nome di questo metodo: una rete neurale che impara a dare i voti alle mosse.', 'reinforcement/5'],
    ],
    steps: [
      'Premi «Una mossa» qualche volta e leggi i tre riquadri: cosa vede, cosa fa, quanti punti prende.',
      'Premi «Avvia» con velocità 5×: dopo circa 40 episode di solito completa il primo giro.',
      'Premi «Fammi vedere cosa sai fare»: guida senza mosse a caso.',
      'Metti «Exploration» su «Mai» e premi «Ricomincia»: di solito resta bloccata, perché non prova mai niente di nuovo.',
    ],
  },
];

export const exerciseAt = (path) => exercises.find((e) => e.path === path);
