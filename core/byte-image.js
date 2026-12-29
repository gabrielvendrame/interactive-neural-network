// Immagine in bianco e nero usata come esempio. Tiene i pixel come byte e li
// converte in [0, 1] solo quando servono, per risparmiare memoria.
export class ByteImage {
  constructor(bytes, y) {
    this.bytes = bytes;
    this.y = y;
  }

  get x() {
    const pixels = new Float32Array(this.bytes.length);
    for (let i = 0; i < pixels.length; i++) pixels[i] = this.bytes[i] / 255;
    return pixels;
  }

  get at() {
    return this;
  }
}
