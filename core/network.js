import { softmax } from './activations.js';
import { Conv, Dense, Pool } from './layers.js';

// Le loss disponibili, con l'attivazione d'uscita e ∂loss/∂z.
export const losses = {
  // Sì o no. Usa z per non calcolare mai log(0).
  bce: {
    output: 'sigmoid',
    value: (z, a, y) => Math.max(z, 0) - z * y + Math.log1p(Math.exp(-Math.abs(z))),
    delta: (a, y) => a - y,
  },
  // Valori continui, come i colori.
  mse: {
    output: 'sigmoid',
    value: (z, a, y) => 0.5 * (a - y) ** 2,
    delta: (a, y) => (a - y) * a * (1 - a),
  },
  // Valori senza limiti. NaN = nessuna risposta per quell'uscita, che quindi non
  // si corregge. Gli errori oltre 1 contano come 1, per non dare scossoni.
  huber: {
    output: 'linear',
    value: (z, a, y) => {
      const error = Math.abs(a - y);
      if (Number.isNaN(y)) return 0;
      return error < 1 ? 0.5 * error ** 2 : error - 0.5;
    },
    delta: (a, y) => (Number.isNaN(y) ? 0 : Math.max(-1, Math.min(1, a - y))),
  },
  // Una classe fra tante: le uscite sono probabilità che sommano a 1.
  ce: {
    output: 'softmax',
    value: (z, a, y) => (y > 0 ? -y * Math.log(Math.max(a, 1e-300)) : 0),
    delta: (a, y) => a - y,
  },
};

// sizes: numero di ingressi, neuroni nascosti, uscite.
// filters: se presente, l'ingresso è un'immagine quadrata e prima degli strati
// densi ci sono blocchi convoluzione + riduzione, con quel numero di filtri.
export class Network {
  constructor({ sizes, filters = [], activation = 'tanh', loss = 'bce', random = Math.random }) {
    this.lossName = loss;
    this.activation = activation;
    this.input = new Float64Array(sizes[0]);
    this.layers = [];

    let from = { maps: 1, side: Math.sqrt(sizes[0]) };
    filters.forEach((count, i) => {
      const conv = new Conv({ from, filters: count, size: i ? 3 : 5, activation, random });
      from = new Pool({ from: conv });
      this.layers.push(conv, from);
    });
    sizes.slice(1).forEach((nOut, i) => {
      const isOutput = i === sizes.length - 2;
      this.layers.push(new Dense({
        nIn: this.layers.at(-1)?.nOut ?? sizes[0],
        nOut,
        activation: isOutput ? losses[loss].output : activation,
        random,
      }));
    });
    this.sizes = [sizes[0], ...this.layers.map((l) => l.nOut)];
  }

  // Rete con gli stessi pesi ma attivazioni proprie, per valutare altri punti.
  createViewer() {
    const viewer = Object.assign(Object.create(Network.prototype), this);
    viewer.input = new Float64Array(this.input.length);
    viewer.layers = this.layers.map((l) => l.twin());
    return viewer;
  }

  // Copia indipendente, con pesi propri.
  clone() {
    const copy = this.createViewer();
    for (const layer of copy.layers) {
      layer.W = layer.W.slice();
      layer.b = layer.b.slice();
    }
    return copy;
  }

  get weightCount() {
    return this.layers.reduce((sum, { W, b }) => sum + W.length + b.length, 0);
  }

  // Attivazioni che entrano nello strato l.
  inputOf(l) {
    return l === 0 ? this.input : this.layers[l - 1].a;
  }

  get output() {
    return this.layers.at(-1).a;
  }

  // --- Avanti -------------------------------------------------------------

  setInput(x) {
    this.input.set(x);
  }

  // a = f(z)
  forwardLayer(l) {
    const layer = this.layers[l];
    const { z, a, fn } = layer;
    layer.combine(this.inputOf(l));
    if (!fn) return softmax(z, a); // unica attivazione che guarda tutto lo strato
    for (let j = 0; j < a.length; j++) a[j] = fn.f(z[j]);
  }

  forward(x) {
    this.setInput(x);
    for (let l = 0; l < this.layers.length; l++) this.forwardLayer(l);
    return this.output;
  }

  loss(target) {
    const { z, a } = this.layers.at(-1);
    const { value } = losses[this.lossName];
    let sum = 0;
    for (let j = 0; j < z.length; j++) sum += value(z[j], a[j], target[j]);
    return sum;
  }

  // --- Indietro -----------------------------------------------------------

  // delta[j] = ∂loss/∂z[j]. Va chiamata dall'ultimo strato al primo.
  backwardLayer(l, target) {
    const layer = this.layers[l];
    const { z, a, delta, fn } = layer;

    if (l === this.layers.length - 1) {
      const error = losses[this.lossName].delta;
      for (let j = 0; j < delta.length; j++) delta[j] = error(a[j], target[j]);
    } else {
      const next = this.layers[l + 1];
      const blame = next.toInputs(next.delta);
      for (let j = 0; j < delta.length; j++) delta[j] = blame[j] * fn.derivative(z[j], a[j]);
    }
    layer.addGradients(this.inputOf(l));
  }

  backward(target) {
    for (let l = this.layers.length - 1; l >= 0; l--) this.backwardLayer(l, target);
  }

  // ∂z/∂ingressi di un neurone: quali ingressi lo spingono su o giù.
  inputGradient({ layer, index }) {
    const only = new Float64Array(this.layers[layer].nOut);
    only[index] = 1;
    let gradient = this.layers[layer].toInputs(only);
    for (let l = layer - 1; l >= 0; l--) {
      const { z, a, fn } = this.layers[l];
      gradient = this.layers[l].toInputs(gradient.map((g, j) => g * fn.derivative(z[j], a[j])));
    }
    return gradient;
  }

  // --- Aggiornamento ------------------------------------------------------

  zeroGrad() {
    for (const { gradW, gradB } of this.layers) {
      gradW.fill(0);
      gradB.fill(0);
    }
  }

  // Discesa del gradiente: ogni peso si sposta contro il proprio gradiente medio.
  applyGradients(learningRate, batchSize) {
    const rate = learningRate / batchSize;
    for (const { W, b, gradW, gradB } of this.layers) {
      for (let k = 0; k < W.length; k++) W[k] -= rate * gradW[k];
      for (let j = 0; j < b.length; j++) b[j] -= rate * gradB[j];
    }
  }

  trainBatch(samples, learningRate) {
    this.zeroGrad();
    for (const { x, y } of samples) {
      this.forward(x);
      this.backward(y);
    }
    this.applyGradients(learningRate, samples.length);
  }
}
