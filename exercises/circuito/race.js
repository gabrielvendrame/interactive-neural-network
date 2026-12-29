export const DT = 1 / 60; // secondi simulati a ogni passo
export const TIME_LIMIT = 30; // durata massima di una generazione
const PATIENCE = 2; // secondi concessi senza avanzare
const TRAIL_EVERY = 6; // passi fra due punti della scia

const ACCELERATION = 260;
const BRAKING = 420;
const DRAG = 0.75;
const MAX_TURN = 3.4; // radianti al secondo
const GRIP = 700; // più si va forte, meno si riesce a curvare
const TOP_SPEED = ACCELERATION / DRAG;

export const RANGE = 260; // portata dei sensori
export const SENSORS = [-75, -35, 0, 35, 75].map((degrees) => (degrees * Math.PI) / 180);
export const INPUTS = ['sinistra', 'avanti sin.', 'avanti', 'avanti des.', 'destra', 'velocità'];
export const OUTPUTS = ['sterzo', 'pedale'];

// Tutte le auto partono insieme dallo stesso punto e non si toccano.
export class Race {
  constructor(track, brains) {
    this.track = track;
    this.time = 0;
    this.steps = 0;
    this.cars = brains.map((brain) => ({
      ...brain,
      ...track.start,
      speed: 0,
      along: 0, // strada percorsa finora, diminuisce tornando indietro
      distance: 0, // punto più lontano raggiunto: è il punteggio
      position: track.position(track.start.x, track.start.y),
      lastProgress: 0,
      lapStart: 0,
      bestLap: null,
      running: true,
      trail: [],
      rays: SENSORS.map(() => 0),
      inputs: new Float64Array(INPUTS.length),
    }));
    for (const car of this.cars) {
      this.sense(car);
      car.network.forward(car.inputs);
    }
  }

  get finished() {
    return this.time >= TIME_LIMIT || !this.cars.some((car) => car.running);
  }

  get ranking() {
    return [...this.cars].sort((a, b) => b.distance - a.distance);
  }

  step() {
    this.time += DT;
    const mark = this.steps++ % TRAIL_EVERY === 0;
    for (const car of this.cars) {
      if (!car.running) continue;
      if (mark) car.trail.push([car.x, car.y]);
      this.drive(car);
    }
  }

  // Avanza lungo ogni raggio finché trova il bordo.
  sense(car) {
    SENSORS.forEach((offset, i) => {
      const [dx, dy] = [Math.cos(car.angle + offset), Math.sin(car.angle + offset)];
      let reach = 0;
      while (reach < RANGE) {
        const room = this.track.room(car.x + dx * reach, car.y + dy * reach);
        if (room <= 0) break;
        reach += Math.max(3, room);
      }
      car.rays[i] = Math.min(RANGE, reach);
      car.inputs[i] = car.rays[i] / RANGE;
    });
    car.inputs[SENSORS.length] = car.speed / TOP_SPEED;
  }

  drive(car) {
    this.sense(car);
    const [steer, pedal] = car.network.forward(car.inputs).map((v) => 2 * v - 1);
    const push = pedal > 0 ? pedal * ACCELERATION : pedal * BRAKING;
    car.speed = Math.max(0, car.speed + (push - DRAG * car.speed) * DT);
    car.angle += steer * Math.min(MAX_TURN, GRIP / Math.max(1, car.speed)) * Math.min(1, car.speed / 40) * DT;
    car.x += Math.cos(car.angle) * car.speed * DT;
    car.y += Math.sin(car.angle) * car.speed * DT;

    if (this.track.room(car.x, car.y) <= 0) {
      car.running = false;
      return;
    }
    this.measure(car);
    if (this.time - car.lastProgress > PATIENCE) car.running = false;
  }

  measure(car) {
    const { length } = this.track;
    const position = this.track.position(car.x, car.y);
    let moved = position - car.position;
    if (moved < -length / 2) moved += length; // ha passato il traguardo
    if (moved > length / 2) moved -= length;
    car.position = position;
    car.along += moved;
    if (car.along <= car.distance) return;

    if (Math.floor(car.along / length) > Math.floor(car.distance / length)) {
      const lap = this.time - car.lapStart;
      car.bestLap = Math.min(car.bestLap ?? Infinity, lap);
      car.lapStart = this.time;
    }
    car.distance = car.along;
    car.lastProgress = this.time;
  }
}
