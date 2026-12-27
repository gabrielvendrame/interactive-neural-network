// Addestra la rete su un esempio, fermandosi a ogni fase per poterla mostrare.
//   forwardTo  ultimo strato con attivazioni valide (-1 = solo gli ingressi)
//   backTo     primo strato con delta validi (Infinity = nessuno)
export function* traceSample(network, { x, y }, learningRate) {
  const last = network.layers.length - 1;

  network.zeroGrad();
  network.setInput(x);
  yield { phase: 'input', forwardTo: -1, backTo: Infinity };

  for (let l = 0; l <= last; l++) {
    network.forwardLayer(l);
    yield { phase: 'forward', layer: l, forwardTo: l, backTo: Infinity };
  }

  yield { phase: 'loss', loss: network.loss(y), forwardTo: last, backTo: Infinity };

  for (let l = last; l >= 0; l--) {
    network.backwardLayer(l, y);
    yield { phase: 'backward', layer: l, forwardTo: last, backTo: l };
  }

  const before = network.layers.map(({ W, b }) => ({ W: W.slice(), b: b.slice() }));
  network.applyGradients(learningRate(), 1);
  yield { phase: 'update', forwardTo: last, backTo: 0, before };
}
