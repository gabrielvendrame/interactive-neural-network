import { activations, softmax } from './activations.js';
import { gaussian } from './random.js';

// Le loss disponibili, con l'attivazione d'uscita e ∂loss/∂z.
const losses = {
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
  // Una classe fra tante: le uscite sono probabilità che sommano a 1.
  ce: {
    output: 'softmax',
    value: (z, a, y) => (y > 0 ? -y * Math.log(Math.max(a, 1e-300)) : 0),
    delta: (a, y) => a - y,
  },
};

// Rete completamente connessa.
// W[j * nIn + i] è il peso dal neurone i dello strato prima al neurone j.
export class Network {
  constructor({ sizes, activation = 'tanh', loss = 'bce', random = Math.random }) {
    this.sizes = sizes;
    this.lossName = loss;
    this.activation = activation;
    this.input = new Float64Array(sizes[0]);
    this.layers = [];

    for (let l = 1; l < sizes.length; l++) {
      const nIn = sizes[l - 1];
      const nOut = sizes[l];
      const isOutput = l === sizes.length - 1;
      const name = isOutput ? losses[loss].output : activation;
      const layer = createLayer(nIn, nOut, name, {
        W: new Float64Array(nIn * nOut),
        b: new Float64Array(nOut),
      });

      // Pesi iniziali casuali: He per ReLU, Xavier per le altre.
      const std = Math.sqrt(2 / (name === 'relu' ? nIn : nIn + nOut));
      for (let k = 0; k < layer.W.length; k++) layer.W[k] = gaussian(random) * std;

      this.layers.push(layer);
    }
  }

  // Rete con gli stessi pesi ma attivazioni proprie, per valutare altri punti.
  createViewer() {
    const viewer = Object.create(Network.prototype);
    viewer.sizes = this.sizes;
    viewer.activation = this.activation;
    viewer.lossName = this.lossName;
    viewer.input = new Float64Array(this.sizes[0]);
    viewer.layers = this.layers.map((l) => createLayer(l.nIn, l.nOut, l.activation, l));
    return viewer;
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

  // z = Σ peso × ingresso + bias,   a = f(z)
  forwardLayer(l) {
    const { nIn, nOut, W, b, z, a, fn } = this.layers[l];
    const input = this.inputOf(l);
    for (let j = 0; j < nOut; j++) {
      let sum = b[j];
      for (let i = 0; i < nIn; i++) sum += W[j * nIn + i] * input[i];
      z[j] = sum;
      if (fn) a[j] = fn.f(sum);
    }
    if (!fn) softmax(z, a); // unica attivazione che guarda tutto lo strato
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
    const { nIn, nOut, z, a, delta, gradW, gradB, fn } = layer;

    if (l === this.layers.length - 1) {
      const error = losses[this.lossName].delta;
      for (let j = 0; j < nOut; j++) delta[j] = error(a[j], target[j]);
    } else {
      // Colpa di j = colpe dei neuroni che alimenta, pesate con i collegamenti.
      const next = this.layers[l + 1];
      for (let j = 0; j < nOut; j++) {
        let blame = 0;
        for (let k = 0; k < next.nOut; k++) blame += next.W[k * next.nIn + j] * next.delta[k];
        delta[j] = blame * fn.derivative(z[j], a[j]);
      }
    }

    // ∂loss/∂peso = delta di arrivo × attivazione di partenza, sommato sul batch.
    const input = this.inputOf(l);
    for (let j = 0; j < nOut; j++) {
      for (let i = 0; i < nIn; i++) gradW[j * nIn + i] += delta[j] * input[i];
      gradB[j] += delta[j];
    }
  }

  backward(target) {
    for (let l = this.layers.length - 1; l >= 0; l--) this.backwardLayer(l, target);
  }

  // ∂z/∂ingressi di un neurone: quali ingressi lo spingono su o giù.
  inputGradient({ layer, index }) {
    const { nIn, W } = this.layers[layer];
    let gradient = W.slice(index * nIn, (index + 1) * nIn);
    for (let l = layer - 1; l >= 0; l--) {
      const below = this.layers[l];
      const next = new Float64Array(below.nIn);
      for (let j = 0; j < below.nOut; j++) {
        const slope = gradient[j] * below.fn.derivative(below.z[j], below.a[j]);
        for (let i = 0; i < below.nIn; i++) next[i] += slope * below.W[j * below.nIn + i];
      }
      gradient = next;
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

function createLayer(nIn, nOut, activation, { W, b }) {
  return {
    nIn,
    nOut,
    activation,
    fn: activations[activation],
    W,
    b,
    z: new Float64Array(nOut),
    a: new Float64Array(nOut),
    delta: new Float64Array(nOut),
    gradW: new Float64Array(nIn * nOut),
    gradB: new Float64Array(nOut),
  };
}
