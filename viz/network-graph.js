import {
  activationKind, brightness, format, layerName, mix, prepareCanvas, rgb, signedColor, theme,
} from './canvas.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const LABEL_FONT = `600 12px ${FONT}`;

// Disegna la rete: nodi = attivazioni, linee = pesi.
// Un nodo si indica con { layer, index }; layer -1 sono gli ingressi.
// Con names.grid gli ingressi sono un'immagine di quel lato, non una colonna.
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
      onSelect(this.move(this.selected, ...move));
    });
  }

  move({ layer, index }, dx, dy) {
    const column = clamp(layer + 1 + dx, 0, this.columns.length - 1);
    return { layer: column - 1, index: clamp(index + dy, 0, this.columns[column].length - 1) };
  }

  // La colonna è disegnata come immagine invece che come fila di nodi?
  isPicture(column) {
    return Boolean(this.grid) && column === 0;
  }

  pointOf(column, index) {
    return this.columns[column][index];
  }

  nodeAt(event) {
    for (const [c, column] of this.columns.entries()) {
      const reach = c === 0 && this.grid ? this.radii[0] : this.radii[c] + 4;
      for (const [index, p] of column.entries()) {
        if (Math.max(Math.abs(event.offsetX - p.x), Math.abs(event.offsetY - p.y)) <= reach) {
          return { layer: c - 1, index };
        }
      }
    }
    return null;
  }

  layout(ctx, sizes, names, width, height) {
    const top = 34;
    const usable = height - top - 14;
    const middle = top + usable / 2;
    const spacing = sizes.map((count) => Math.min(84, usable / count));
    this.radii = spacing.map((s) => Math.min(22, s * 0.35));
    this.grid = names.grid;

    ctx.font = LABEL_FONT;
    const side = Math.min(usable * 0.6, width * 0.26);
    const label = this.grid ? 0 : Math.max(...names.inputs.map((n) => ctx.measureText(n).width));
    const margin = Math.max(this.radii.at(-1) + 24, this.radii[0] + label + 12, Math.min(64, width * 0.09));
    const start = this.grid ? side + Math.max(56, width * 0.12) : margin;
    const gaps = sizes.length - (this.grid ? 2 : 1);

    this.centers = sizes.map((_, c) => {
      if (this.grid && c === 0) return 4 + side / 2;
      const position = this.grid ? c - 1 : c;
      return gaps ? start + (position * (width - margin - start)) / gaps : width - margin;
    });
    this.columns = sizes.map((count, c) => Array.from({ length: count }, (_, i) => ({
      x: this.centers[c],
      y: middle + (i - (count - 1) / 2) * spacing[c],
    })));

    if (this.grid) {
      const cell = side / this.grid;
      this.radii[0] = cell / 2;
      this.columns[0].forEach((p, i) => {
        p.x = 4 + ((i % this.grid) + 0.5) * cell;
        p.y = middle - side / 2 + (Math.floor(i / this.grid) + 0.5) * cell;
      });
    }
  }

  // trace: fase del microscopio, oppure null se si mostra un calcolo completo.
  // progress: avanzamento da 0 a 1 dell'animazione della fase.
  draw({ network, names, selected, trace, progress }) {
    const { ctx, width, height } = prepareCanvas(this.canvas);
    if (!width) return;
    this.selected = selected;
    this.layout(ctx, network.sizes, names, width, height);
    this.edges = network.layers.map((data, index) => this.listEdges(network, data, index));

    this.drawEdges(ctx, network, trace);
    if (trace && progress < 1) this.drawSignals(ctx, network, trace, progress);
    this.drawWeightLabels(ctx, network);
    if (this.grid) this.drawGrid(ctx, network);
    this.drawNodes(ctx, network, names, trace, progress);
    this.drawHeaders(ctx, network, 84);
  }

  // Nomi degli strati, abbreviati se le colonne sono più vicine di minGap.
  drawHeaders(ctx, network, minGap) {
    ctx.fillStyle = theme.muted;
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cramped = this.centers.at(-1) - this.centers.at(-2) < minGap;
    this.centers.forEach((x, c) => {
      const name = layerName(network, c - 1);
      ctx.fillText(cramped ? name.replace(/^([HCP])[a-z]+ (?=\d)/, '$1') : name, x, 12);
    });
  }

  // Collegamenti da disegnare: tutti, oppure solo i più influenti se partono da
  // un'immagine (3 per neurone, 40 per quello selezionato).
  listEdges(network, { nIn, nOut, W }, index) {
    const edges = [];
    const input = network.inputOf(index);
    for (let j = 0; j < nOut; j++) {
      const first = j * nIn;
      if (!this.isPicture(index)) {
        for (let i = 0; i < nIn; i++) edges.push({ i, j, k: first + i });
        continue;
      }
      const active = [];
      for (let i = 0; i < nIn; i++) {
        if (input[i]) active.push({ i, j, k: first + i, size: Math.abs(W[first + i] * input[i]) });
      }
      active.sort((a, b) => b.size - a.size);
      edges.push(...active.slice(0, this.isSelected(index, j) ? 40 : 3));
    }
    return edges;
  }

  isSelected(layer, index) {
    return this.selected.layer === layer && this.selected.index === index;
  }

  drawEdges(ctx, network, trace) {
    ctx.lineCap = 'round';
    let strongest = 1;
    for (const { W } of network.layers) for (const w of W) strongest = Math.max(strongest, Math.abs(w));

    network.layers.forEach(({ W }, index) => {
      const fromGrid = this.isPicture(index);
      const active = !trace || trace.phase === 'update' || index === activeEdges(trace);
      const scale = fromGrid ? Math.max(1e-9, ...this.edges[index].map(({ k }) => Math.abs(W[k]))) : strongest;
      const input = network.inputOf(index);
      let busiest = 1e-9;
      for (const { i, k } of this.edges[index]) busiest = Math.max(busiest, Math.abs(W[k] * input[i]));

      for (const { i, j, k } of this.edges[index]) {
        const from = this.pointOf(index, i);
        const to = this.pointOf(index + 1, j);
        const strength = Math.abs(W[k]) / scale;
        const chosen = this.isSelected(index, j);
        // Nelle reti grandi si vedono bene solo le linee in cui passa un segnale.
        const visible = this.grid ? 0.04 + 0.8 * (Math.abs(W[k] * input[i]) / busiest) : 0.25 + 0.55 * strength;
        ctx.globalAlpha = (active || chosen ? 1 : 0.45) * (chosen ? Math.max(0.5, visible) : visible);
        ctx.strokeStyle = W[k] >= 0 ? theme.positive : theme.negative;
        ctx.lineWidth = fromGrid ? 0.5 + 1.5 * strength : 0.6 + 5 * strength;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
      }
    });
    ctx.globalAlpha = 1;
  }

  // Palline sui collegamenti: avanti peso × ingresso, indietro l'errore.
  drawSignals(ctx, network, trace, progress) {
    const index = activeEdges(trace);
    if (index === null) return;
    const { W, delta } = network.layers[index];
    const forward = trace.phase === 'forward';
    const input = network.inputOf(index);
    const signalOf = ({ i, j, k }) => W[k] * (forward ? input[i] : delta[j]);
    // Nelle reti grandi conta la dimensione relativa, e i segnali minimi si saltano.
    const scale = this.grid ? Math.max(1e-9, ...this.edges[index].map((e) => Math.abs(signalOf(e)))) : 1;
    for (const edge of this.edges[index]) {
      const from = this.pointOf(index, edge.i);
      const to = this.pointOf(index + 1, edge.j);
      const signal = signalOf(edge) / scale;
      if (this.grid && Math.abs(signal) < 0.08) continue;
      const t = forward ? progress : 1 - progress;
      ctx.fillStyle = forward ? (signal >= 0 ? theme.positive : theme.negative) : theme.error;
      ctx.strokeStyle = theme.surface;
      ctx.lineWidth = 1.5;
      circle(ctx, from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t,
        3.5 + 5 * Math.min(1, Math.abs(signal)));
      ctx.fill();
      ctx.stroke();
    }
  }

  // Solo i pesi del neurone selezionato, e solo se c'è spazio per leggerli.
  drawWeightLabels(ctx, network) {
    const { layer, index } = this.selected;
    if (layer < 0 || network.layers[layer].nIn > 16) return;
    const { nIn, W } = network.layers[layer];
    ctx.font = `11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const to = this.columns[layer + 1][index];
    const t = nIn > 8 ? 0.2 : 0.36; // vicino alla partenza le linee sono più distanti
    const [first, second] = this.columns[layer];
    if (second && (second.y - first.y) * (1 - t) < 16) return; // si coprirebbero a vicenda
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

  drawGrid(ctx, network) {
    const half = this.radii[0];
    const first = this.columns[0][0];
    const side = half * 2 * this.grid;
    ctx.fillStyle = theme.surface;
    ctx.strokeStyle = theme.axis;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(first.x - half, first.y - half, side, side);
    ctx.stroke();
    // I pixel lasciano intravedere le linee che partono da loro.
    ctx.globalAlpha = 0.8;
    this.columns[0].forEach(({ x, y }, i) => {
      if (!network.input[i]) return;
      ctx.fillStyle = rgb(mix(theme.surface, theme.ink, network.input[i]));
      ctx.fillRect(x - half, y - half, half * 2, half * 2);
    });
    ctx.globalAlpha = 1;
    if (this.selected.layer < 0) {
      const { x, y } = this.columns[0][this.selected.index];
      ctx.strokeStyle = theme.positive;
      ctx.lineWidth = 2;
      ctx.strokeRect(x - half - 1, y - half - 1, half * 2 + 2, half * 2 + 2);
    }
  }

  drawNodes(ctx, network, names, trace, progress) {
    const arrived = progress >= 0.85;
    const largestDelta = Math.max(1e-9, ...network.layers.flatMap((l) => Array.from(l.delta, Math.abs)));

    this.columns.forEach((column, c) => {
      if (c === 0 && this.grid) return;
      const r = this.radii[c];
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
          ctx.shadowBlur = Math.min(26, 8 + r * 1.2) * Math.abs(light);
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
          const line = (1.5 + 4 * (blame / largestDelta)) * Math.min(1, r / 12);
          ctx.strokeStyle = theme.error;
          ctx.lineWidth = line;
          circle(ctx, x, y, r + 1 + line / 2);
          ctx.stroke();
        }
        if (this.isSelected(layer, i)) {
          ctx.strokeStyle = theme.ink;
          ctx.lineWidth = 2;
          circle(ctx, x, y, r + (blame > 0 ? 9 : 4) * Math.min(1, r / 9));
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
          ctx.fillText(outside, layer < 0 ? x - r - 7 : x + r + 14, y);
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
