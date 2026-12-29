import { Conv } from '../../core/layers.js';
import { format, prepareCanvas, signedColor, theme } from '../../viz/canvas.js';
import { drawCells, drawInk } from '../../viz/pixels.js';
import { $, onClick } from '../controls.js';

const SIDE = 12; // lato dell'immagine
const SIZE = 3; // lato del filtro
const PACE = 45; // ms per posizione della finestra
export const VERTICAL = [-1, 1, -1, -1, 1, -1, -1, 1, -1];

// Contorno di un quadrato 8 × 8, spostato in orizzontale.
export const square = (shift = 0) => Float64Array.from({ length: SIDE ** 2 }, (_, i) => {
  const [x, y] = [(i % SIDE) - 2 - shift, Math.floor(i / SIDE) - 2];
  const inside = (v) => v >= 0 && v <= 7;
  return Number(inside(x) && inside(y) && (x === 0 || x === 7 || y === 0 || y === 7));
});

export function createFilter(weights) {
  const layer = new Conv({ from: { maps: 1, side: SIDE }, filters: 1, size: SIZE, activation: 'relu', random: Math.random });
  layer.W.set(weights);
  return layer;
}

// Applica il filtro e restituisce la feature map.
export function convolve(layer, image) {
  layer.combine(image);
  layer.a.forEach((_, j) => { layer.a[j] = layer.fn.f(layer.z[j]); });
  return layer.a;
}

// Risposta minima sui lati orizzontali e massima su quelli verticali, lontano dagli angoli.
export function sides(map, side) {
  const middle = [3, 4, 5, 6];
  const at = (x, y) => map[y * side + x];
  return {
    horizontal: Math.min(...middle.flatMap((x) => [at(x, 1), at(x, 8)])),
    vertical: Math.max(...middle.flatMap((y) => [0, 1, 2, 7, 8, 9].map((x) => at(x, y)))),
  };
}

