import { createRandom, randomSeed } from '../../core/random.js';
import { format, prepareCanvas, rgb, signedColor, theme } from '../../viz/canvas.js';
import { $, onClick, onSlider, showSlider, slider, stats } from '../controls.js';
import { COLUMNS, GridWorld, PRIZES, ROWS } from '../grid-world.js';

const PACE = 180; // ms fra due mosse
const MANY = 100;
const ARROWS = ['↑', '→', '↓', '←'];
const NAMES = ['su', 'destra', 'giù', 'sinistra'];
const DISCOUNT = 0.9;

export default {
  id: 'reinforcement',
  title: 'Reinforcement learning',
  stage: `
    <canvas id="world" class="world" role="img" aria-label="Il mondo del robot, a caselle"></canvas>
    <p class="formula" id="formula"></p>
    <div id="manual" class="actions">
      ${ARROWS.map((arrow, i) => `<button data-move="${i}" aria-label="Muovi ${NAMES[i]}">${arrow}</button>`).join('')}
    </div>
    <div id="alone">
      <div class="row">
        ${slider('exploration', 'Exploration: mosse a caso', { min: 0, max: 1, step: 0.1 })}
        ${slider('discount', 'Discount: quanto conta il futuro', { min: 0, max: 0.9, step: 0.1 })}
      </div>
      <div class="actions">
        <button id="one">Un episode</button>
        <button id="many" class="primary">${MANY} episode</button>
        <button id="again">Dimentica tutto</button>
      </div>
      <dl class="stats three" id="stats"></dl>
    </div>`,

  setup() {
    let world;
    let wait = 0;
    const lab = {
      // trained: episode già fatti all'inizio della tappa.
      set({ manual = false, exploration = 0.5, discount = DISCOUNT, trained = 0 }) {
        Object.assign(lab, { manual, exploration, discount });
        $('manual').hidden = !manual;
        $('alone').hidden = manual;
        // Si ripete finché il robot conosce davvero la strada lunga, se la tappa parte da lì.
        do {
          forget();
          for (let i = 0; i < trained; i++) world.run({ exploration: 1, discount });
        } while (trained && world.plan.prize !== 10);
        lab.before = world.episodes;
        world.restart();
      },
      get plan() { return world.plan; },
      get episodes() { return world.episodes - lab.before; },
      get score() { return world.score; },
      tick(elapsed) {
        if (!lab.walking) return false;
        wait -= elapsed;
        if (wait > 0) return false;
        wait = PACE;
        world.move(world.choose(lab.exploration), lab.discount);
        if (world.over) lab.walking = false;
        return true;
      },
      draw() {
        showSlider('exploration', lab.exploration, `${format(lab.exploration * 100, 0)}%`);
        showSlider('discount', lab.discount, format(lab.discount, 1));
        drawWorld($('world'), world, !lab.manual);
        const { prize } = lab.plan;
        $('formula').innerHTML = lab.manual
          ? `Mosse: ${world.path.length - 1} · Reward raccolto: <b>${world.score > 0 ? '+' : ''}${world.score}</b>${world.over ? ' · Fine dell’episode: premi una freccia per ripartire' : ''}`
          : `Se scegliesse sempre il voto più alto: <b>${{ 1: 'premio piccolo (+1)', 10: 'premio grande (+10)' }[prize] ?? 'non sa ancora dove andare'}</b>`;
        $('stats').innerHTML = stats({
          Episode: format(world.episodes, 0),
          'Ultimo punteggio': world.over ? world.score : '–',
          'Mosse a caso': `${format(lab.exploration * 100, 0)}%`,
        });
        $('one').disabled = $('many').disabled = lab.walking;
      },
    };
    function forget() {
      world = new GridWorld(createRandom(randomSeed()));
      lab.before = 0;
      lab.walking = false;
    }
    $('manual').addEventListener('click', ({ target: { dataset } }) => {
      if (!dataset.move) return;
      if (world.over) world.restart();
      else world.move(Number(dataset.move), lab.discount);
    });
    onSlider('exploration', (v) => { lab.exploration = v; });
    onSlider('discount', (v) => { lab.discount = v; });
    onClick('one', () => {
      world.restart();
      lab.walking = true;
      wait = PACE;
    });
    onClick('many', () => {
      for (let i = 0; i < MANY; i++) world.run(lab);
    });
    onClick('again', forget);
    lab.set({ manual: true });
    return lab;
  },

  beats: [
    {
      title: 'Provare, e vedere cosa succede',
      text: `<p>Il <b>reinforcement learning</b> somiglia a insegnare un gioco a un cane: niente spiegazioni, solo un biscotto quando fa bene.</p>
        <ul>
          <li><b>State</b>: la situazione in cui sei. Qui, la casella del robot.</li>
          <li><b>Action</b>: quello che puoi fare. Qui, quattro mosse.</li>
          <li><b>Reward</b>: i punti che ricevi. Due caselle ne danno, quella rossa ne toglie.</li>
        </ul>`,
      start: (lab) => lab.set({ manual: true }),
      task: 'Guida tu il robot fino al premio da 10 punti.',
      done: ({ manual, score }) => manual && score === 10,
      after: 'Tu vedevi tutta la scacchiera. Il robot invece non sa dove sono i premi: li scopre solo passandoci sopra.',
    },
    {
      title: 'Un voto a ogni mossa',
      text: `<p>Il robot tiene un quaderno. Per ogni casella e ogni mossa scrive un voto, il <b>Q-value</b>: quanti punti pensa di raccogliere da lì in poi.</p>
        <p>Dopo ogni mossa confronta il voto con ciò che è successo e lo corregge. Un tentativo intero si chiama <b>episode</b>. Le frecce mostrano la mossa con il voto più alto: è la sua <b>policy</b>, cioè il suo modo di comportarsi.</p>`,
      start: (lab) => lab.set({ exploration: 1 }),
      task: 'Guarda un episode, poi fanne tanti, finché il robot sa arrivare al premio grande.',
      done: ({ plan, episodes }) => episodes > 0 && plan.prize === 10,
      after: 'I voti si sono riempiti all’indietro, partendo dal premio: prima le caselle vicine, poi quelle lontane. Il colore più blu vale di più.',
    },
    {
      title: 'Exploration: il coraggio di provare',
      text: `<p>Se il robot fa sempre ciò che crede migliore, usa quello che sa: è l’<b>exploitation</b>. Se ogni tanto prova a caso, può scoprire di meglio: è l’<b>exploration</b>.</p>
        <p>È come al ristorante: prendi sempre la pizza, o assaggi un piatto nuovo?</p>`,
      start: (lab) => lab.set({ exploration: 0 }),
      task: 'Con exploration a 0 fai 100 episode: quasi sempre si accontenta del premio piccolo. Poi alzala e fagli trovare quello grande.',
      done: ({ plan, exploration, episodes }) => exploration > 0 && episodes > 0 && plan.prize === 10,
      after: 'Senza exploration il primo premio trovato diventa un’abitudine. Per questo l’auto dell’esercizio all’inizio prova tutto a caso, poi sempre meno.',
    },
    {
      title: 'Discount: adesso o dopo?',
      text: `<p>Meglio 1 punto fra tre mosse o 10 fra sei? Lo decide il <b>discount</b>: a ogni mossa di attesa il premio viene moltiplicato per quel numero.</p>
        <p>Con 0,9 il futuro conta quasi come il presente. Con 0 conta solo la prossima mossa.</p>`,
      start: (lab) => lab.set({ exploration: 1, trained: 200 }),
      task: 'Il robot sceglie il premio grande. Abbassa il discount e fai altri episode, finché preferisce quello piccolo e vicino.',
      done: ({ plan, discount }) => discount < DISCOUNT && plan.prize === 1,
      after: 'È diventato impaziente. Un’auto così impaziente non si prepara alla curva: se ne accorge quando è troppo tardi.',
    },
    {
      title: 'Dal quaderno alla rete',
      text: `<p>Qui le caselle sono 20 e un quaderno basta. Su una pista le situazioni possibili sono infinite: nessun quaderno è abbastanza grande.</p>
        <p>Allora i voti li dà una <b>rete neurale</b>. Riceve lo state e risponde con un Q-value per ogni action, e se una situazione è nuova tira a indovinare da quelle simili. Si chiama <b>Deep Q-network</b> (DQN).</p>
        <p>I weight si correggono come sempre: loss, backpropagation, gradient descent. Al posto della risposta giusta ci sono i punti arrivati davvero, più il voto della situazione dopo.</p>
        <p><a href="../exercises/rinforzo/index.html">Apri «Un’auto che impara provando»</a></p>`,
      start: (lab) => lab.set({ exploration: 1, trained: 200 }),
    },
  ],
};

