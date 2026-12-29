import { activations } from '../../core/activations.js';
import { nextGeneration } from '../../core/evolution.js';
import { Network } from '../../core/network.js';
import { createRandom, randomSeed } from '../../core/random.js';
import { about, header } from '../../viz/about.js';
import { format, prepareCanvas, watchTheme } from '../../viz/canvas.js';
import { learn, options, segmented } from '../../viz/layout.js';
import { LossChart } from '../../viz/loss-chart.js';
import { NetworkGraph } from '../../viz/network-graph.js';
import { renderNodeDetail } from '../../viz/node-detail.js';
import { DT, INPUTS, OUTPUTS, Race, TIME_LIMIT } from './race.js';
import { trackFromSketch } from './sketch.js';
import { createTrack, tracks, WIDTH } from './track.js';
import { drawRace, drawSketch } from './view.js';

const $ = (id) => document.getElementById(id);
const SPEEDS = [0.5, 1, 2, 5, 20, Infinity];
const FRAME_BUDGET = 10; // ms di calcolo per fotogramma
const LEAD = 60; // vantaggio che serve per cambiare l'auto seguita
const NAMES = { inputs: INPUTS, outputs: OUTPUTS };

const config = { track: 'misto', hidden: 6, activation: 'tanh', size: 50, survivors: 5, mutation: 0.3 };

const slider = (id, label, { min, max, step }) => `
  <label class="field"><span>${label} <output id="${id}-value"></output></span>
    <input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${config[id]}">
  </label>`;

document.body.innerHTML = `
  ${header('circuito')}
  ${about('circuito')}
  <div class="toolbar">
    <button id="play" class="primary"></button>
    <button id="step"></button>
    <label class="speed">Velocità
      <input id="speed" type="range" min="0" max="${SPEEDS.length - 1}" step="1">
      <output id="speed-value" for="speed"></output>
    </label>
    <button id="restart" title="Riparte dalla prima generation, con weight casuali">Ricomincia</button>
  </div>

  <main class="workbench" style="--side: 420px">
    <aside class="stack config" aria-label="Configurazione">
      <fieldset><legend>Circuito</legend>
        ${segmented('tracks', 'Circuito', { ...Object.fromEntries(Object.entries(tracks).map(([key, t]) => [key, t.label])), mio: 'Il tuo' }, config.track)}
        <button id="redraw" hidden>Ridisegna</button>
        <p class="hint muted">Le auto si tengono quello che hanno imparato. I tornanti le preparano meglio alle piste nuove.</p>
      </fieldset>
      <fieldset><legend>Network di ogni auto ${learn('layer', 'network e layer')}</legend>
        ${slider('hidden', 'Neuroni nell’hidden layer', { min: 0, max: 10, step: 1 })}
        <label class="field"><span>Activation ${learn('activation', 'activation')}</span><select id="activation">
          ${options(Object.entries(activations).map(([key, a]) => [key, a.label]), config.activation)}
        </select></label>
        <p class="hint muted">Cambiare la rete fa ricominciare.</p>
      </fieldset>
      <fieldset><legend>Neuroevolution ${learn('evolution', 'neuroevolution')}</legend>
        ${slider('size', 'Population (auto)', { min: 10, max: 100, step: 10 })}
        ${slider('survivors', 'Sopravvivono', { min: 1, max: 10, step: 1 })}
        ${slider('mutation', 'Mutation dei weight', { min: 0, max: 1.5, step: 0.05 })}
        <p class="hint muted">Valgono dalla prossima generation.</p>
      </fieldset>
    </aside>

    <div class="stack graph">
      <section class="panel" aria-label="Circuito">
        <canvas id="track" role="img" aria-label="Le auto sul circuito. Clicca un’auto per seguirla."></canvas>
        <div class="explain" id="explain"></div>
        <div class="legend">
          <span><i class="key survivor"></i>Sopravvissuta</span>
          <span><i class="key child"></i>Copia modificata o rete casuale</span>
          <span><i class="key child out"></i>Ferma</span>
          <span><i class="key positive"></i>Sensori dell’auto seguita</span>
        </div>
      </section>
      <section class="panel" id="detail" aria-label="Neurone selezionato"></section>
    </div>

    <div class="stack results">
      <section class="panel">
        <h2 id="brain-title"></h2>
        <canvas id="graph" tabindex="0" role="img"
          aria-label="Rete dell’auto seguita. Frecce per spostarsi fra i neuroni."></canvas>
        <p class="hint muted" id="brain-hint">Sterzo: 0 a sinistra, 1 a destra. Pedale: 0 frena, 1 accelera.</p>
        <button id="follow">Segui la prima</button>
      </section>
      <section class="panel">
        <dl class="stats" id="stats"></dl>
        <h2>Giri percorsi in ${TIME_LIMIT} secondi</h2>
        <div class="chart">
          <canvas id="loss" role="img" aria-label="Giri percorsi a ogni generation"></canvas>
          <div class="tooltip" id="loss-tooltip" hidden></div>
        </div>
        <div class="legend"><span><i class="key train"></i>Migliore</span><span><i class="key test"></i>Media</span></div>
      </section>
    </div>
  </main>`;

