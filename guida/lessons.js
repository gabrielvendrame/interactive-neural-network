import activation from './lessons/activation.js';
import backprop from './lessons/backprop.js';
import convolution from './lessons/convolution.js';
import descent from './lessons/descent.js';
import epoch from './lessons/epoch.js';
import evolution from './lessons/evolution.js';
import glossary from './lessons/glossary.js';
import layer from './lessons/layer.js';
import loss from './lessons/loss.js';
import neuron from './lessons/neuron.js';
import overfitting from './lessons/overfitting.js';
import pooling from './lessons/pooling.js';
import reinforcement from './lessons/reinforcement.js';
import softmax from './lessons/softmax.js';
import start from './lessons/start.js';
import types from './lessons/types.js';

export const lessons = [
  start, neuron, activation, layer, softmax, loss, descent,
  backprop, epoch, overfitting, convolution, pooling,
  evolution, reinforcement, types, glossary,
];
