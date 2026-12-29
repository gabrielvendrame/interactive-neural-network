import { Agent } from '../../core/q-learning.js';
import { INPUTS, Race } from '../circuito/race.js';

// Le tre mosse possibili, come [sterzo, pedale] da 0 a 1. Il gas è fisso.
const GAS = 0.8;
const MOVES = [[0, GAS], [0.5, GAS], [1, GAS]];
export const ACTIONS = ['sinistra', 'dritto', 'destra'];

const HOLD = 6; // passi della simulazione fra due mosse: un decimo di secondo
const UPDATES = 4; // update della rete per ogni mossa
const LEARNING_RATE = 0.05;
export const ROAD = 100; // pixel di strada che valgono un punto
const FIRST_EPISODES = 40; // tentativi in cui l'exploration cala
const LEAST = 0.05;

// Un'auto sola che guida, sbaglia, ricorda e corregge la sua rete.
//   exploration: 'auto' (cala da sola), 'never' o 'always'
export class Driver {
  constructor(track, settings, random) {
    Object.assign(this, { track, settings });
    this.agent = new Agent({ sizes: [INPUTS.length, 16, ACTIONS.length], activation: 'relu', random });
    this.episode = 0;
    this.start();
  }

  // exam: una corsa per vedere cosa sa fare, senza exploration e senza imparare.
  start({ exam = false } = {}) {
    if (!exam) this.episode++;
    this.exam = exam;
    this.move = 1;
    const wheel = { forward: () => MOVES[this.move] };
    this.race = new Race(this.track, [{ network: wheel, parent: null }]);
    [this.car] = this.race.cars;
    this.score = 0;
    this.moves = 0;
    this.choose();
  }

  get exploration() {
    if (this.exam || this.settings.exploration === 'never') return 0;
    if (this.settings.exploration === 'always') return 1;
    return Math.max(LEAST, 1 - (this.episode - 1) / FIRST_EPISODES);
  }

  get finished() {
    return this.race.finished;
  }

  get laps() {
    return this.car.distance / this.track.length;
  }

  // Guarda lo state e sceglie la prossima action.
  choose() {
    this.race.sense(this.car);
    this.state = Float64Array.from(this.car.inputs);
    const { action, explored } = this.agent.act(this.state, this.exploration);
    this.values = Array.from(this.agent.network.output); // i voti dati alle tre mosse
    this.move = action;
    this.explored = explored;
    this.from = this.car.along;
    this.held = 0;
  }

  // Un passo della simulazione. A mossa finita arriva il reward e la rete impara.
  step() {
    this.race.step();
    if (++this.held < HOLD && !this.finished) return;

    const crashed = !this.car.running;
    const { penalty, discount } = this.settings;
    this.reward = (this.car.along - this.from) / ROAD - (crashed ? penalty : 0);
    this.score += this.reward;
    this.moves++;
    const { state, move: action, reward } = this;
    if (!this.finished) this.choose();
    if (this.exam) return;
    this.agent.remember({ state, action, reward, next: crashed ? null : Float64Array.from(this.car.inputs) });
    for (let i = 0; i < UPDATES; i++) this.agent.learn({ learningRate: LEARNING_RATE, discount });
  }
}
