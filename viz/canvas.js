// Utilità comuni ai disegni su canvas: risoluzione, colori del tema, numeri.

// Adatta il canvas ai pixel reali dello schermo e lo pulisce.
export function prepareCanvas(canvas) {
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const pixelWidth = Math.round(width * ratio);
  const pixelHeight = Math.round(height * ratio);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return { ctx, width, height };
}

const NAMES = [
  'surface', 'ink', 'muted', 'grid', 'axis', 'neutral',
  'positive', 'negative', 'error', 'train', 'test',
];

export const theme = {};

function readTheme() {
  const style = getComputedStyle(document.documentElement);
  for (const name of NAMES) theme[name] = style.getPropertyValue(`--${name}`).trim();
}

export function watchTheme(onChange) {
  readTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    readTheme();
    onChange();
  });
}

const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

// Colore intermedio fra due colori esadecimali, come [r, g, b].
export function mix(from, to, t) {
  const a = parse(from);
  const b = parse(to);
  return a.map((v, i) => Math.round(v + (b[i] - v) * t));
}

// Valore in [-1, 1] → rosso (negativo), grigio (zero), blu (positivo).
export function signedColor(value, base = theme.neutral) {
  const strength = Math.min(1, Math.abs(value));
  return mix(base, value >= 0 ? theme.positive : theme.negative, strength);
}

export const rgb = (color) => `rgb(${color.join(' ')})`;

const formatters = new Map();
export function format(value, digits = 2) {
  if (!formatters.has(digits)) {
    formatters.set(digits, new Intl.NumberFormat('it-IT', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
      signDisplay: 'negative',
    }));
  }
  return formatters.get(digits).format(value).replace('-', '−');
}

// Porta un'attivazione in [-1, 1] per scegliere il colore del nodo.
export function brightness(value, activation) {
  if (activation === 'output') return 2 * value - 1; // probabilità: 0,5 è neutro
  if (activation === 'relu') return value / (1 + value); // non ha un massimo
  return Math.max(-1, Math.min(1, value));
}

export function activationKind(network, layer) {
  if (layer < 0) return 'input';
  const isOutput = layer === network.layers.length - 1;
  return isOutput && network.lossName === 'bce' ? 'output' : network.layers[layer].activation;
}

export function layerName(network, layer) {
  if (layer < 0) return 'Ingressi';
  if (layer === network.layers.length - 1) return 'Uscita';
  const { kind } = network.layers[layer];
  const position = network.layers.slice(0, layer + 1).filter((l) => l.kind === kind).length;
  return `${{ dense: 'Nascosto', conv: 'Filtri', pool: 'Riduzione' }[kind]} ${position}`;
}

// names: { inputs, outputs }, i nomi scelti dall'esercizio.
export function nodeName(network, { layer, index }, names) {
  if (layer < 0) return names.inputs[index];
  const { kind } = network.layers[layer];
  if (kind !== 'dense') {
    const { map, x, y } = network.layers[layer].locate(index);
    return `${layerName(network, layer)} · mappa ${map + 1} (riga ${y + 1}, col. ${x + 1})`;
  }
  if (layer < network.layers.length - 1) return `${layerName(network, layer)} · ${index + 1}`;
  return `Uscita ${names.outputs[index]}`.trim();
}
