import { createRandom, randomSeed } from '../../core/random.js';
import { about, header } from '../../viz/about.js';
import { format, prepareCanvas, watchTheme } from '../../viz/canvas.js';
import { learn, segmented } from '../../viz/layout.js';
import { LossChart } from '../../viz/loss-chart.js';
import { NetworkGraph } from '../../viz/network-graph.js';
import { renderNodeDetail } from '../../viz/node-detail.js';
import { DT, INPUTS, TIME_LIMIT } from '../circuito/race.js';
import { createTrack, tracks } from '../circuito/track.js';
import { drawRace } from '../circuito/view.js';
import { ACTIONS, Driver, ROAD } from './driver.js';

const $ = (id) => document.getElementById(id);
const SPEEDS = [0.1, 0.5, 1, 5, 20, Infinity];
const FRAME_BUDGET = 10; // ms di calcolo per fotogramma
const PAUSE = 900; // ms per leggere com'è finito un tentativo
const RECENT = 10; // tentativi nella media
const NAMES = { inputs: INPUTS, outputs: ACTIONS };
const EXPLORATION = { auto: 'Cala da sola', never: 'Mai', always: 'Sempre' };

const settings = { exploration: 'auto', discount: 0.95, penalty: 1 };
let trackName = 'misto';

document.body.innerHTML = `
  ${header('rinforzo')}
  ${about('rinforzo')}
  <div class="toolbar">
    <button id="play" class="primary"></button>
    <button id="step">Una mossa</button>
    <label class="speed">Velocità
      <input id="speed" type="range" min="0" max="${SPEEDS.length - 1}" step="1">
      <output id="speed-value" for="speed"></output>
    </label>
    <button id="exam" title="Una corsa senza mosse a caso e senza imparare">Fammi vedere cosa sai fare</button>
    <button id="restart" title="Dimentica tutto e riparte da weight casuali">Ricomincia</button>
  </div>

  <main class="workbench" style="--side: 420px">
    <aside class="stack config" aria-label="Configurazione">
      <fieldset><legend>Circuito</legend>
        ${segmented('tracks', 'Circuito', Object.fromEntries(Object.entries(tracks).map(([key, t]) => [key, t.label])), trackName)}
        <p class="hint muted">Cambiando pista l’auto tiene quello che ha imparato.</p>
      </fieldset>
      <fieldset><legend>Exploration ${learn('reinforcement/3', 'exploration')}</legend>
        ${segmented('exploration', 'Exploration', EXPLORATION, settings.exploration)}
        <p class="hint muted">Quanto spesso prova una mossa a caso. «Cala da sola»: all’inizio sempre, poi sempre meno.</p>
      </fieldset>
      <fieldset><legend>Reward ${learn('reinforcement', 'reward')}</legend>
        <p class="hint muted reward-rule">+1 punto ogni ${ROAD} pixel di strada.</p>
        <label class="field"><span>Punti persi se esce <output id="penalty-value"></output></span>
          <input id="penalty" type="range" min="0" max="3" step="0.5">
        </label>
        <label class="field"><span>Discount ${learn('reinforcement/4', 'discount')} <output id="discount-value"></output></span>
          <input id="discount" type="range" min="0" max="0.95" step="0.05">
        </label>
        <p class="hint muted">Quanto contano i punti futuri. Con 0 l’auto pensa solo alla mossa che sta facendo.</p>
      </fieldset>
    </aside>

    <div class="stack graph">
      <section class="panel" aria-label="Circuito">
        <canvas id="track" class="quiet" role="img" aria-label="L’auto sul circuito"></canvas>
        <div class="explain" id="explain"></div>
        <div class="loop" id="loop"></div>
      </section>
      <section class="panel" id="detail" aria-label="Neurone selezionato"></section>
    </div>

    <div class="stack results">
      <section class="panel">
        <h2>La rete dell’auto</h2>
        <canvas id="graph" tabindex="0" role="img"
          aria-label="Rete dell’auto. Frecce per spostarsi fra i neuroni."></canvas>
        <p class="hint muted" id="brain-hint">A sinistra ciò che l’auto vede. A destra il voto che dà a ogni mossa. Quella cerchiata è la mossa scelta, finché non clicchi un altro neurone.</p>
      </section>
      <section class="panel">
        <dl class="stats" id="stats"></dl>
        <h2>Giri percorsi in ogni episode</h2>
        <div class="chart">
          <canvas id="loss" role="img" aria-label="Giri percorsi in ogni episode"></canvas>
          <div class="tooltip" id="loss-tooltip" hidden></div>
        </div>
        <div class="legend"><span><i class="key train"></i>Episode</span><span><i class="key test"></i>Media degli ultimi ${RECENT}</span></div>
      </section>
    </div>
  </main>`;

