import { activationLabel, activations } from '../core/activations.js';
import { traceSample } from '../core/microscope.js';
import { Network } from '../core/network.js';
import { createRandom, randomSeed } from '../core/random.js';
import { Sampler } from '../core/sampler.js';
import { format, layerName, nodeName, watchTheme } from './canvas.js';
import { ConvGraph } from './conv-graph.js';
import { layout, learn, options } from './layout.js';
import { LossChart } from './loss-chart.js';
import { NetworkGraph } from './network-graph.js';
import { renderNodeDetail } from './node-detail.js';

const LEARNING_RATES = [0.003, 0.01, 0.03, 0.1, 0.3, 1, 3];
const FRAME_BUDGET = 10; // ms di calcolo per fotogramma

// Lezione del tour per ogni phase, e per i layer che ne hanno una propria.
const LESSONS = {
  input: 'backprop', forward: 'backprop', loss: 'loss', backward: 'backprop/3', update: 'backprop/4',
  conv: 'convolution', pool: 'pooling',
};

const $ = (id) => document.getElementById(id);
const italian = (n) => n.toLocaleString('it-IT');

// Fa funzionare un esercizio. Il README descrive cosa deve fornire.
export function runLab(exercise) {
  document.body.innerHTML = layout(exercise);

  const config = { ...exercise.defaults, hidden: [...exercise.defaults.hidden] };
  const speeds = {
    micro: { values: [0.5, 1, 2, 4, 8, 16, 30], index: 1, unit: 'phase/s' },
    train: { values: [1, 5, 20, 60, 200, 600, 2000, Infinity], index: 4, unit: 'step/s' },
  };

  let mode = 'micro';
  let playing = false;
  let weightSeed = randomSeed();

  let samples;
  let names;
  let network;
  let viewer; // stessi pesi di network, per valutare altri punti
  let sampler;
  let steps;
  let hasGradients;
  let selected; // { layer, index }
  let probe; // ingresso scelto dall'utente, nel formato dell'esercizio
  let latest; // ultima misura
  let measuredAt = 0;

  let tracer = null;
  let trace = null; // fase corrente del microscopio
  let sample = null;
  let phaseStart = 0;
  let owedSteps = 0;

  let dirty = true;
  let textTime = 0;

  const lossChart = new LossChart($('loss'), $('loss-tooltip'), exercise.series);
  const Graph = exercise.convolutional ? ConvGraph : NetworkGraph;
  const maxLayers = exercise.limits.layers ?? 4;
  const blocks = exercise.convolutional ? { layer: 'Conv', one: 'un filter' } : { layer: 'Hidden', one: 'un neurone' };
  const graph = new Graph($('graph'), {
    onSelect(node) {
      selected = node;
      dirty = true;
    },
  });
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  // --- Costruzione ---

  function reload() {
    const loaded = exercise.load();
    ({ samples, names } = loaded);
    probe ??= loaded.probe;
    rebuild();
  }

  function rebuild() {
    const random = createRandom(weightSeed);
    network = new Network({
      sizes: [names.inputs.length, ...(exercise.convolutional ? [] : config.hidden), names.outputs.length],
      filters: exercise.convolutional ? config.hidden : [],
      activation: config.activation,
      loss: exercise.loss,
      random,
    });
    viewer = network.createViewer();
    sampler = new Sampler(samples, random);
    steps = 0;
    hasGradients = false;
    selected = { layer: network.layers.length - 1, index: 0 };
    lossChart.reset();
    leaveTrace();
    record();
  }

  function leaveTrace() {
    tracer = trace = sample = null;
    owedSteps = 0;
    dirty = true;
  }

  // Scegliere un ingresso interrompe l'esempio in esame.
  function pick(input) {
    probe = input;
    if (trace) playing = false;
    leaveTrace();
    renderControls();
  }

  // --- Addestramento ---

  function trainStep() {
    network.trainBatch(sampler.next(config.batchSize), config.learningRate);
    hasGradients = true;
    steps++;
  }

  function nextPhase(now) {
    let next = tracer?.next();
    if (!next || next.done) {
      [sample] = sampler.next(1);
      tracer = traceSample(network, sample, () => config.learningRate);
      next = tracer.next();
    }
    trace = next.value;
    phaseStart = now;
    dirty = true;
    if (trace.phase === 'update') {
      hasGradients = true;
      steps++;
      record();
    }
  }

  function record() {
    latest = exercise.measure(viewer);
    measuredAt = performance.now();
    lossChart.add({ step: steps, ...latest.point });
    dirty = true;
  }

  const speed = () => speeds[mode].values[speeds[mode].index];

  function runTraining(elapsed) {
    owedSteps += (speed() * elapsed) / 1000;
    const before = steps;
    const deadline = performance.now() + FRAME_BUDGET;
    while (owedSteps >= 1) {
      trainStep();
      owedSteps--;
      if (performance.now() > deadline) owedSteps = 0; // rinuncia all'arretrato
    }
    if (steps === before) return;
    // Con molti dati la misura è lenta: si fa solo ogni tanto.
    if (performance.now() - measuredAt >= (exercise.measureEvery ?? 0)) record();
    dirty = true;
  }

  // --- Disegno ---

  function phaseProgress(now) {
    if (!trace || reducedMotion.matches) return 1;
    const duration = Math.min(900, playing ? 750 / speed() : 700);
    return Math.max(0, Math.min(1, (now - phaseStart) / duration));
  }

  // Nel microscopio si guarda il calcolo in corso, altrimenti il punto di prova.
  const shown = () => (trace ? network : viewer);

  let previous = performance.now();
  let wasAnimating = false;
  function frame(now) {
    const elapsed = Math.min(100, now - previous);
    previous = now;

    if (playing && mode === 'train') runTraining(elapsed);
    if (playing && mode === 'micro' && (!trace || now - phaseStart >= 1000 / speed())) nextPhase(now);

    const progress = phaseProgress(now);
    const animating = progress < 1;

    if (dirty) {
      exercise.draw({
        viewer,
        selected,
        trace,
        network: shown(),
        marker: sample?.at ?? probe,
        name: nodeName(network, selected, names),
      });
      lossChart.draw();
      viewer.forward(exercise.encode(probe)); // per ultimo: il grafo mostra questo punto
    }
    if (dirty || animating || wasAnimating) {
      graph.draw({ network: shown(), names, selected, trace, progress });
    }
    // In addestramento i testi cambiano al massimo 10 volte al secondo.
    if (dirty && !(playing && mode === 'train' && now - textTime < 100)) {
      renderTexts();
      textTime = now;
      dirty = false;
    }
    wasAnimating = animating;
    requestAnimationFrame(frame);
  }

  // --- Testi ---

  function renderTexts() {
    const stats = { Step: format(steps, 0), Epoch: format(sampler.epoch, 1), ...latest.stats };
    $('stats').innerHTML = Object.entries(stats).map(([label, value]) =>
      `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');

    const [title, text] = explain();
    $('explain').innerHTML = `<b>${title} ${trace ? learn(LESSONS[network.layers[trace.layer]?.kind] ?? LESSONS[trace.phase], title) : ''}</b>${text}`;
    $('readout').textContent = exercise.texts.readout({ sample, at: probe, output: viewer.output });

    renderNodeDetail($('detail'), {
      network: shown(),
      gradients: network,
      selected,
      trace,
      gradientScale: hasGradients ? 1 / (mode === 'train' ? config.batchSize : 1) : null,
      names,
    });
  }

  function explain() {
    if (!trace) {
      return mode === 'train'
        ? ['Punto di prova', exercise.texts.probe]
        : ['Pronto', 'Avvia, oppure avanza di una phase alla volta: vedrai un esempio attraversare la rete e l’errore tornare indietro.'];
    }
    const name = trace.layer === undefined ? '' : layerName(network, trace.layer).toLowerCase();
    const { output } = network;
    switch (trace.phase) {
      case 'input':
        return ['1. Entra un esempio', exercise.texts.input(sample)];
      case 'forward':
        return [`2. Forward: ${name}`, exercise.texts.forward?.(network.layers[trace.layer]) ?? `Ogni neurone somma input × weight, aggiunge il suo bias e applica ${activationLabel(network.layers[trace.layer].activation)}.`];
      case 'loss':
        return ['3. Loss: quanto ha sbagliato', `${exercise.texts.loss(output, sample)} La loss vale ${format(trace.loss, 3)}.`];
      case 'backward':
        return [`4. Backward: ${name}`, trace.layer === network.layers.length - 1
          ? exercise.texts.outputError(output, sample)
          : exercise.texts.backward?.(network.layers[trace.layer]) ?? 'Ogni neurone riceve la sua parte di errore attraverso i weight del layer successivo. Anello più spesso = più responsabilità.'];
      default:
        return ['5. Update dei weight', `Ogni weight si sposta di −learning rate (${italian(config.learningRate)}) × gradient. Nella tabella vedi vecchio → nuovo.`];
    }
  }

  // --- Controlli ---

  function renderControls() {
    const micro = mode === 'micro';
    $('play').textContent = playing ? 'Pausa' : 'Avvia';
    $('step').textContent = micro ? 'Phase successiva' : 'Uno step';

    const { values, index, unit } = speeds[mode];
    $('speed').max = values.length - 1;
    $('speed').value = index;
    $('speed-value').textContent = speed() === Infinity ? 'massima' : `${italian(speed())} ${unit}`;

    $('batch').disabled = micro;
    $('batch-value').textContent = micro ? '1 (microscopio)' : config.batchSize;

    $('hidden-layers').innerHTML = config.hidden.map((count, i) => `<div class="layer-row">
        <span>${blocks.layer} ${i + 1}</span>
        <button data-layer="${i}" data-change="-1" aria-label="Togli ${blocks.one} dal layer ${i + 1}" ${count === 1 ? 'disabled' : ''}>−</button>
        <span>${count}</span>
        <button data-layer="${i}" data-change="1" aria-label="Aggiungi ${blocks.one} al layer ${i + 1}" ${count === exercise.limits.neurons ? 'disabled' : ''}>+</button>
      </div>`).join('') || `<span class="muted">${exercise.texts.noHidden}</span>`;
    $('add-layer').disabled = config.hidden.length === maxLayers;
    $('remove-layer').disabled = config.hidden.length === 0;
  }

  function on(id, event, handler) {
    $(id).addEventListener(event, (e) => {
      handler(e.target);
      renderControls();
    });
  }

  on('mode', 'change', (el) => {
    mode = el.value;
    playing = false;
    leaveTrace();
  });
  on('play', 'click', () => {
    playing = !playing;
    owedSteps = 0;
    if (!playing && mode === 'train') record();
  });
  on('step', 'click', () => {
    playing = false;
    if (mode === 'micro') {
      nextPhase(performance.now());
    } else {
      trainStep();
      record();
    }
  });
  on('restart', 'click', () => {
    weightSeed = randomSeed();
    rebuild();
  });
  on('speed', 'input', (el) => { speeds[mode].index = Number(el.value); });

  on('hidden-layers', 'click', (el) => {
    if (!el.dataset.change) return;
    config.hidden[el.dataset.layer] += Number(el.dataset.change);
    rebuild();
  });
  on('add-layer', 'click', () => {
    config.hidden.push(config.hidden.at(-1) ?? 4);
    rebuild();
  });
  on('remove-layer', 'click', () => {
    config.hidden.pop();
    rebuild();
  });
  on('activation', 'change', (el) => {
    config.activation = el.value;
    rebuild();
  });
  on('learning-rate', 'change', (el) => { config.learningRate = Number(el.value); });
  on('batch', 'input', (el) => {
    config.batchSize = Number(el.value);
    hasGradients = false;
    dirty = true;
  });

  $('activation').innerHTML = options(Object.entries(activations).map(([key, a]) => [key, a.label]), config.activation);
  $('learning-rate').innerHTML = options(LEARNING_RATES.map((rate) => [rate, italian(rate)]), config.learningRate);
  $('batch').value = config.batchSize;
  if (exercise.graphHeight) $('graph').style.height = `${exercise.graphHeight}px`;

  watchTheme(() => { dirty = true; });
  const observer = new ResizeObserver(() => { dirty = true; });
  document.querySelectorAll('canvas').forEach((canvas) => observer.observe(canvas));

  exercise.setup({ reload, pick });
  reload();
  renderControls();
  requestAnimationFrame(frame);
}
