import {
  activationKind, brightness, format, layerName, prepareCanvas, rgb, signedColor, theme,
} from './canvas.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const LABEL_FONT = `600 12px ${FONT}`;

// Disegna la rete: nodi = attivazioni, linee = pesi.
// Un nodo si indica con { layer, index }; layer -1 sono gli ingressi.
export class NetworkGraph {
  constructor(canvas, { onSelect }) {
    this.canvas = canvas;
    this.columns = [];

    canvas.addEventListener('pointermove', (e) => {
      canvas.style.cursor = this.nodeAt(e) ? 'pointer' : 'default';
    });
    canvas.addEventListener('click', (e) => {
      const node = this.nodeAt(e);
      if (node) onSelect(node);
    });
    canvas.addEventListener('keydown', (e) => {
      const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!move || !this.selected) return;
      e.preventDefault();
      const column = clamp(this.selected.layer + 1 + move[0], 0, this.columns.length - 1);
      const index = clamp(this.selected.index + move[1], 0, this.columns[column].length - 1);
      onSelect({ layer: column - 1, index });
    });
  }

  nodeAt(event) {
    for (const [c, column] of this.columns.entries()) {
      for (const [index, p] of column.entries()) {
        if (Math.hypot(event.offsetX - p.x, event.offsetY - p.y) <= this.radius + 4) {
          return { layer: c - 1, index };
        }
      }
    }
    return null;
  }

  layout(ctx, sizes, names, width, height) {
    const top = 34;
    const usable = height - top - 14;
    const spacing = Math.min(84, usable / Math.max(...sizes));
    this.radius = Math.min(22, spacing * 0.35);
    ctx.font = LABEL_FONT;
    const label = Math.max(...names.inputs.map((n) => ctx.measureText(n).width));
    const margin = Math.max(this.radius + label + 12, Math.min(64, width * 0.09));
    this.columns = sizes.map((count, c) => {
      const x = margin + (c * (width - 2 * margin)) / (sizes.length - 1);
      return Array.from({ length: count }, (_, i) => ({
        x,
        y: top + usable / 2 + (i - (count - 1) / 2) * spacing,
      }));
    });
  }

  // trace: fase del microscopio, oppure null se si mostra un calcolo completo.
  // progress: avanzamento da 0 a 1 dell'animazione della fase.
  draw({ network, names, selected, trace, progress }) {
    const { ctx, width, height } = prepareCanvas(this.canvas);
    if (!width) return;
    this.selected = selected;
    this.layout(ctx, network.sizes, names, width, height);

    this.drawEdges(ctx, network, trace);
    if (trace && progress < 1) this.drawSignals(ctx, network, trace, progress);
    this.drawWeightLabels(ctx, network);
    this.drawNodes(ctx, network, names, trace, progress);

    ctx.fillStyle = theme.muted;
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cramped = this.columns[1][0].x - this.columns[0][0].x < 84;
    this.columns.forEach((column, c) => {
      const name = layerName(network, c - 1);
      ctx.fillText(cramped ? name.replace('Nascosto ', 'N') : name, column[0].x, 12);
    });
  }

  eachEdge(layer, callback) {
    const { nIn, nOut } = layer.data;
    for (let j = 0; j < nOut; j++) {
      for (let i = 0; i < nIn; i++) {
        callback(this.columns[layer.index][i], this.columns[layer.index + 1][j], i, j, j * nIn + i);
      }
    }
  }

  drawEdges(ctx, network, trace) {
    let strongest = 1;
    for (const { W } of network.layers) for (const w of W) strongest = Math.max(strongest, Math.abs(w));

    ctx.lineCap = 'round';
    network.layers.forEach((data, index) => {
      const active = !trace || trace.phase === 'update' || index === activeEdges(trace);
      this.eachEdge({ data, index }, (from, to, i, j, k) => {
        const strength = Math.abs(data.W[k]) / strongest;
        const chosen = this.selected.layer === index && this.selected.index === j;
        ctx.globalAlpha = (active || chosen ? 1 : 0.45) * (chosen ? 0.95 : 0.25 + 0.55 * strength);
        ctx.strokeStyle = data.W[k] >= 0 ? theme.positive : theme.negative;
        ctx.lineWidth = 0.6 + 5 * strength;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
      });
    });
    ctx.globalAlpha = 1;
  }

  // Palline sui collegamenti: avanti peso × ingresso, indietro l'errore.
  drawSignals(ctx, network, trace, progress) {
    const index = activeEdges(trace);
    if (index === null) return;
    const data = network.layers[index];
    const forward = trace.phase === 'forward';
    const input = network.inputOf(index);
    this.eachEdge({ data, index }, (from, to, i, j, k) => {
      const signal = data.W[k] * (forward ? input[i] : data.delta[j]);
      const t = forward ? progress : 1 - progress;
      ctx.fillStyle = forward ? (signal >= 0 ? theme.positive : theme.negative) : theme.error;
      ctx.strokeStyle = theme.surface;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t,
        3.5 + 5 * Math.min(1, Math.abs(signal)), 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
    });
  }

  // Solo i pesi del neurone selezionato: tutti insieme sarebbero illeggibili.
  drawWeightLabels(ctx, network) {
    const { layer, index } = this.selected;
    if (layer < 0) return;
    const { nIn, W } = network.layers[layer];
    ctx.font = `11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const to = this.columns[layer + 1][index];
    const t = nIn > 8 ? 0.2 : 0.36; // vicino alla partenza le linee sono più distanti
    for (let i = 0; i < nIn; i++) {
      const from = this.columns[layer][i];
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      const text = format(W[index * nIn + i]);
      const w = ctx.measureText(text).width + 8;
      ctx.fillStyle = theme.surface;
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - 8, w, 16, 4);
      ctx.fill();
      ctx.fillStyle = theme.ink;
      ctx.fillText(text, x, y);
    }
  }

  drawNodes(ctx, network, names, trace, progress) {
    const r = this.radius;
    const arrived = progress >= 0.85;
    const largestDelta = Math.max(1e-9, ...network.layers.flatMap((l) => Array.from(l.delta, Math.abs)));

    this.columns.forEach((column, c) => {
      const layer = c - 1;
      const computed = !trace || layer < trace.forwardTo ||
        (layer === trace.forwardTo && (trace.phase !== 'forward' || arrived));
      const hasDelta = trace && layer >= 0 &&
        (layer > trace.backTo || (layer === trace.backTo && (trace.phase !== 'backward' || arrived)));
      const values = network.inputOf(c); // attivazioni di questa colonna
      const kind = activationKind(network, layer);

      column.forEach(({ x, y }, i) => {
        const light = computed ? brightness(values[i], kind) : 0;
        const fill = rgb(signedColor(light));

        ctx.save();
        if (computed) {
          ctx.shadowColor = fill;
          ctx.shadowBlur = 26 * Math.abs(light);
        }
        ctx.fillStyle = computed ? fill : theme.surface;
        circle(ctx, x, y, r);
        ctx.fill();
        ctx.restore();

        ctx.strokeStyle = computed ? theme.surface : theme.axis;
        ctx.lineWidth = 1.5;
        circle(ctx, x, y, r);
        ctx.stroke();

        // Un neurone ReLU spento ha delta zero: nessun anello, non impara nulla.
        const blame = hasDelta ? Math.abs(network.layers[layer].delta[i]) : 0;
        if (blame > 0) {
          const width = 1.5 + 4 * (blame / largestDelta);
          ctx.strokeStyle = theme.error;
          ctx.lineWidth = width;
          circle(ctx, x, y, r + 1 + width / 2);
          ctx.stroke();
        }
        if (this.selected.layer === layer && this.selected.index === i) {
          ctx.strokeStyle = theme.ink;
          ctx.lineWidth = 2;
          circle(ctx, x, y, r + (blame > 0 ? 9 : 4));
          ctx.stroke();
        }

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (computed && r >= 12) {
          ctx.fillStyle = Math.abs(light) > 0.55 ? '#ffffff' : theme.ink;
          ctx.font = `600 ${Math.max(9, Math.min(12, r * 0.6))}px ${FONT}`;
          ctx.fillText(format(values[i]), x, y);
        }
        const outside = layer < 0 ? names.inputs[i] : c === network.layers.length && names.outputs[i];
        if (outside) {
          ctx.fillStyle = theme.ink;
          ctx.font = LABEL_FONT;
          ctx.textAlign = layer < 0 ? 'right' : 'left';
          ctx.fillText(outside, layer < 0 ? x - r - 7 : x + r + 12, y);
        }
      });
    });
  }
}

// Strato di collegamenti percorso dai segnali in questa fase.
function activeEdges(trace) {
  if (trace.phase === 'forward') return trace.layer;
  if (trace.phase === 'backward') return trace.layer < trace.forwardTo ? trace.layer + 1 : null;
  return null;
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
}

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
