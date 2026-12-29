import { format } from '../../viz/canvas.js';
import { FieldView, neuronColor } from '../../viz/field-view.js';
import { runLab } from '../../viz/lab.js';
import { segmented } from '../../viz/layout.js';
import { encode, images, inputNames, pixelAt } from './images.js';

const SIZE = 48; // lato dell'immagine in pixel
const $ = (id) => document.getElementById(id);

const config = { image: 'cuore', waves: 0 };
let uploaded = null; // colori dell'immagine caricata, un pixel dopo l'altro
let pixels; // esempi in ordine di riga
let painted; // colori prodotti dalla rete, da 0 a 255
let views;

const to255 = (color) => Array.from(color, (v) => v * 255);
const rgbText = (color) => Array.from(color, (v) => format(v)).join(' · ');

runLab({
  title: 'Ridisegna un’immagine',
  subtitle: 'Dalle coordinate di un pixel al suo colore.',
  loss: 'mse',
  defaults: { hidden: [16, 16], activation: 'tanh', learningRate: 1, batchSize: 32 },
  limits: { neurons: 16, batch: 64 },
  series: { train: 'Loss' },

  dataControls: `
    ${segmented('images', 'Immagine', Object.fromEntries(Object.entries(images).map(([k, v]) => [k, v.label])), config.image)}
    <label class="upload">Usa una tua immagine<input id="upload" type="file" accept="image/*"></label>
    <label class="field"><span>Onde negli ingressi <output id="waves-value">0</output></span>
      <input id="waves" type="range" min="0" max="3" step="1" value="0">
    </label>
    <p class="hint muted">Seni e coseni di x e y: aiutano a vedere i dettagli fini.</p>`,

  view: `
    <h2>Disegnata dalla rete</h2>
    <canvas id="painted" tabindex="0" role="img" aria-label="Immagine prodotta dalla rete. Frecce per spostare il punto di prova."></canvas>
    <p class="readout" id="readout"></p>
    <div class="thumbs">
      <div><h2>Originale</h2><canvas id="original" role="img" aria-label="Immagine originale"></canvas></div>
      <div><h2 id="neuron-title"></h2><canvas id="neuron" role="img" aria-label="Risposta del neurone selezionato"></canvas></div>
    </div>`,

  setup({ reload, pick }) {
    views = Object.fromEntries(['painted', 'original', 'neuron'].map((id) =>
      [id, new FieldView($(id), { cells: SIZE, onPick: pick })]));

    $('images').addEventListener('change', (e) => {
      config.image = e.target.value;
      uploaded = null;
      reload();
    });
    $('waves').addEventListener('input', (e) => {
      config.waves = Number(e.target.value);
      $('waves-value').textContent = config.waves;
      reload();
    });
    $('upload').addEventListener('change', async (e) => {
      const [file] = e.target.files;
      e.target.value = '';
      if (!file) return;
      try {
        uploaded = await readImage(file);
      } catch {
        $('readout').textContent = 'Non riesco a leggere questo file: prova con un PNG o un JPEG.';
        return;
      }
      document.querySelectorAll('[name="images"]').forEach((input) => { input.checked = false; });
      reload();
    });
  },

  load() {
    pixels = Array.from({ length: SIZE * SIZE }, (_, i) => {
      const at = pixelAt(i % SIZE, Math.floor(i / SIZE), SIZE);
      return { at, x: encode(at, config.waves), y: uploaded?.[i] ?? images[config.image].color(...at) };
    });
    return {
      samples: pixels,
      names: { inputs: inputNames(config.waves), outputs: ['R', 'G', 'B'] },
      probe: [0.5, 0.5],
    };
  },

  encode: (at) => encode(at, config.waves),

  measure(viewer) {
    let loss = 0;
    let error = 0;
    painted = pixels.map(({ x, y }) => {
      const output = viewer.forward(x);
      loss += viewer.loss(y);
      for (let c = 0; c < 3; c++) error += Math.abs(output[c] - y[c]) / 3;
      return to255(output);
    });
    return {
      point: { train: loss / pixels.length },
      stats: {
        Loss: format(loss / pixels.length, 4),
        'Errore medio sui colori': `${format((error / pixels.length) * 100, 1)}%`,
      },
    };
  },

  draw({ viewer, selected, marker, name }) {
    const response = neuronColor(viewer, selected);
    $('neuron-title').textContent = name;
    views.painted.draw({ colorAt: (at, i) => painted[i], marker });
    views.original.draw({ colorAt: (at, i) => to255(pixels[i].y), marker });
    views.neuron.draw({ colorAt: (at, i) => response(pixels[i].x), marker });
  },

  texts: {
    probe: 'I nodi mostrano come la rete colora il pixel cerchiato. Clicca sull’immagine per spostarlo, clicca un neurone per vedere cosa disegna.',
    noHidden: 'Nessuno strato nascosto: può disegnare solo sfumature.',
    input: ({ at, y }) => `Il pixel in (${format(at[0])}; ${format(at[1])}) ha colore ${rgbText(y)}. La rete deve indovinarlo dalla sola posizione.`,
    loss: (output, { y }) => `La rete dice ${rgbText(output)}, il colore giusto è ${rgbText(y)} (rosso, verde, blu).`,
    outputError: () => 'Per ogni colore: δ = (previsione − colore giusto) × pendenza della sigmoide.',
    readout: ({ sample, at, output }) => {
      const [x, y] = sample ? sample.at : at;
      return `Pixel (${format(x)}; ${format(y)}): ${rgbText(sample ? sample.y : output)}`;
    },
  },
});

// Ritaglia al centro e riduce a SIZE × SIZE. Il file resta nel browser.
async function readImage(file) {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = new OffscreenCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  const { data } = ctx.getImageData(0, 0, SIZE, SIZE);
  return Array.from({ length: SIZE * SIZE }, (_, i) => Array.from(data.slice(i * 4, i * 4 + 3), (v) => v / 255));
}
