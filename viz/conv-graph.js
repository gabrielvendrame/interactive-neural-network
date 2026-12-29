import { mix, prepareCanvas, signedColor, theme } from './canvas.js';
import { NetworkGraph } from './network-graph.js';
import { drawCells } from './pixels.js';

// Grafo di una rete convoluzionale: ogni strato è una colonna di mappe, cioè
// piccole immagini in cui ogni punto è un neurone. Le uscite restano cerchi.
export class ConvGraph extends NetworkGraph {
  isPicture(column) {
    return column < this.maps.length;
  }

  place(network, width, height) {
    const top = 34;
    const usable = height - top - 14;
    const { layers } = network;
    const side = Math.min(usable * 0.5, width * 0.2);
    const outputs = layers.at(-1).nOut;
    const spacing = Math.min(84, usable / outputs);
    const radius = Math.min(22, spacing * 0.35, width * 0.035);
    const last = width - radius - 26;
    const gap = (last - side) / (layers.length - 0.4);
    this.middle = top + usable / 2;
    this.centers = [2 + side / 2, ...layers.map((_, l) => last - (layers.length - 1 - l) * gap)];

    // maps[c] descrive le mappe della colonna c.
    const inputSide = Math.sqrt(network.input.length);
    this.maps = [{ count: 1, side: inputSide, size: side, step: 0 }];
    for (const { kind, maps, side: cells } of layers) {
      if (kind === 'dense') break;
      const step = Math.min(usable / maps, 84);
      this.maps.push({ count: maps, side: cells, size: Math.min(step - 6, gap * 0.7), step });
    }

    this.radii = [...this.maps.map(() => 0), radius];
    this.columns = [...this.maps.map(() => []), Array.from({ length: outputs }, (_, i) => ({
      x: last, y: this.middle + (i - (outputs - 1) / 2) * spacing,
    }))];
  }

  // Riquadro della mappa m nella colonna c.
  tile(c, m) {
    const { count, size, step } = this.maps[c];
    return { x: this.centers[c] - size / 2, y: this.middle + (m - (count - 1) / 2) * step - size / 2, size };
  }

  pointOf(c, index) {
    if (!this.isPicture(c)) return super.pointOf(c, index);
    const { side, size } = this.maps[c];
    const { x, y } = this.tile(c, Math.floor(index / side ** 2));
    const cell = size / side;
    return { x: x + ((index % side) + 0.5) * cell, y: y + ((Math.floor(index / side) % side) + 0.5) * cell };
  }

  nodeAt(event) {
    for (const [c, { count, side }] of (this.maps ?? []).entries()) {
      for (let m = 0; m < count; m++) {
        const { x, y, size } = this.tile(c, m);
        const col = Math.floor(((event.offsetX - x) / size) * side);
        const row = Math.floor(((event.offsetY - y) / size) * side);
        if (Math.min(col, row) >= 0 && Math.max(col, row) < side) {
          return { layer: c - 1, index: (m * side + row) * side + col };
        }
      }
    }
    return super.nodeAt(event);
  }

  // Frecce: su e giù scorrono la mappa, sinistra e destra cambiano strato.
  move({ layer, index }, dx, dy) {
    const c = Math.max(0, Math.min(this.centers.length - 1, layer + 1 + dx));
    const picture = this.maps[c];
    const length = picture ? picture.count * picture.side ** 2 : this.columns[c].length;
    const next = index + dy * (picture ? picture.side : 1);
    return { layer: c - 1, index: Math.max(0, Math.min(length - 1, next)) };
  }

  draw({ network, names, selected, trace, progress }) {
    const { ctx, width, height } = prepareCanvas(this.canvas);
    if (!width) return;
    this.selected = selected;
    this.grid = names.grid;
    this.place(network, width, height);
    this.edges = network.layers.map((layer, l) => (layer.kind === 'dense' ? this.listEdges(network, layer, l) : []));

    this.drawPipes(ctx);
    this.drawEdges(ctx, network, trace);
    this.maps.forEach((_, c) => this.drawMaps(ctx, network, c, trace, progress));
    if (trace && progress < 1) {
      this.drawSignals(ctx, network, trace, progress);
      this.drawScan(ctx, network, trace, progress);
    } else {
      this.drawWindow(ctx, network, selected.layer, selected.index, 0.8);
    }
    this.drawNodes(ctx, network, names, trace, progress);
    this.drawHeaders(ctx, network, 74);
  }

