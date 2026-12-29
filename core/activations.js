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
    label: 'sigmoid',
    f: (z) => 1 / (1 + Math.exp(-z)),
    derivative: (z, a) => a * (1 - a),
  },
};

// Nessuna trasformazione: serve per output senza limiti, come i voti del Q-learning.
export const linear = { label: 'linear', f: (z) => z, derivative: () => 1 };

// Trasforma i valori z in probabilità. Sottrarre il massimo evita numeri enormi.
export function softmax(z, a) {
  const max = Math.max(...z);
  let sum = 0;
  for (let j = 0; j < z.length; j++) sum += a[j] = Math.exp(z[j] - max);
  for (let j = 0; j < z.length; j++) a[j] /= sum;
}

export const activationLabel = (name) => activations[name]?.label ?? name;
