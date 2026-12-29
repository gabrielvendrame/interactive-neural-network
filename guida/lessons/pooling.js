import { Pool } from '../../core/layers.js';
import { format, prepareCanvas, signedColor, theme } from '../../viz/canvas.js';
import { segmented } from '../../viz/layout.js';
import { drawCells } from '../../viz/pixels.js';
import { $, onChoice, onClick, showChoice } from '../controls.js';

const SIDE = 8;
const SPOTS = [[2, 1, 0.9], [6, 1, 0.5], [4, 4, 0.7], [0, 5, 1], [4, 7, 0.4]]; // x, y, valore

// Feature map con pochi punti accesi, spostati a destra di shift caselle.
export function createMap(shift) {
  const map = new Float64Array(SIDE ** 2);
  for (const [x, y, value] of SPOTS) if (x + shift < SIDE) map[y * SIDE + x + shift] = value;
  return map;
}

const layer = new Pool({ from: { maps: 1, side: SIDE } });

export function pool(kind, map) {
  if (kind === 'average') {
    return Array.from({ length: layer.nOut }, (_, j) => layer.links(j).reduce((sum, { i }) => sum + map[i], 0) / 4);
  }
  layer.combine(map);
  return Array.from(layer.z);
}

const changes = (a, b) => a.filter((v, i) => v !== b[i]).length;

export default {
  id: 'pooling',
  title: 'Pooling',
  stage: `
    ${segmented('kind', 'Tipo di pooling', { max: 'Max pooling', average: 'Average pooling' })}
    <div class="pictures two">
      <figure><figcaption>Feature map, 8 × 8</figcaption><canvas id="before" class="square" role="img" aria-label="Feature map prima del pooling"></canvas></figure>
      <figure><figcaption>Dopo il pooling, 4 × 4</figcaption><canvas id="after" class="square clickable" role="img" aria-label="Feature map dopo il pooling"></canvas></figure>
    </div>
    <p class="formula" id="formula"></p>
    <div class="actions"><button id="shift">Sposta tutto di una casella</button></div>
    <p class="formula" id="changes"></p>`,

  setup() {
    const lab = {
      set(kind, cell = 0) {
        Object.assign(lab, { kind, cell, shift: 0, picked: false });
      },
      draw() {
        const map = createMap(lab.shift);
        const small = pool(lab.kind, map);
        lab.value = small[lab.cell];
        lab.peak = Math.max(...small);
        lab.changed = {
          before: changes(Array.from(map), createMap(0)),
          after: changes(small, pool(lab.kind, createMap(0))),
        };
        showChoice('kind', lab.kind);
        const { x, y } = layer.locate(lab.cell);
        drawGrid($('before'), SIDE, map, { x: x * 2, y: y * 2, size: 2 });
        drawGrid($('after'), layer.side, small, { x, y, size: 1 });
        const values = layer.links(lab.cell).map(({ i }) => format(map[i], 1)).join(' · ');
        $('formula').innerHTML = `${values} → ${lab.kind === 'max' ? 'il più grande' : 'la media'} è <b>${format(lab.value)}</b>`;
        $('changes').innerHTML = lab.shift
          ? `Spostamento di ${lab.shift}: cambiano <b>${lab.changed.before}</b> caselle su 64 prima del pooling, <b>${lab.changed.after}</b> su 16 dopo.` : '';
      },
    };
    onChoice('kind', (kind) => { lab.kind = kind; });
    onClick('shift', () => { lab.shift = (lab.shift + 1) % 3; });
    $('after').addEventListener('click', (e) => {
      const index = (offset) => Math.max(0, Math.min(3, Math.floor((offset / e.target.clientWidth) * 4)));
      lab.cell = index(e.offsetY) * 4 + index(e.offsetX);
      lab.picked = true;
    });
    return lab;
  },

  beats: [
    {
      title: 'Rimpicciolire tenendo l’essenziale',
      text: `<p>Dopo la convolution si usa spesso il <b>pooling</b> (riduzione). Divide la feature map in quadratini 2 × 2 e di ognuno tiene un solo numero.</p>
        <p>Restano un quarto delle caselle, quindi meno calcoli per i layer successivi. E non ha weight: non c’è nulla da imparare.</p>`,
      start: (lab) => lab.set('max'),
      task: 'Clicca la casella più accesa a destra e guarda da dove viene.',
      done: ({ picked, value, peak }) => picked && value === peak,
      after: 'Delle quattro caselle nel riquadro è passata solo la più grande: è il <b>max pooling</b>.',
    },
    {
      title: 'Max o average?',
      text: `<p><b>Max pooling</b> chiede: «quella cosa c’è, da qualche parte nel quadratino?». <b>Average pooling</b> fa la media: quanta ce n’è nel complesso.</p>`,
      start: (lab) => lab.set('max', 8),
      task: 'Passa ad average pooling e confronta la stessa casella.',
      done: ({ kind }) => kind === 'average',
      after: 'Da 1 a 0,25: un segnale forte ma isolato si diluisce. Per riconoscere forme si usa più spesso il max, come nell’esercizio sulle cifre.',
    },
    {
      title: 'La posizione esatta conta meno',
      text: `<p>Due persone non scrivono un 7 nello stesso punto preciso. Il pooling aiuta la rete a non badare agli spostamenti minimi.</p>`,
      start: (lab) => lab.set('max'),
      task: 'Sposta tutto di una casella e conta cosa cambia prima e dopo.',
      done: ({ shift }) => shift === 1,
      after: 'Prima del pooling è cambiato tutto, dopo niente. Vale solo per spostamenti piccoli: con un’altra casella i valori passano nel quadratino accanto.',
    },
    {
      title: 'Una convolutional network intera',
      text: `<p>I pezzi ora ci sono tutti: convolution, ReLU, pooling, di nuovo convolution, ReLU, pooling. Alla fine un layer dense con softmax sceglie la classe.</p>
        <p>È una <b>CNN</b>, la rete dell’esercizio «Cifre con i filter». CNN è il nome della forma della rete: per imparare usa la stessa backpropagation delle altre.</p>
        <p><a href="../exercises/convoluzione/index.html">Apri «Cifre con i filter»</a></p>`,
      start: (lab) => lab.set('max'),
    },
  ],
};

function drawGrid(canvas, side, values, { x, y, size }) {
  const { ctx, width } = prepareCanvas(canvas);
  const cell = width / side;
  drawCells(ctx, side, { x: 0, y: 0, size: width }, (k) => signedColor(values[k]));
  ctx.lineWidth = 1;
  ctx.strokeStyle = theme.axis;
  ctx.font = `${Math.min(14, cell * 0.36)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let k = 0; k < side ** 2; k++) {
    const [cx, cy] = [(k % side) * cell, Math.floor(k / side) * cell];
    ctx.globalAlpha = 0.5;
    ctx.strokeRect(cx + 0.5, cy + 0.5, cell - 1, cell - 1);
    ctx.globalAlpha = 1;
    if (!values[k]) continue;
    ctx.fillStyle = values[k] > 0.55 ? '#ffffff' : theme.ink;
    ctx.fillText(format(values[k], side === SIDE ? 1 : 2), cx + cell / 2, cy + cell / 2);
  }
  ctx.strokeStyle = theme.error;
  ctx.lineWidth = 3;
  ctx.strokeRect(x * cell + 1.5, y * cell + 1.5, size * cell - 3, size * cell - 3);
}
