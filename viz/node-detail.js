import { activationLabel } from '../core/activations.js';
import { format, nodeName } from './canvas.js';

const MAX_ROWS = 16;
const SHOWN = 10; // righe mostrate quando gli ingressi sono troppi

const row = (cells) => `<tr>${cells.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`;

// Calcolo completo di un neurone, con il gradiente di ogni peso.
// gradientScale: 1/batch in addestramento, null se non c'è ancora un gradiente.
export function renderNodeDetail(element, { network, gradients, selected, trace, gradientScale, names }) {
  const { layer, index } = selected;
  const name = (l, i) => nodeName(network, { layer: l, index: i }, names);

  if (layer < 0) {
    element.innerHTML = `<h2>Ingresso ${names.inputs[index]}</h2>
      <p>Vale <b>${format(network.input[index], 3)}</b>. Gli ingressi non hanno pesi né bias: arrivano dai dati.</p>`;
    return;
  }

  const { nIn, W, b, z, a, delta, activation } = network.layers[layer];
  const { gradW, gradB } = gradients.layers[layer];
  const input = network.inputOf(layer);
  const hasInput = !trace || trace.forwardTo >= layer - 1;
  const hasOutput = !trace || trace.forwardTo >= layer;
  const hasGradient = trace ? trace.backTo <= layer : gradientScale !== null;
  const before = trace?.before?.[layer];
  const scale = trace ? 1 : gradientScale;

  const weight = (now, old) => (old === undefined ? format(now, 3) : `${format(old, 3)} → <b>${format(now, 3)}</b>`);
  const gradient = (g) => (hasGradient ? format(g * scale, 4) : '–');
  const first = index * nIn;
  const product = (i) => input[i] * (before?.W ?? W)[first + i]; // con i pesi usati nel calcolo

  let shown = Array.from({ length: nIn }, (_, i) => i);
  if (nIn > MAX_ROWS) {
    const size = (i) => Math.abs(hasInput ? product(i) : W[first + i]);
    shown = shown.sort((p, q) => size(q) - size(p)).slice(0, SHOWN);
  }

  const rows = shown.map((i) => row([
    name(layer - 1, i),
    hasInput ? format(input[i], 3) : '–',
    weight(W[first + i], before?.W[first + i]),
    hasInput ? format(product(i), 3) : '–',
    gradient(gradW[first + i]),
  ]));
  if (nIn > MAX_ROWS) {
    let rest = 0;
    for (let i = 0; i < nIn; i++) rest += product(i);
    for (const i of shown) rest -= product(i);
    rows.push(row([`altri ${nIn - SHOWN}, meno influenti`, '', '', hasInput ? format(rest, 3) : '–', '']));
  }
  rows.push(row(['bias', '', weight(b[index], before?.b[index]), format((before?.b ?? b)[index], 3), gradient(gradB[index])]));

  const label = activationLabel(activation);
  const result = activation === 'softmax' ? 'poi softmax, confrontando tutte le uscite' : `poi ${label}(z)`;
  element.innerHTML = `<h2>${name(layer, index)}</h2>
    <div class="table-scroll"><table>
      <thead><tr><th>Da</th><th>Valore</th><th>Peso</th><th>Prodotto</th><th>Gradiente</th></tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table></div>
    <p class="formula">Somma z = <b>${hasOutput ? format(z[index], 3) : '–'}</b>,
      ${result} = <b>${hasOutput ? format(a[index], 3) : '–'}</b>${
      trace && hasGradient ? `, errore δ = <b>${format(delta[index], 4)}</b>` : ''}</p>`;
}