function drawWorld(canvas, world, showValues) {
  canvas.style.aspectRatio = `${COLUMNS} / ${ROWS}`;
  const { ctx, width } = prepareCanvas(canvas);
  const cell = width / COLUMNS;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let k = 0; k < COLUMNS * ROWS; k++) {
    const [x, y] = [(k % COLUMNS) * cell, Math.floor(k / COLUMNS) * cell];
    const prize = PRIZES[k];
    const values = world.values[k];
    const top = Math.max(...values);
    const strength = prize ? Math.sign(prize) * (Math.abs(prize) === 1 ? 0.35 : 1) : showValues ? top / 14 : 0;
    ctx.fillStyle = rgb(signedColor(strength));
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, cell - 4, cell - 4, 6);
    ctx.fill();
    ctx.fillStyle = Math.abs(strength) > 0.5 ? '#ffffff' : theme.ink;
    if (prize) {
      ctx.font = `600 ${cell * 0.28}px system-ui, sans-serif`;
      ctx.fillText(`${prize > 0 ? '+' : '−'}${Math.abs(prize)}`, x + cell / 2, y + cell / 2);
    } else if (showValues && top > 0) {
      ctx.font = `${cell * 0.3}px system-ui, sans-serif`;
      ctx.fillText(ARROWS[values.indexOf(top)], x + cell / 2, y + cell * 0.36);
      ctx.font = `${Math.max(10, cell * 0.17)}px system-ui, sans-serif`;
      ctx.fillText(format(top, 1), x + cell / 2, y + cell * 0.78);
    }
  }
  // Strada fatta e robot.
  const centre = (k) => [((k % COLUMNS) + 0.5) * cell, (Math.floor(k / COLUMNS) + 0.5) * cell];
  const [rx, ry] = centre(world.cell);
  ctx.strokeStyle = theme.error;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(rx, ry, cell * 0.4, 0, 2 * Math.PI);
  ctx.stroke();
}
