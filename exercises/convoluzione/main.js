import { format, prepareCanvas, signedColor, theme } from '../../viz/canvas.js';
import { drawCells } from '../../viz/pixels.js';
import { learn } from '../../viz/layout.js';
import { runDigits } from '../cifre/digits.js';

const PER_ROW = 4;

runDigits({
  path: 'convoluzione',
  convolutional: true,
  defaults: { hidden: [8, 8], activation: 'relu', learningRate: 0.1, batchSize: 16 },
  limits: { neurons: 8, layers: 2, batch: 64 },
  checks: { train: 100, test: 300 },
  measureEvery: 1500,

  view: `
    <h2>I filter del primo layer ${learn('convolution/3', 'filter')}</h2>
    <canvas id="filters" role="img" aria-label="Weight dei filter del primo layer"></canvas>
    <p class="hint muted" id="filters-hint"></p>`,

  draw({ viewer, selected }) {
    drawFilters(viewer.layers[0], selected);
    document.getElementById('filters-hint').textContent = viewer.layers[0].kind === 'conv'
      ? `Ogni filter è una griglia 5 × 5 di weight. Si accende dove c’è inchiostro sul blu e vuoto sul rosso. In tutto la rete ha ${format(viewer.weightCount, 0)} parameters.`
      : `Senza filter ogni cifra legge direttamente i pixel, con ${format(viewer.weightCount, 0)} parameters.`;
  },

  texts: {
    probe: 'Ogni quadratino è una feature map: mostra dove il suo filter ha trovato qualcosa. Clicca un punto di una feature map per vedere quale finestra sta guardando.',
    noHidden: 'Nessun filter: ogni cifra ha un solo stampo di pixel.',
    forward: ({ kind }) => ({
      conv: 'Ogni filter scorre su ciò che riceve: in ogni punto somma i valori della finestra × i suoi weight, sempre gli stessi, e accende la feature map dove trova ciò che cerca.',
      pool: 'Di ogni quadratino 2 × 2 resta solo il valore più grande: la feature map si rimpicciolisce e conta meno la posizione esatta.',
    })[kind],
    backward: ({ kind }) => ({
      conv: 'In giallo, i punti della feature map responsabili dell’errore. Ogni filter somma le correzioni di tutti i suoi punti.',
      pool: 'In giallo, quanto ogni punto ha contribuito all’errore. Tornando indietro, l’errore passa solo dal valore che aveva vinto.',
    })[kind],
  },
});

function drawFilters(layer, selected) {
  const canvas = document.getElementById('filters');
  const count = layer.kind === 'conv' ? layer.maps : 0;
  canvas.hidden = !count;
  if (!count) return;
  canvas.style.aspectRatio = `${PER_ROW} / ${Math.ceil(count / PER_ROW)}`;
  const { ctx, width } = prepareCanvas(canvas);
  const cell = width / PER_ROW;
  const weights = layer.size ** 2;
  const largest = layer.W.reduce((max, w) => Math.max(max, Math.abs(w)), 1e-9);
  const current = selected.layer === 0 ? layer.locate(selected.index).map : -1;
  for (let f = 0; f < count; f++) {
    const place = { x: (f % PER_ROW) * cell + 4, y: Math.floor(f / PER_ROW) * cell + 4, size: cell - 8 };
    drawCells(ctx, layer.size, place, (k) => signedColor(layer.W[f * weights + k] / largest));
    ctx.strokeStyle = f === current ? theme.ink : theme.axis;
    ctx.lineWidth = f === current ? 2 : 1;
    ctx.strokeRect(place.x, place.y, place.size, place.size);
  }
}