const built = {}; // circuiti già calcolati
let driver;
let recent; // giri degli ultimi tentativi
let record;
let playing = false;
let examNext = false;
let speedIndex = 2;
let owed = 0; // secondi simulati ancora da calcolare
let pauseEnd = 0;
let picked = null; // neurone cliccato; altrimenti si mostra la mossa scelta
let dirty = true;
let textTime = 0;

const speed = () => SPEEDS[speedIndex];
const shownNode = () => picked ?? { layer: 1, index: driver.move };
const chart = new LossChart($('loss'), $('loss-tooltip'), { train: 'Episode', test: 'Media' }, { step: 'episode', digits: 2 });
const graph = new NetworkGraph($('graph'), {
  onSelect(node) {
    picked = node;
    dirty = true;
  },
});

const currentTrack = () => (built[trackName] ??= createTrack(tracks[trackName].points));

function restart() {
  driver = new Driver(currentTrack(), settings, createRandom(randomSeed()));
  recent = [];
  record = 0;
  owed = 0;
  examNext = false;
  chart.reset();
}

// --- Simulazione ---

function finish() {
  const { laps, exam, episode } = driver;
  record = Math.max(record, laps);
  if (!exam) {
    recent = [...recent, laps].slice(-RECENT);
    chart.add({ step: episode, train: laps, test: recent.reduce((a, b) => a + b, 0) / recent.length });
  }
  pauseEnd = performance.now() + PAUSE / Math.max(1, speed());
}

function next() {
  driver.start({ exam: examNext });
  examNext = false;
}

function step() {
  driver.step();
  if (driver.finished) finish();
}

function advance(elapsed, now) {
  const hurry = speed() === Infinity;
  if (driver.finished) {
    if (now < pauseEnd) return;
    next();
  }
  owed = hurry ? Infinity : owed + (speed() * elapsed) / 1000;
  const deadline = performance.now() + FRAME_BUDGET;
  while (owed >= DT) {
    step();
    owed -= DT;
    if (driver.finished) {
      if (!hurry) {
        owed = 0;
        break;
      }
      next(); // alla massima velocità non ci si ferma a guardare
      owed = Infinity;
    }
    if (performance.now() > deadline) owed = 0; // rinuncia all'arretrato
  }
  dirty = true;
}

// Finisce la mossa in corso, poi si ferma sulla successiva.
function oneMove() {
  if (driver.finished) return next();
  const { moves } = driver;
  while (driver.moves === moves) step();
}

// --- Disegno ---

let previous = performance.now();
function frame(now) {
  const elapsed = Math.min(100, now - previous);
  previous = now;
  if (playing) advance(elapsed, now);

  if (dirty) {
    const { ctx, width } = prepareCanvas($('track'));
    const { track, race, car, agent } = driver;
    drawRace(ctx, width, { track, cars: race.cars, shown: car });
    agent.network.forward(driver.state); // la rete mostra la mossa in corso
    graph.draw({ network: agent.network, names: NAMES, selected: shownNode(), trace: null, progress: 1 });
    chart.draw();
    // I testi cambiano al massimo 10 volte al secondo.
    if (!playing || now - textTime > 100) {
      renderTexts();
      textTime = now;
      dirty = false;
    }
  }
  requestAnimationFrame(frame);
}

