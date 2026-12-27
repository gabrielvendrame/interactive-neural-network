// f(z) e la sua derivata, che riceve anche a = f(z) per semplificare i conti.
export const activations = {
  tanh: {
    label: 'tanh',
    f: Math.tanh,
    derivative: (z, a) => 1 - a * a,
  },
  relu: {
    label: 'ReLU',
    f: (z) => (z > 0 ? z : 0),
    derivative: (z) => (z > 0 ? 1 : 0),
  },
  sigmoid: {
    label: 'sigmoide',
    f: (z) => 1 / (1 + Math.exp(-z)),
    derivative: (z, a) => a * (1 - a),
  },
};