const built = {}; // circuiti già calcolati
let track;
let random;
let race;
let generation;
let champions = null; // le migliori, durante la selezione
let selectionEnd = 0;
let record; // giro più veloce su questo circuito
let unseen = false; // prima gara su un circuito appena cambiato?
let sketch = null; // { points, error } mentre si disegna un circuito

let playing = false;
let speedIndex = 1;
let owed = 0; // secondi simulati ancora da calcolare
let shown; // auto di cui si vede la rete
let chosen = false; // scelta con un clic?
let selected = { layer: 0, index: 0 };
let dirty = true;
let textTime = 0;

const speed = () => SPEEDS[speedIndex];
const chart = new LossChart($('loss'), $('loss-tooltip'), { train: 'Migliore', test: 'Media' }, { step: 'generation', digits: 2 });
const graph = new NetworkGraph($('graph'), {
  onSelect(node) {
    selected = node;
    dirty = true;
  },
});

// --- Generazioni ---

function restart() {
  unseen = false;
  random = createRandom(randomSeed());
  generation = 1;
  record = null;
  chart.reset();
  selected = { layer: config.hidden ? 1 : 0, index: 0 };
  startRace(Array.from({ length: config.size }, () => ({ network: createBrain(), parent: undefined })));
}

const createBrain = () => new Network({
  sizes: [INPUTS.length, ...(config.hidden ? [config.hidden] : []), OUTPUTS.length],
  activation: config.activation,
  loss: 'bce', // qui serve solo per avere uscite fra 0 e 1
  random,
});

// Porta le stesse auto su un altro circuito, senza farle ricominciare.
function openTrack(key) {
  config.track = key;
  track = built[key] ??= createTrack(tracks[key].points);
  sketch = null;
  record = null;
  if (!race) return;
  startRace(race.cars.map(({ network, parent }) => ({ network, parent })));
  unseen = generation > 1;
}

function startRace(brains) {
  race = new Race(track, brains);
  champions = null;
  chosen = false;
  shown = race.cars[0];
  owed = 0;
  dirty = true;
}

function finishRace() {
  const { ranking } = race;
  champions = ranking.slice(0, Math.min(config.survivors, config.size));
  if (!chosen) shown = ranking[0];
  const laps = ranking.map((car) => car.distance / track.length);
  chart.add({ step: generation, train: laps[0], test: laps.reduce((a, b) => a + b, 0) / laps.length });
  for (const { bestLap } of ranking) if (bestLap) record = Math.min(record ?? Infinity, bestLap);
  selectionEnd = performance.now() + 2200 / Math.max(1, speed());
  dirty = true;
}

function breed() {
  unseen = false;
  const brains = nextGeneration(race.ranking.map((car) => car.network), { ...config, random });
  generation++;
  startRace(brains);
}

