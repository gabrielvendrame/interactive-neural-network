import { Network } from './network.js';

const MEMORY = 20000; // esperienze ricordate
const BATCH = 32;
const SYNC = 500; // update fra due copie della rete di riferimento

// Q-learning: la rete riceve lo state e dà un voto (Q-value) a ogni action,
// cioè quanti punti prevede di raccogliere da lì in poi scegliendola.
export class Agent {
  constructor({ sizes, activation, random }) {
    this.random = random;
    this.network = new Network({ sizes, activation, loss: 'huber', random });
    this.reference = this.network.clone(); // copia ferma, per avere obiettivi stabili
    this.actions = sizes.at(-1);
    this.memory = [];
    this.stored = 0;
    this.updates = 0;
  }

  // Con probabilità exploration prova una action a caso, altrimenti la migliore.
  act(state, exploration) {
    const values = this.network.forward(state);
    if (this.random() < exploration) {
      return { action: Math.floor(this.random() * this.actions), explored: true };
    }
    return { action: best(values), explored: false };
  }

  // next è lo state successivo, null se la corsa è finita con un'uscita di pista.
  remember(experience) {
    this.memory[this.stored++ % MEMORY] = experience;
  }

  // Un update su esperienze pescate a caso dalla memoria.
  learn({ learningRate, discount }) {
    if (this.memory.length < BATCH * 4) return;
    const samples = Array.from({ length: BATCH }, () => {
      const { state, action, reward, next } = this.memory[Math.floor(this.random() * this.memory.length)];
      const y = new Array(this.actions).fill(NaN); // si sa com'è andata solo l'action scelta
      y[action] = reward + (next ? discount * this.future(next) : 0);
      return { x: state, y };
    });
    this.network.trainBatch(samples, learningRate);
    if (++this.updates % SYNC === 0) this.reference = this.network.clone();
  }

  // Voto della action che la rete sceglierebbe, dato però dalla copia ferma:
  // così un voto troppo ottimista non si alimenta da solo.
  future(state) {
    const action = best(this.network.forward(state));
    return this.reference.forward(state)[action];
  }
}

export const best = (values) => values.indexOf(Math.max(...values));
