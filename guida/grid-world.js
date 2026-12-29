// Un robot su una scacchiera, che impara una tabella di voti: uno per ogni
// casella (state) e per ogni mossa (action). È il Q-learning senza rete neurale.
export const COLUMNS = 5;
export const ROWS = 4;
export const MOVES = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // su, destra, giù, sinistra
export const START = 3 * COLUMNS + 1;
export const PRIZES = { [COLUMNS]: 1, 4: 10, [3 * COLUMNS + 3]: -10 }; // casella: reward

const RATE = 0.5; // quanto si corregge un voto a ogni mossa
const MAX_MOVES = 60; // dopo, il tentativo finisce

export class GridWorld {
  constructor(random) {
    this.random = random;
    this.values = Array.from({ length: COLUMNS * ROWS }, () => [0, 0, 0, 0]);
    this.episodes = 0;
    this.restart();
  }

  restart() {
    this.cell = START;
    this.path = [START];
    this.score = 0;
    this.over = false;
  }

  // Contro il bordo il robot resta dov'è.
  neighbour(cell, action) {
    const [dx, dy] = MOVES[action];
    const x = (cell % COLUMNS) + dx;
    const y = Math.floor(cell / COLUMNS) + dy;
    return x < 0 || y < 0 || x >= COLUMNS || y >= ROWS ? cell : y * COLUMNS + x;
  }

  // La action con il voto più alto; a pari merito, una a caso.
  best(cell) {
    const top = Math.max(...this.values[cell]);
    const ties = [0, 1, 2, 3].filter((a) => this.values[cell][a] === top);
    return ties[Math.floor(this.random() * ties.length)];
  }

  choose(exploration) {
    return this.random() < exploration ? Math.floor(this.random() * 4) : this.best(this.cell);
  }

  // Muove il robot e corregge il voto della mossa appena fatta.
  move(action, discount) {
    const from = this.cell;
    const to = this.neighbour(from, action);
    const reward = PRIZES[to] ?? 0;
    this.over = to in PRIZES || this.path.length >= MAX_MOVES;
    const future = to in PRIZES ? 0 : discount * Math.max(...this.values[to]);
    this.values[from][action] += RATE * (reward + future - this.values[from][action]);
    this.cell = to;
    this.path.push(to);
    this.score += reward;
    if (this.over) this.episodes++;
  }

  run({ exploration, discount }) {
    this.restart();
    while (!this.over) this.move(this.choose(exploration), discount);
  }

  // Dove arriva scegliendo sempre il voto più alto: il premio, oppure 0 se si perde.
  get plan() {
    let cell = START;
    for (let moves = 1; moves <= COLUMNS * ROWS; moves++) {
      const values = this.values[cell];
      const top = Math.max(...values);
      if (top <= 0) return { prize: 0, moves };
      cell = this.neighbour(cell, values.indexOf(top));
      if (cell in PRIZES) return { prize: PRIZES[cell], moves };
    }
    return { prize: 0, moves: 0 };
  }
}
