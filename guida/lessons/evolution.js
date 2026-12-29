import { nextGeneration } from '../../core/evolution.js';
import { Network } from '../../core/network.js';
import { createRandom, gaussian, randomSeed } from '../../core/random.js';
import { format, prepareCanvas, theme } from '../../viz/canvas.js';
import { $, onClick, onSlider, showSlider, slider, stats } from '../controls.js';

const SIZE = 24;
const SURVIVORS = 4;
const TARGET = [0.7, 0.6];
const RANGE = 1.1;

// Ogni rete ha solo due weight, così si può disegnare come un punto sul piano.
const place = ({ layers: [{ W, b }] }) => [W[0], b[0]];

// Fitness da 0 a 100: quanto il punto è vicino alla stella.
export function fitness(network) {
  const [x, y] = place(network);
  return Math.max(0, 100 - 50 * Math.hypot(x - TARGET[0], y - TARGET[1]));
}

export function createPopulation(random) {
  return Array.from({ length: SIZE }, () => {
    const network = new Network({ sizes: [1, 1], loss: 'huber', random });
    const [layer] = network.layers;
    layer.W[0] = -0.6 + gaussian(random) * 0.2;
    layer.b[0] = -0.5 + gaussian(random) * 0.2;
    return { network, parent: undefined };
  });
}

export function evolve(population, mutation, random) {
  const ranked = population.map(({ network }) => network).sort((a, b) => fitness(b) - fitness(a));
  return nextGeneration(ranked, { survivors: SURVIVORS, mutation, random });
}