  // Linee leggere: da quali mappe legge ogni mappa.
  drawPipes(ctx) {
    ctx.strokeStyle = theme.axis;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.45;
    for (let c = 1; c < this.maps.length; c++) {
      const isPool = c % 2 === 0;
      for (let m = 0; m < this.maps[c].count; m++) {
        const to = this.tile(c, m);
        for (let p = 0; p < this.maps[c - 1].count; p++) {
          if (isPool && p !== m) continue;
          const from = this.tile(c - 1, p);
          ctx.beginPath();
          ctx.moveTo(from.x + from.size, from.y + from.size / 2);
          ctx.lineTo(to.x, to.y + to.size / 2);
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  drawMaps(ctx, network, c, trace, progress) {
    const { count, side } = this.maps[c];
    const layer = c - 1;
    const cells = side ** 2;
    const values = network.inputOf(c);
    const peak = largest(values);

    // Quante caselle mostrare: durante una fase si riempiono una alla volta.
    let ready = cells;
    if (trace && layer > trace.forwardTo) ready = 0;
    if (trace?.phase === 'forward' && layer === trace.layer) ready = Math.floor(progress * cells);
    let blamed = 0;
    if (trace?.phase === 'backward' && layer >= trace.layer && layer >= 0) {
      blamed = layer === trace.layer ? Math.floor(progress * cells) : cells;
    }
    const delta = blamed ? network.layers[layer].delta : null;
    const worst = blamed ? largest(delta) : 1;

    const light = ramp((t) => (c ? signedColor(t) : mix(theme.surface, theme.ink, Math.max(0, t))));
    const blame = ramp((t) => mix(theme.neutral, theme.error, Math.abs(t)));
    for (let m = 0; m < count; m++) {
      const place = this.tile(c, m);
      const first = m * cells;
      ctx.fillStyle = theme.surface;
      ctx.fillRect(place.x, place.y, place.size, place.size);
      drawCells(ctx, side, place, (k) => {
        if (k < blamed) return blame(delta[first + k] / worst);
        return k < ready ? light(values[first + k] / peak) : null;
      });
      const chosen = this.selected.layer === layer && Math.floor(this.selected.index / cells) === m;
      ctx.strokeStyle = chosen ? theme.ink : theme.axis;
      ctx.lineWidth = chosen ? 2 : 1;
      ctx.strokeRect(place.x, place.y, place.size, place.size);
    }
  }

  // Il filtro che scorre: la stessa casella in tutte le mappe dello strato.
  drawScan(ctx, network, trace, progress) {
    const layer = trace.phase === 'forward' ? trace.layer : -1;
    const picture = this.maps[layer + 1];
    if (layer < 0 || !picture) return;
    const cells = picture.side ** 2;
    const cell = Math.min(cells - 1, Math.floor(progress * cells));
    for (let m = 0; m < picture.count; m++) this.drawWindow(ctx, network, layer, m * cells + cell, 0.3);
  }

  // Un neurone di una mappa e la finestra che guarda nella colonna precedente.
  drawWindow(ctx, network, layer, index, opacity) {
    if (!this.isPicture(layer + 1)) return;
    const cell = this.maps[layer + 1].size / this.maps[layer + 1].side;
    const to = this.pointOf(layer + 1, index);
    ctx.strokeStyle = theme.train;
    ctx.lineWidth = 2;
    outline(ctx, to, Math.max(5, cell));
    if (layer < 0) return;

    const { kind, size, stride, from } = network.layers[layer];
    const { map, x, y } = network.layers[layer].locate(index);
    const before = this.maps[layer].size / from.side;
    const sources = kind === 'pool' ? [map] : Array.from({ length: from.maps }, (_, m) => m);
    for (const m of sources) {
      const corner = this.tile(layer, m);
      const center = {
        x: corner.x + (x * stride + size / 2) * before,
        y: corner.y + (y * stride + size / 2) * before,
      };
      outline(ctx, center, size * before);
      ctx.globalAlpha = opacity / Math.sqrt(sources.length);
      ctx.beginPath();
      ctx.moveTo(center.x + (size * before) / 2, center.y);
      ctx.lineTo(to.x - Math.max(5, cell) / 2, to.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

function outline(ctx, { x, y }, size) {
  ctx.strokeRect(x - size / 2, y - size / 2, size, size);
}

function largest(values) {
  let max = 1e-9;
  for (const v of values) max = Math.max(max, Math.abs(v));
  return max;
}

// Prepara i colori da -1 a 1 una volta sola: le caselle sono migliaia.
function ramp(colorOf, steps = 48) {
  const colors = Array.from({ length: 2 * steps + 1 }, (_, i) => colorOf(i / steps - 1));
  return (t) => colors[Math.round((Math.max(-1, Math.min(1, t)) + 1) * steps)];
}
