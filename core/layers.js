import { activations, linear } from './activations.js';
import { gaussian } from './random.js';

// combine() calcola z dagli ingressi, toInputs() riporta indietro l'errore,
// addGradients() somma ∂loss/∂peso. links(j) elenca i collegamenti del
// neurone j: ingresso i, peso k.
class Layer {
  constructor(options) {
    Object.assign(this, options);
    this.fn = this.activation === 'linear' ? linear : activations[this.activation];
    this.allocate();
  }

  allocate() {
    this.z = new Float64Array(this.nOut);
    this.a = new Float64Array(this.nOut);
    this.delta = new Float64Array(this.nOut);
    this.gradW = new Float64Array(this.W.length);
    this.gradB = new Float64Array(this.b.length);
  }

  // Stessi pesi, ma attivazioni proprie.
  twin() {
    const twin = Object.assign(Object.create(Object.getPrototypeOf(this)), this);
    twin.allocate();
    return twin;
  }

  // Pesi iniziali casuali: He per ReLU, Xavier per le altre.
  randomize(random, fanIn, fanOut) {
    const std = Math.sqrt(2 / (this.activation === 'relu' ? fanIn : fanIn + fanOut));
    for (let k = 0; k < this.W.length; k++) this.W[k] = gaussian(random) * std;
    return this;
  }
}

// Ogni neurone è collegato a tutti gli ingressi: W[j * nIn + i].
export class Dense extends Layer {
  constructor({ nIn, nOut, activation, random }) {
    super({ kind: 'dense', nIn, nOut, activation, W: new Float64Array(nIn * nOut), b: new Float64Array(nOut) });
    this.randomize(random, nIn, nOut);
  }

  // z = Σ peso × ingresso + bias
  combine(input) {
    const { nIn, nOut, W, b, z } = this;
    for (let j = 0; j < nOut; j++) {
      let sum = b[j];
      for (let i = 0; i < nIn; i++) sum += W[j * nIn + i] * input[i];
      z[j] = sum;
    }
  }

  // Colpa di i = colpe dei neuroni che alimenta, pesate con i collegamenti.
  toInputs(delta) {
    const { nIn, nOut, W } = this;
    const blame = new Float64Array(nIn);
    for (let j = 0; j < nOut; j++) {
      if (!delta[j]) continue;
      for (let i = 0; i < nIn; i++) blame[i] += W[j * nIn + i] * delta[j];
    }
    return blame;
  }

  addGradients(input) {
    const { nIn, nOut, delta, gradW, gradB } = this;
    for (let j = 0; j < nOut; j++) {
      if (!delta[j]) continue;
      for (let i = 0; i < nIn; i++) gradW[j * nIn + i] += delta[j] * input[i];
      gradB[j] += delta[j];
    }
  }

  links(j) {
    return Array.from({ length: this.nIn }, (_, i) => ({ i, k: j * this.nIn + i }));
  }

  biasOf(j) {
    return j;
  }
}

// Mappe quadrate una dopo l'altra: il punto (x, y) della mappa m è
// all'indice (m * side + y) * side + x.
class MapLayer extends Layer {
  constructor(options) {
    const { from, maps, side } = options;
    super({ ...options, nIn: from.maps * from.side ** 2, nOut: maps * side ** 2 });
  }

  locate(index) {
    const { side } = this;
    return { map: Math.floor(index / side ** 2), x: index % side, y: Math.floor(index / side) % side };
  }
}

// Un filtro piccolo scorre su tutta l'immagine riusando sempre gli stessi pesi.
// W[((f * from.maps + c) * size + ky) * size + kx]
export class Conv extends MapLayer {
  constructor({ from, filters, size, activation, random }) {
    super({
      kind: 'conv', from, maps: filters, side: from.side - size + 1, size, stride: 1, activation,
      W: new Float64Array(filters * from.maps * size ** 2),
      b: new Float64Array(filters),
    });
    this.randomize(random, from.maps * size ** 2, filters * size ** 2);
  }