function advance(elapsed, now) {
  if (champions) {
    if (now < selectionEnd) return;
    breed();
  }
  owed = speed() === Infinity ? Infinity : owed + (speed() * elapsed) / 1000;
  const deadline = performance.now() + FRAME_BUDGET;
  while (owed >= DT) {
    race.step();
    owed -= DT;
    if (race.finished) {
      finishRace();
      if (speed() < Infinity) return;
      breed(); // alla massima velocità non ci si ferma a guardare
      owed = Infinity;
    }
    if (performance.now() > deadline) owed = 0; // rinuncia all'arretrato
  }
  dirty = true;
}

// --- Disegno ---

// Segue la prima auto, senza saltare di continuo fra due molto vicine.
function chooseShown() {
  if (chosen || champions) return;
  const leader = race.cars.reduce((best, car) => {
    if (car.running !== best.running) return car.running ? car : best;
    return car.distance > best.distance ? car : best;
  });
  if (shown.running !== leader.running || leader.distance > shown.distance + LEAD) shown = leader;
}

let previous = performance.now();
function frame(now) {
  const elapsed = Math.min(100, now - previous);
  previous = now;
  if (playing && !sketch) advance(elapsed, now);

  if (dirty) {
    chooseShown();
    const { ctx, width } = prepareCanvas($('track'));
    if (sketch) drawSketch(ctx, width, sketch.points);
    else drawRace(ctx, width, { track, cars: race.cars, shown, champions });
    graph.draw({ network: shown.network, names: NAMES, selected, trace: null, progress: 1 });
    chart.draw();
    // I testi cambiano al massimo 10 volte al secondo.
    if (!playing || sketch || now - textTime > 100) {
      renderTexts();
      textTime = now;
      dirty = false;
    }
  }
  requestAnimationFrame(frame);
}

