import { shuffle } from './random.js';

// Estrae gli esempi a caso senza ripeterli. Un giro completo è un'epoca.
export class Sampler {
  constructor(samples, random) {
    this.samples = samples.slice();
    this.random = random;
    this.cursor = samples.length; // forza il primo mescolamento
    this.seen = 0;
  }

  next(count) {
    const batch = [];
    while (batch.length < count) {
      if (this.cursor >= this.samples.length) {
        shuffle(this.samples, this.random);
        this.cursor = 0;
      }
      batch.push(this.samples[this.cursor++]);
    }
    this.seen += count;
    return batch;
  }

  get epoch() {
    return this.seen / this.samples.length;
  }
}
