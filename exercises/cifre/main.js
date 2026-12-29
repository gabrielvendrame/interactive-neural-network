import { runDigits } from './digits.js';

runDigits({
  title: 'Cifre scritte a mano',
  subtitle: 'Disegna un numero: la rete prova a leggerlo.',
  defaults: { hidden: [32], activation: 'relu', learningRate: 0.1, batchSize: 32 },
  limits: { neurons: 32, batch: 64 },
  texts: {
    probe: 'I nodi mostrano come la rete legge l’immagine nel riquadro. Dai 784 pixel partono solo i collegamenti più influenti: clicca un neurone per vederne di più.',
  },
});