function renderTexts() {
  const running = race.cars.filter((car) => car.running).length;
  const best = Math.max(...race.cars.map((car) => car.distance));
  const stats = {
    Generation: format(generation, 0),
    'In pista': `${running} su ${race.cars.length}`,
    'Strada della prima': `${format(best / track.length, 2)} giri`,
    'Giro più veloce': record ? `${format(record, 1)} s` : '–',
  };
  $('stats').innerHTML = Object.entries(stats).map(([label, value]) =>
    `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');

  const [title, text] = explain();
  $('explain').innerHTML = `<b>${title}</b>${text}`;
  $('step').textContent = champions ? 'Nuova generation' : 'Vai alla selection';
  $('follow').disabled = !chosen;
  $('brain-title').textContent = chosen ? 'La rete dell’auto scelta' : 'La rete della prima auto';

  renderNodeDetail($('detail'), { network: shown.network, parent: shown.parent, selected, trace: null, names: NAMES });
}

function explain() {
  if (sketch) {
    return [sketch.error ?? 'Disegna il tuo circuito', sketch.error
      ? 'Riprova: il nuovo tratto sostituisce quello che vedi.'
      : 'Parti da un punto qualsiasi, fai il giro tenendo premuto e torna vicino alla partenza. Le auto andranno nel verso in cui disegni.'];
  }
  if (champions) {
    const rest = config.size - champions.length;
    const kept = champions.length === 1 ? 'L’auto che ha fatto più strada resta identica' : `Le ${champions.length} auto che hanno fatto più strada restano identiche`;
    return ['Selection', `${kept}. Le altre ${rest} diventano loro copie, con ogni weight spostato un po’ a caso: è la mutation.`];
  }
  if (unseen) {
    return ['Circuito nuovo', 'Qui non hanno mai guidato: in questa gara usano solo quello che hanno imparato altrove.'];
  }
  if (generation === 1) {
    return ['Generation 1: weight casuali', 'Ogni auto ha la sua rete, che non sa nulla. Il punteggio, la fitness, è la strada fatta: chi tocca il bordo o resta fermo per 2 secondi è fuori.'];
  }
  return [`Generation ${generation}: secondo ${format(race.time, 0)} di ${TIME_LIMIT}`,
    'Quasi tutte le mutation peggiorano la guida. Le poche che la migliorano passano alla generation dopo.'];
}

// --- Controlli ---

function renderControls() {
  $('play').textContent = playing ? 'Pausa' : 'Avvia';
  $('speed').value = speedIndex;
  $('speed-value').textContent = speed() === Infinity ? 'massima' : `${speed().toLocaleString('it-IT')}×`;
  $('hidden-value').textContent = config.hidden || 'nessuno';
  $('size-value').textContent = config.size;
  $('survivors-value').textContent = config.survivors;
  $('mutation-value').textContent = format(config.mutation, 2);
  $('redraw').hidden = config.track !== 'mio' || Boolean(sketch);
  $('play').disabled = $('step').disabled = Boolean(sketch);
  $('track').classList.toggle('drawing', Boolean(sketch));
  dirty = true;
}

function on(id, event, handler) {
  $(id).addEventListener(event, (e) => {
    handler(e.target, e);
    renderControls();
  });
}

on('play', 'click', () => {
  playing = !playing;
  owed = 0;
});
on('step', 'click', () => {
  playing = false;
  if (champions) {
    breed();
  } else {
    while (!race.finished) race.step();
    finishRace();
  }
});
on('speed', 'input', (el) => {
  speedIndex = Number(el.value);
  owed = 0;
});
on('restart', 'click', restart);
on('tracks', 'change', (el) => {
  if (el.value === 'mio' && !built.mio) startSketch();
  else openTrack(el.value);
});
on('redraw', 'click', startSketch);
on('activation', 'change', (el) => {
  config.activation = el.value;
  restart();
});
on('hidden', 'input', (el) => {
  config.hidden = Number(el.value);
  restart();
});
for (const id of ['size', 'survivors', 'mutation']) {
  on(id, 'input', (el) => { config[id] = Number(el.value); });
}
on('follow', 'click', () => { chosen = false; });
on('track', 'click', (el, e) => {
  if (sketch || justDrawn) return;
  const scale = WIDTH / el.clientWidth;
  const reach = (car) => Math.hypot(car.x - e.offsetX * scale, car.y - e.offsetY * scale);
  // Fra quelle vicine al clic preferisce le auto ancora in pista.
  const [near] = race.cars.filter((car) => reach(car) < 28)
    .sort((a, b) => b.running - a.running || reach(a) - reach(b));
  if (!near) return;
  shown = near;
  chosen = true;
});

// --- Disegno di un circuito ---

let drawing = false;
let justDrawn = false; // il rilascio del mouse genera anche un clic: va ignorato

function startSketch() {
  config.track = 'mio';
  sketch = { points: [] };
}

const pointAt = (e) => {
  const scale = WIDTH / $('track').clientWidth;
  return [e.offsetX * scale, e.offsetY * scale];
};
$('track').addEventListener('pointerdown', (e) => {
  justDrawn = false;
  if (!sketch) return;
  e.target.setPointerCapture(e.pointerId);
  drawing = true;
  sketch = { points: [pointAt(e)] };
  dirty = true;
});
$('track').addEventListener('pointermove', (e) => {
  if (!drawing) return;
  sketch.points.push(pointAt(e));
  dirty = true;
});
for (const event of ['pointerup', 'pointercancel']) {
  $('track').addEventListener(event, () => {
    if (!drawing) return;
    drawing = false;
    justDrawn = true;
    const { track: drawn, error } = trackFromSketch(sketch.points);
    if (error) {
      sketch.error = error;
    } else {
      built.mio = drawn;
      openTrack('mio');
      // Si parte subito, a una velocità a cui si riesce a guardare.
      speedIndex = Math.min(speedIndex, SPEEDS.indexOf(1));
      playing = true;
    }
    renderControls();
  });
}

watchTheme(() => { dirty = true; });
const observer = new ResizeObserver(() => { dirty = true; });
document.querySelectorAll('canvas').forEach((canvas) => observer.observe(canvas));

openTrack(config.track);
restart();
renderControls();
requestAnimationFrame(frame);
