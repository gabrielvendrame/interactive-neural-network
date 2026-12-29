export const SIDE = 28;
export const PIXELS = SIDE * SIDE;

const one = (label) => Array.from({ length: 10 }, (_, digit) => (digit === label ? 1 : 0));
const TARGETS = Array.from({ length: 10 }, (_, label) => one(label));

// Tiene i pixel come byte e li converte in [0, 1] solo quando servono.
class Digit {
  constructor(bytes, label) {
    this.bytes = bytes;
    this.label = label;
    this.y = TARGETS[label];
  }

  get x() {
    const pixels = new Float32Array(PIXELS);
    for (let i = 0; i < PIXELS; i++) pixels[i] = this.bytes[i] / 255;
    return pixels;
  }

  get at() {
    return this;
  }
}

// Formato IDX: intestazione di 16 byte per le immagini, 8 per le etichette.
export function parseMnist(images, labels) {
  const count = new DataView(images.buffer, images.byteOffset).getUint32(4);
  if (images.length !== 16 + count * PIXELS || labels.length !== 8 + count) {
    throw new Error('File MNIST non valido');
  }
  return Array.from({ length: count }, (_, i) =>
    new Digit(images.subarray(16 + i * PIXELS, 16 + (i + 1) * PIXELS), labels[8 + i]));
}

// fetchBytes(nome) → Uint8Array decompresso.
export async function loadMnist(fetchBytes) {
  const names = ['train-images-idx3', 'train-labels-idx1', 't10k-images-idx3', 't10k-labels-idx1'];
  const [a, b, c, d] = await Promise.all(names.map((name) => fetchBytes(`${name}-ubyte.gz`)));
  return { train: parseMnist(a, b), test: parseMnist(c, d) };
}