  // Parte dagli ingressi accesi: quelli a zero non contribuiscono a nulla.
  combine(input) {
    const { from, maps, side, size, W, b, z } = this;
    for (let f = 0; f < maps; f++) z.fill(b[f], f * side ** 2, (f + 1) * side ** 2);
    for (let i = 0; i < input.length; i++) {
      const value = input[i];
      if (!value) continue;
      const x = i % from.side;
      const row = Math.floor(i / from.side);
      const y = row % from.side;
      const c = (row - y) / from.side;
      const [top, bottom] = [Math.max(0, y - size + 1), Math.min(side - 1, y)];
      const [left, right] = [Math.max(0, x - size + 1), Math.min(side - 1, x)];
      for (let f = 0; f < maps; f++) {
        for (let oy = top; oy <= bottom; oy++) {
          const k = ((f * from.maps + c) * size + y - oy) * size + x;
          const out = (f * side + oy) * side;
          for (let ox = left; ox <= right; ox++) z[out + ox] += W[k - ox] * value;
        }
      }
    }
  }

  // Chiama visit(j, k, i) per ogni riga del filtro sui neuroni con delta non zero.
  eachRow(delta, visit) {
    const { from, size } = this;
    for (let j = 0; j < delta.length; j++) {
      if (!delta[j]) continue;
      const { map, x, y } = this.locate(j);
      for (let c = 0; c < from.maps; c++) {
        for (let ky = 0; ky < size; ky++) {
          visit(j, ((map * from.maps + c) * size + ky) * size, (c * from.side + y + ky) * from.side + x);
        }
      }
    }
  }

  toInputs(delta) {
    const { nIn, size, W } = this;
    const blame = new Float64Array(nIn);
    this.eachRow(delta, (j, k, i) => {
      for (let kx = 0; kx < size; kx++) blame[i + kx] += W[k + kx] * delta[j];
    });
    return blame;
  }

  // Lo stesso peso lavora in molti punti: i suoi gradienti si sommano.
  addGradients(input) {
    const { side, size, delta, gradW, gradB } = this;
    this.eachRow(delta, (j, k, i) => {
      for (let kx = 0; kx < size; kx++) gradW[k + kx] += delta[j] * input[i + kx];
    });
    for (let j = 0; j < delta.length; j++) gradB[Math.floor(j / side ** 2)] += delta[j];
  }

  links(j) {
    const links = [];
    const only = new Float64Array(this.nOut);
    only[j] = 1;
    this.eachRow(only, (_, k, i) => {
      for (let kx = 0; kx < this.size; kx++) links.push({ i: i + kx, k: k + kx });
    });
    return links;
  }

  biasOf(j) {
    return this.locate(j).map;
  }
}

// Riduce ogni mappa tenendo il valore più grande di ogni quadratino. Non ha pesi.
export class Pool extends MapLayer {
  constructor({ from, size = 2 }) {
    super({
      kind: 'pool', from, maps: from.maps, side: Math.floor(from.side / size), size, stride: size,
      activation: 'max', W: new Float64Array(0), b: new Float64Array(0),
    });
    this.fn = { f: (z) => z, derivative: () => 1 };
  }

  allocate() {
    super.allocate();
    this.winners = new Int32Array(this.nOut);
  }

  combine(input) {
    const { from, size, z, winners } = this;
    for (let j = 0; j < z.length; j++) {
      const { map, x, y } = this.locate(j);
      const first = (map * from.side + y * size) * from.side + x * size;
      let best = first;
      for (let ky = 0; ky < size; ky++) {
        for (let kx = 0; kx < size; kx++) {
          const i = first + ky * from.side + kx;
          if (input[i] > input[best]) best = i;
        }
      }
      winners[j] = best;
      z[j] = input[best];
    }
  }

  // L'errore torna solo al valore che ha vinto.
  toInputs(delta) {
    const blame = new Float64Array(this.nIn);
    for (let j = 0; j < delta.length; j++) blame[this.winners[j]] += delta[j];
    return blame;
  }

  addGradients() {}

  links(j) {
    const { from, size } = this;
    const { map, x, y } = this.locate(j);
    return Array.from({ length: size ** 2 }, (_, n) => ({
      i: (map * from.side + y * size + Math.floor(n / size)) * from.side + x * size + (n % size),
    }));
  }
}