export default {
  id: 'evolution',
  title: 'Neuroevolution',
  stage: `
    <canvas id="plane" class="square clickable field-size" role="img" aria-label="Le reti come punti, con la stella da raggiungere"></canvas>
    <div class="legend">
      <span>★ Obiettivo</span>
      <span><i class="key survivor"></i>Sopravvissuta, rimasta uguale</span>
      <span><i class="key child"></i>Copia un po’ cambiata</span>
    </div>
    <dl class="stats three" id="stats"></dl>
    <div class="row">
      ${slider('mutation', 'Mutation: quanto cambiano le copie', { min: 0, max: 0.5, step: 0.02 })}
      <div class="actions">
        <button id="next" class="primary">Nuova generation</button>
        <button id="again">Ricomincia</button>
      </div>
    </div>`,

  setup() {
    let random;
    const lab = {
      set(mutation) {
        lab.mutation = mutation;
        restart();
      },
      get top() { return Math.max(...lab.population.map(({ network }) => fitness(network))); },
      draw() {
        showSlider('mutation', lab.mutation);
        const { ctx, width } = prepareCanvas($('plane'));
        const X = (x) => ((x / RANGE + 1) / 2) * width;
        const Y = (y) => ((1 - y / RANGE) / 2) * width;
        ctx.fillStyle = theme.neutral;
        ctx.globalAlpha = 0.5;
        for (const r of [0.3, 0.7, 1.2]) disc(ctx, X(TARGET[0]), Y(TARGET[1]), (r / RANGE / 2) * width);
        ctx.globalAlpha = 1;
        ctx.fillStyle = theme.error;
        ctx.font = '26px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★', X(TARGET[0]), Y(TARGET[1]));
        ctx.lineWidth = 1;
        for (const { network, parent } of lab.population) {
          if (!parent) continue;
          const [from, to] = [place(parent), place(network)];
          ctx.strokeStyle = theme.axis;
          ctx.beginPath();
          ctx.moveTo(X(from[0]), Y(from[1]));
          ctx.lineTo(X(to[0]), Y(to[1]));
          ctx.stroke();
        }
        for (const { network, parent } of lab.population) {
          const [x, y] = place(network);
          ctx.fillStyle = parent === null ? theme.test : theme.ink;
          disc(ctx, X(x), Y(y), 5);
        }
        if (lab.picked) {
          const [x, y] = place(lab.picked);
          ctx.strokeStyle = theme.ink;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(X(x), Y(y), 11, 0, 2 * Math.PI);
          ctx.stroke();
        }
        $('stats').innerHTML = stats({
          Generation: lab.generation,
          'Fitness migliore': format(lab.top, 0),
          'Fitness scelta': lab.picked ? format(fitness(lab.picked), 0) : '–',
        });
      },
    };
    function restart() {
      random = createRandom(randomSeed());
      lab.population = createPopulation(random);
      lab.generation = 1;
      lab.first = lab.top;
      lab.picked = null;
    }
    $('plane').addEventListener('click', ({ offsetX, offsetY, target }) => {
      const at = [((offsetX / target.clientWidth) * 2 - 1) * RANGE, (1 - (offsetY / target.clientHeight) * 2) * RANGE];
      const reach = ({ network }) => Math.hypot(place(network)[0] - at[0], place(network)[1] - at[1]);
      lab.picked = lab.population.reduce((a, b) => (reach(b) < reach(a) ? b : a)).network;
    });
    onSlider('mutation', (v) => { lab.mutation = v; });
    onClick('next', () => {
      lab.population = evolve(lab.population, lab.mutation, random);
      lab.generation++;
      lab.picked = null;
    });
    onClick('again', restart);
    lab.set(0.12);
    return lab;
  },

  beats: [
    {
      title: 'E se nessuno sa la risposta giusta?',
      text: `<p>Finora la rete aveva un maestro: per ogni esempio c’era la risposta giusta. Si chiama <b>supervised learning</b>.</p>
        <p>Ma quanto deve sterzare un’auto in questo istante? Nessuno lo sa di preciso. Si può solo dire, alla fine, se è andata bene. Quel punteggio è la <b>fitness</b>.</p>
        <p>Qui ogni punto è una rete, e tutte insieme sono la <b>population</b>. Più una rete è vicina alla stella, più la sua fitness è alta.</p>`,
      start: (lab) => lab.set(0.12),
      task: 'Clicca la rete con la fitness più alta.',
      done: ({ picked, top }) => Boolean(picked) && fitness(picked) === top,
      after: 'Le reti non vedono la stella e non sanno dove andare. Ricevono soltanto il punteggio.',
    },
    {
      title: 'Le migliori fanno le copie',
      text: `<p>Si tengono le 4 reti con la fitness più alta: è la <b>selection</b>. Le altre 20 vengono sostituite da copie di quelle 4, con piccoli cambiamenti a caso.</p>
        <p>Ogni giro è una <b>generation</b>. È l’idea dell’evoluzione in natura.</p>`,
      start: (lab) => lab.set(0.12),
      task: 'Crea nuove generation finché la fitness migliore supera 95.',
      done: ({ top }) => top > 95,
      after: 'Il gruppo è arrivato alla stella senza che nessuno indicasse la strada. Ogni linea unisce una copia alla rete da cui è nata.',
    },
    {
      title: 'Mutation: il caso che aiuta',
      text: `<p>I piccoli cambiamenti a caso si chiamano <b>mutation</b>. Quasi tutti peggiorano la rete, qualcuno la migliora: la selection tiene quelli.</p>`,
      start: (lab) => lab.set(0.12),
      task: 'Porta la mutation a 0 e crea almeno 3 generation.',
      done: ({ mutation, generation, top, first }) => mutation === 0 && generation >= 4 && top === first,
      after: 'Le copie sono identiche alle migliori, quindi tutto resta fermo. Senza cambiamenti non si scopre niente di nuovo. Prova anche 0,5: si muovono molto, ma con poca precisione.',
    },
    {
      title: 'Dalla stella alla pista',
      text: `<p>Nell’esercizio delle auto succede la stessa cosa. Ogni rete ha molti più weight, e la fitness è la strada percorsa.</p>
        <p>Attenzione: nessuna auto impara mentre guida. I suoi weight restano uguali per tutta la gara. Migliora il gruppo, da una generation all’altra.</p>
        <p><a href="../exercises/circuito/index.html">Apri «Auto in gara»</a></p>`,
      start: (lab) => lab.set(0.12),
    },
  ],
};

function disc(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fill();
}