export default {
  id: 'convolution',
  title: 'Filter e convolution',
  stage: `
    <div class="pictures">
      <figure><figcaption>Immagine</figcaption><canvas id="image" class="square" role="img" aria-label="Immagine con la finestra del filter"></canvas></figure>
      <figure class="small"><figcaption>Filter</figcaption><canvas id="filter" class="square clickable" role="img" aria-label="I nove weight del filter"></canvas></figure>
      <figure><figcaption>Feature map</figcaption><canvas id="map" class="square clickable" role="img" aria-label="Risposta del filter in ogni posizione"></canvas></figure>
    </div>
    <p class="formula" id="formula"></p>
    <div class="actions">
      <button id="scan" class="primary">Fai scorrere il filter</button>
      <button id="shift">Sposta il quadrato</button>
    </div>
    <p class="hint-line muted">Clicca un weight del filter per cambiarlo (0, 1, −1). Clicca la feature map per spostare la finestra.</p>`,

  setup() {
    const layer = createFilter(VERTICAL);
    let image;
    let wait = 0;
    const lab = {
      set(weights, { cell = 0, hidden = false } = {}) {
        layer.W.set(weights);
        lab.shift = 0;
        lab.cell = cell;
        lab.ready = hidden ? 0 : layer.nOut; // caselle della feature map già calcolate
        lab.scanning = false;
        lab.scanned = false;
        lab.picked = false;
        update();
      },
      get peak() { return Math.max(...layer.a); },
      get value() { return layer.a[lab.cell]; },
      get sides() { return sides(layer.a, layer.side); },
      tick(elapsed) {
        if (!lab.scanning) return false;
        wait -= elapsed;
        while (wait <= 0 && lab.scanning) {
          wait += PACE;
          lab.ready++;
          lab.cell = lab.ready - 1;
          if (lab.ready === layer.nOut) {
            lab.scanning = false;
            lab.scanned = true;
          }
        }
        return true;
      },
      draw() {
        const { side } = layer;
        const [x, y] = [lab.cell % side, Math.floor(lab.cell / side)];

        const picture = prepareCanvas($('image'));
        drawInk(picture.ctx, image, { size: picture.width });
        drawLines(picture, SIDE);
        outline(picture, SIDE, x, y, SIZE);

        const filter = prepareCanvas($('filter'));
        drawCells(filter.ctx, SIZE, { x: 0, y: 0, size: filter.width }, (k) => signedColor(layer.W[k]));
        drawLines(filter, SIZE);
        drawNumbers(filter, SIZE, layer.W);

        const map = prepareCanvas($('map'));
        const peak = Math.max(1, lab.peak);
        drawCells(map.ctx, side, { x: 0, y: 0, size: map.width }, (k) => (k < lab.ready ? signedColor(layer.a[k] / peak) : null));
        drawLines(map, side);
        outline(map, side, x, y, 1);

        const products = Array.from(layer.W, (w, k) => {
          const pixel = image[(y + Math.floor(k / SIZE)) * SIDE + x + (k % SIZE)];
          return { w, pixel };
        }).filter(({ pixel }) => pixel);
        const sum = products.map(({ w, pixel }) => `${pixel} × ${format(w, 0)}`).join(' + ') || 'finestra vuota';
        $('formula').innerHTML = `Riga ${y + 1}, colonna ${x + 1}: ${sum} = ${format(layer.z[lab.cell], 0)}, poi ReLU = <b>${format(lab.value, 0)}</b>`;
        $('scan').disabled = lab.scanning;
      },
    };
    function update() {
      image = square(lab.shift);
      convolve(layer, image);
    }
    const cellAt = (e, side) => {
      const index = (offset) => Math.max(0, Math.min(side - 1, Math.floor((offset / e.target.clientWidth) * side)));
      return index(e.offsetY) * side + index(e.offsetX);
    };
    $('filter').addEventListener('click', (e) => {
      const k = cellAt(e, SIZE);
      layer.W[k] = { 0: 1, 1: -1, '-1': 0 }[layer.W[k]];
      lab.ready = layer.nOut;
      lab.scanning = false;
      update();
    });
    $('map').addEventListener('click', (e) => {
      lab.cell = cellAt(e, layer.side);
      lab.ready = layer.nOut;
      lab.scanning = false;
      lab.picked = true;
    });
    onClick('scan', () => {
      lab.ready = 0;
      lab.scanning = true;
      wait = 0;
    });
    onClick('shift', () => {
      lab.shift = lab.shift === 2 ? -2 : lab.shift + 1;
      update();
    });
    return lab;
  },

  beats: [
    {
      title: 'Una finestra che scorre',
      text: `<p>Un <b>filter</b> (o <b>kernel</b>) è una piccola griglia di weight. Scorre sull’immagine e in ogni posizione fa la somma di un neurone: pixel × weight.</p>
        <p>I risultati formano un’altra immagine, la <b>feature map</b>. L’operazione è la <b>convolution</b>.</p>`,
      start: (lab) => lab.set(VERTICAL, { hidden: true }),
      task: 'Fai scorrere il filter fino in fondo.',
      done: ({ scanned }) => scanned,
      after: 'Si sono accesi soltanto i lati verticali: questo filter cerca una colonna di inchiostro con il vuoto ai fianchi.',
    },
    {
      title: 'Dove si accende',
      text: `<p>Ogni casella della feature map risponde a una domanda: «qui c’è quello che cerco?». Più è accesa, più la finestra assomiglia al filter.</p>`,
      start: (lab) => lab.set(VERTICAL),
      task: 'Clicca una delle caselle più accese e leggi il calcolo.',
      done: ({ picked, value, peak }) => picked && value === peak,
      after: 'Tre pixel di inchiostro sui tre weight positivi, niente su quelli negativi: 1 + 1 + 1 = 3, il massimo possibile.',
    },
    {
      title: 'Costruisci un filter',
      text: `<p>Il filter di prima trovava i lati verticali. Ora ne serve uno per quelli orizzontali.</p>
        <p>Pensa a cosa vuoi vedere nella finestra: 1 dove deve esserci inchiostro, −1 dove non deve essercene.</p>`,
      start: (lab) => lab.set(Array(9).fill(0)),
      task: 'Cambia i weight finché si accendono i lati orizzontali e quelli verticali restano spenti.',
      done: ({ sides: { horizontal, vertical } }) => horizontal > 0 && vertical === 0,
      after: 'Una rete fa la stessa cosa, ma i weight dei filter li trova da sola con la backpropagation: nessuno le dice di cercare i bordi.',
    },
    {
      title: 'Lo stesso filter dappertutto',
      text: `<p>Il filter usa gli stessi weight in ogni posizione: si chiama <b>weight sharing</b>. Quello che impara in un angolo vale per tutta l’immagine.</p>`,
      start: (lab) => lab.set(VERTICAL),
      task: 'Sposta il quadrato e guarda la feature map.',
      done: ({ shift }) => shift !== 0,
      after: 'La risposta si sposta insieme alla forma. E costa poco: 9 weight e 1 bias. Un layer dense con gli stessi 144 input e 100 output avrebbe 14.500 parameters.',
    },
    {
      title: 'Tanti filter, tante feature map',
      text: `<p>Un <b>convolutional layer</b> ha molti filter, e ognuno produce la sua feature map. Il layer dopo le combina: dai bordi agli angoli, dagli angoli alle forme.</p>
        <p>Due parole che incontrerai: lo <b>stride</b> è di quanto si sposta la finestra (qui 1). Il <b>padding</b> è un bordo aggiunto per non rimpicciolire il risultato: qui manca, e infatti da 12 × 12 si passa a 10 × 10.</p>
        <p><a href="../exercises/convoluzione/index.html">Guarda i filter imparati in «Cifre con i filter»</a></p>`,
      start: (lab) => lab.set(VERTICAL),
    },
  ],
};

function drawLines({ ctx, width }, side) {
  ctx.strokeStyle = theme.axis;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= side; i++) {
    const at = Math.max(0.5, Math.min(width - 0.5, (i * width) / side));
    ctx.moveTo(at, 0);
    ctx.lineTo(at, width);
    ctx.moveTo(0, at);
    ctx.lineTo(width, at);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function outline({ ctx, width }, side, x, y, size) {
  const cell = width / side;
  ctx.strokeStyle = theme.error;
  ctx.lineWidth = 3;
  ctx.strokeRect(x * cell + 1.5, y * cell + 1.5, size * cell - 3, size * cell - 3);
}

function drawNumbers({ ctx, width }, side, values) {
  const cell = width / side;
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  values.forEach((v, k) => {
    ctx.fillStyle = v ? '#ffffff' : theme.ink;
    ctx.fillText(format(v, 0), ((k % side) + 0.5) * cell, (Math.floor(k / side) + 0.5) * cell);
  });
}
