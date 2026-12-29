import { gaussian } from './random.js';

// Nuova generazione: le reti migliori restano identiche, le altre diventano
// loro copie con ogni peso spostato a caso. ranked va dalla migliore alla peggiore.
// parent è la rete di partenza, null per quelle rimaste identiche.
export function nextGeneration(ranked, { survivors, mutation, size = ranked.length, random }) {
  const best = ranked.slice(0, Math.min(survivors, size));
  const children = Array.from({ length: size - best.length }, () => {
    const parent = best[Math.floor(random() * best.length)];
    return { network: mutate(parent.clone(), mutation, random), parent };
  });
  return [...best.map((network) => ({ network, parent: null })), ...children];
}

function mutate(network, mutation, random) {
  for (const { W, b } of network.layers) {
    for (let k = 0; k < W.length; k++) W[k] += gaussian(random) * mutation;
    for (let j = 0; j < b.length; j++) b[j] += gaussian(random) * mutation;
  }
  return network;
}
