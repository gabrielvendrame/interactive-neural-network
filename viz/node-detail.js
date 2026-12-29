import { activationLabel } from '../core/activations.js';
import { format, nodeName } from './canvas.js';

const MAX_ROWS = 16;
const SHOWN = 10; // righe mostrate quando gli ingressi sono troppi

const row = (cells) => `<tr>${cells.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`;

// Calcolo completo di un neurone, con il gradiente di ogni peso.
// gradientScale: 1/batch in addestramento, null se non c'è ancora un gradiente.
// Senza gradients la colonna manca. parent: rete da cui derivano i pesi, se c'è.
export function renderNodeDetail(element, { network, gradients, parent, selected, trace, gradientScale, names }) {
  const { layer, index } = selected;
  const name = (l, i) => nodeName(network, { layer: l, index: i }, names);

  if (layer < 0) {
    element.innerHTML = `<h2>Input ${names.inputs[index]}</h2>
      <p>Vale <b>${format(network.input[index], 3)}</b>. Gli input non hanno weight né bias: arrivano dai dati.</p>`;
    return;
  }

  const current = network.layers[layer];
  const { kind, W, b, z, a, delta, activation } = current;
  const { gradW, gradB } = gradients?.layers[layer] ?? {};
  const input = network.inputOf(layer);
  const hasInput = !trace || trace.forwardTo >= layer - 1;
  const hasOutput = !trace || trace.forwardTo >= layer;
  const hasGradient = trace ? trace.backTo <= layer : gradientScale !== null;
  const before = trace?.before?.[layer];
  const old = before ?? parent?.layers[layer];
  const scale = trace ? 1 : gradientScale;

  const weight = (now, was) => (was === undefined ? format(now, 3) : `${format(was, 3)} → <b>${format(now, 3)}</b>`);
  const gradient = (grads, k) => (gradients ? [hasGradient ? format(grads[k] * scale, 4) : '–'] : []);
  const product = ({ i, k }) => input[i] * (before?.W ?? W)[k]; // con i pesi usati nel calcolo
  const links = current.links(index);

  if (kind === 'pool') {
    element.innerHTML = `<h2>${name(layer, index)}</h2>
      <div class="table-scroll"><table>
        <thead><tr><th>Da</th><th>Valore</th></tr></thead>
        <tbody>${links.map(({ i }) => row([name(layer - 1, i), hasInput ? format(input[i], 3) : '–'])).join('')}</tbody>
      </table></div>
      <p class="formula">Tiene il più grande: <b>${hasOutput ? format(a[index], 3) : '–'}</b>. Qui non ci sono weight da imparare.</p>`;
    return;
  }

  const tooMany = links.length > MAX_ROWS;
  let shown = links;
  if (tooMany) {
    const size = (link) => Math.abs(hasInput ? product(link) : W[link.k]);
    shown = [...links].sort((p, q) => size(q) - size(p)).slice(0, SHOWN);
  }

  const rows = shown.map((link) => row([
    name(layer - 1, link.i),
    hasInput ? format(input[link.i], 3) : '–',
    weight(W[link.k], old?.W[link.k]),
    hasInput ? format(product(link), 3) : '–',
    ...gradient(gradW, link.k),
  ]));
  if (tooMany) {
    let rest = 0;
    for (const link of links) rest += product(link);
    for (const link of shown) rest -= product(link);
    rows.push(row([`altri ${links.length - SHOWN}, meno influenti`, '', '', hasInput ? format(rest, 3) : '–', ...(gradients ? [''] : [])]));
  }
  const own = current.biasOf(index);
  rows.push(row(['bias', '', weight(b[own], old?.b[own]), format((before?.b ?? b)[own], 3), ...gradient(gradB, own)]));

  const label = activationLabel(activation);
  const result = activation === 'softmax' ? 'poi softmax, confrontando tutti gli output' : `poi ${label}(z)`;
  element.innerHTML = `<h2>${name(layer, index)}</h2>
    <div class="table-scroll"><table>
      <thead><tr><th>Da</th><th>Valore</th><th>Weight</th><th>Prodotto</th>${gradients ? '<th>Gradient</th>' : ''}</tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table></div>
    <p class="formula">Somma z = <b>${hasOutput ? format(z[index], 3) : '–'}</b>,
      ${result} = <b>${hasOutput ? format(a[index], 3) : '–'}</b>${
      trace && hasGradient ? `, errore δ = <b>${format(delta[index], 4)}</b>` : ''}</p>
    ${parent ? '<p class="formula">Per ogni weight: valore ereditato → valore dopo la mutation.</p>' : ''}
    ${kind === 'conv' ? '<p class="formula">Questi weight sono del filter: tutti i punti della feature map usano gli stessi, perciò il gradient somma i contributi di tutta la feature map.</p>' : ''}`;
}
