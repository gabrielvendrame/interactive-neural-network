import { theme } from '../../viz/canvas.js';
import { HALF, WIDTH } from './track.js';
import { SENSORS } from './race.js';

const CAR = { length: 18, width: 10 };

// Disegna la pista e le auto in coordinate del circuito.
export function drawRace(ctx, width, { track, cars, shown, champions }) {
  ctx.save();
  ctx.scale(width / WIDTH, width / WIDTH);
  drawTrack(ctx, track);
  champions?.forEach((car) => drawTrail(ctx, car));
  if (!champions && shown.running) drawSensors(ctx, shown);

  // Prima le ferme, poi le altre, per ultima quella seguita.
  const order = (car) => (car === shown ? 2 : Number(champions ? champions.includes(car) : car.running));
  for (const car of [...cars].sort((a, b) => order(a) - order(b))) {
    ctx.globalAlpha = order(car) ? 1 : 0.28;
    drawCar(ctx, car, champions ? champions.includes(car) : car.parent === null);
  }
  ctx.globalAlpha = 1;
  if (!champions) {
    ctx.strokeStyle = theme.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(shown.x, shown.y, 17, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

// Il tratto mentre lo si disegna, largo quanto la pista.
export function drawSketch(ctx, width, points) {
  ctx.save();
  ctx.scale(width / WIDTH, width / WIDTH);
  ctx.strokeStyle = ctx.fillStyle = theme.neutral;
  ctx.lineWidth = 2 * HALF;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y));
  ctx.stroke();
  if (points.length) {
    ctx.fillStyle = theme.muted;
    ctx.beginPath();
    ctx.arc(...points[0], 6, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.restore();
}

function drawTrack(ctx, { center, start }) {
  const path = new Path2D();
  center.forEach(([x, y], i) => path[i ? 'lineTo' : 'moveTo'](x, y));
  path.closePath();
  ctx.lineJoin = 'round';
  for (const [color, lineWidth] of [[theme.axis, 2 * HALF + 5], [theme.neutral, 2 * HALF]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.stroke(path);
  }
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  ctx.strokeStyle = ctx.fillStyle = theme.muted;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -HALF);
  ctx.lineTo(0, HALF);
  ctx.stroke();
  ctx.beginPath(); // freccia: verso di marcia
  ctx.moveTo(26, -7);
  ctx.lineTo(38, 0);
  ctx.lineTo(26, 7);
  ctx.fill();
  ctx.restore();
}

function drawTrail(ctx, { trail }) {
  ctx.strokeStyle = theme.test;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2;
  ctx.beginPath();
  trail.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y));
  ctx.stroke();
}

function drawSensors(ctx, { x, y, angle, rays }) {
  ctx.strokeStyle = ctx.fillStyle = theme.positive;
  ctx.lineWidth = 2;
  SENSORS.forEach((offset, i) => {
    const end = [x + Math.cos(angle + offset) * rays[i], y + Math.sin(angle + offset) * rays[i]];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(...end);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(...end, 4, 0, 2 * Math.PI);
    ctx.fill();
  });
}

function drawCar(ctx, { x, y, angle }, highlighted) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = highlighted ? theme.test : theme.ink;
  ctx.strokeStyle = theme.surface;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, [2, 5, 5, 2]);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