function renderTexts() {
  const { episode, exploration, laps, agent } = driver;
  const stats = {
    Episode: format(episode, 0),
    Exploration: `${format(exploration * 100, 0)}%`,
    'Strada, questa volta': `${format(laps, 2)} giri`,
    Record: `${format(Math.max(record, laps), 2)} giri`,
  };
  $('stats').innerHTML = Object.entries(stats).map(([label, value]) =>
    `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
  const [title, text] = explain();
  $('explain').innerHTML = `<b>${title}</b>${text}`;
  $('loop').innerHTML = renderLoop();
  renderNodeDetail($('detail'), { network: agent.network, selected: shownNode(), trace: null, names: NAMES });
}

function explain() {
  const { episode, exam, finished, race, car, score } = driver;
  const name = exam ? 'Prova' : `Episode ${episode}`;
  if (finished) {
    const total = `In tutto ha raccolto ${format(score, 1)} punti.`;
    if (race.time >= TIME_LIMIT && car.running) return [`${name}: tempo scaduto, senza mai uscire`, total];
    return [`${name}: finito`, `L’auto è uscita di pista o è rimasta ferma. ${total} ${exam ? '' : 'Si ricorda com’è andata e riprova.'}`];
  }
  if (exam) return ['Prova: solo le mosse che crede migliori', 'Niente mosse a caso. In questa corsa non impara: mostra soltanto quello che sa.'];
  if (settings.exploration === 'always') return [name, 'Fa solo mosse a caso, quindi guida male. Ma intanto la rete impara: premi «Fammi vedere cosa sai fare».'];
  if (settings.exploration === 'never') return [name, 'Sceglie sempre la mossa con il voto più alto, senza mai provare altro. Se i primi voti sono sbagliati, resta bloccata lì.'];
  if (episode <= 10) return [`${name}: non sa ancora nulla`, 'Prova mosse quasi a caso e guarda quanti punti portano. Uscire di pista è normale: serve a imparare.'];
  return [name, 'Quasi sempre sceglie la mossa con il voto più alto. Dopo ogni mossa confronta il voto con i punti arrivati davvero, e corregge i weight.'];
}

// Il giro che si ripete a ogni mossa: state, action, reward.
function renderLoop() {
  const { values, move, explored, reward, state, moves } = driver;
  const winner = Math.max(...values);
  const ahead = format(state[2] * 100, 0);
  const signed = (v) => `${v > 0 ? '+' : ''}${format(v)}`;
  return `
    <div><b>1. State ${learn('reinforcement', 'state')}</b><small>cosa vede</small>
      <p>Strada libera davanti: ${ahead}% di quella che riesce a vedere.</p></div>
    <div><b>2. Action ${learn('reinforcement/2', 'action e Q-value')}</b><small>cosa fa</small>
      <ul>${ACTIONS.map((name, i) => `<li class="${i === move ? 'chosen' : ''}"><span>${name}</span><span>${signed(values[i])}${values[i] === winner ? ' ★' : ''}</span></li>`).join('')}</ul>
      <p>${explored ? 'Scelta a caso, per provare.' : 'Ha scelto il voto più alto (★).'}</p></div>
    <div><b>3. Reward ${learn('reinforcement', 'reward')}</b><small>quanti punti ha preso</small>
      <p>${moves ? `Mossa precedente: <strong>${signed(reward)}</strong>` : 'Arriva alla fine della mossa.'}</p></div>`;
}

// --- Controlli ---

function renderControls() {
  $('play').textContent = playing ? 'Pausa' : 'Avvia';
  $('speed').value = speedIndex;
  $('speed-value').textContent = speed() === Infinity ? 'massima' : `${speed().toLocaleString('it-IT')}×`;
  $('penalty').value = settings.penalty;
  $('penalty-value').textContent = format(settings.penalty, 1);
  $('discount').value = settings.discount;
  $('discount-value').textContent = format(settings.discount);
  dirty = true;
}

function on(id, event, handler) {
  $(id).addEventListener(event, (e) => {
    handler(e.target);
    renderControls();
  });
}

on('play', 'click', () => {
  playing = !playing;
  owed = 0;
});
on('step', 'click', () => {
  playing = false;
  oneMove();
});
on('speed', 'input', (el) => {
  speedIndex = Number(el.value);
  owed = 0;
});
on('exam', 'click', () => {
  examNext = true;
  next();
  speedIndex = Math.min(speedIndex, SPEEDS.indexOf(1)); // a una velocità a cui si riesce a guardare
  owed = 0;
  playing = true;
});
on('restart', 'click', restart);
on('tracks', 'change', (el) => {
  trackName = el.value;
  driver.track = currentTrack();
  record = 0;
  next();
});
on('exploration', 'change', (el) => { settings.exploration = el.value; });
on('penalty', 'input', (el) => { settings.penalty = Number(el.value); });
on('discount', 'input', (el) => { settings.discount = Number(el.value); });

watchTheme(() => { dirty = true; });
const observer = new ResizeObserver(() => { dirty = true; });
document.querySelectorAll('canvas').forEach((canvas) => observer.observe(canvas));

restart();
renderControls();
requestAnimationFrame(frame);
