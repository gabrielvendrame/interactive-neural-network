import { watchTheme } from '../viz/canvas.js';
import { $ } from './controls.js';
import { lessons } from './lessons.js';

// Il tour: ogni lezione ha un esperimento (stage) e alcune tappe (beats).
//   setup()  collega i controlli e restituisce il lab, con draw() e tick(ms) facoltativo
//   beats    { title, text, start(lab), task, done(lab), after }
const STORAGE = 'guida-prove';

document.body.innerHTML = `
  <header class="top">
    <h1>Tour guidato</h1>
    <p class="muted">Una rete neurale, un pezzo alla volta.</p>
    <a href="../index.html">Tutti gli esercizi</a>
  </header>
  <main class="tour">
    <nav aria-label="Lezioni"><ol id="lessons"></ol></nav>
    <section class="card" id="card" aria-live="polite"></section>
    <section class="panel" id="stage" aria-label="Esperimento"></section>
  </main>`;

const passed = new Set(readPassed()); // prove superate, anche nelle visite precedenti
let lesson;
let beat;
let lab;
let done; // prova superata in questa visita?
let dirty = true;

// L'indirizzo è #lezione/tappa, con le tappe contate da 1.
function readHash() {
  const [id, number] = location.hash.slice(1).split('/');
  const next = lessons.find((l) => l.id === id) ?? lessons[0];
  const last = next.beats.length - 1;
  return { next, index: Math.max(0, Math.min(last, (Number(number) || 1) - 1)) };
}

function open() {
  const { next, index } = readHash();
  if (next !== lesson) {
    lesson = next;
    $('stage').innerHTML = lesson.stage;
    lab = lesson.setup();
    document.title = `${lesson.title} · Tour guidato`;
    observer.disconnect();
    document.querySelectorAll('#stage canvas').forEach((canvas) => observer.observe(canvas));
  }
  beat = index;
  done = false;
  lesson.beats[beat].start?.(lab);
  dirty = true;
  renderCard();
  renderNav();
}

const address = (l, index) => `#${l.id}/${index + 1}`;

// Tappa precedente o successiva, passando da una lezione all'altra.
function neighbour(direction) {
  const index = beat + direction;
  if (lesson.beats[index]) return address(lesson, index);
  const other = lessons[lessons.indexOf(lesson) + direction];
  return other && address(other, direction > 0 ? 0 : other.beats.length - 1);
}

function renderCard() {
  const { title, text, task, after } = lesson.beats[beat];
  const [back, next] = [neighbour(-1), neighbour(1)];
  const waiting = task && !done;
  $('card').innerHTML = `
    <p class="muted">${lesson.title} · ${beat + 1} di ${lesson.beats.length}</p>
    <h2>${title}</h2>
    ${text}
    ${task ? `<div class="task ${done ? 'done' : ''}">
      <b>${done ? '✓ Fatto' : 'Prova tu'}</b><p>${done ? after : task}</p>
    </div>` : ''}
    <div class="steps">
      ${back ? `<a class="button" href="${back}">Indietro</a>` : ''}
      ${next ? `<a class="button ${waiting ? '' : 'primary'}" href="${next}">${waiting ? 'Salta' : 'Avanti'}</a>` : ''}
    </div>`;
}

function renderNav() {
  $('lessons').innerHTML = lessons.map((l) => {
    const tasks = l.beats.flatMap((b, i) => (b.task ? [address(l, i)] : []));
    const count = tasks.filter((key) => passed.has(key)).length;
    const mark = count === tasks.length ? '✓' : `${count}/${tasks.length}`;
    return `<li><a href="${address(l, 0)}" ${l === lesson ? 'aria-current="page"' : ''}>
      <span>${l.title}</span>${tasks.length ? `<small>${mark}</small>` : ''}</a></li>`;
  }).join('');
}

function checkTask() {
  const current = lesson.beats[beat];
  if (done || !current.task || !current.done(lab)) return;
  done = true;
  passed.add(address(lesson, beat));
  try {
    localStorage.setItem(STORAGE, JSON.stringify([...passed]));
  } catch { /* senza memoria il tour funziona lo stesso */ }
  renderCard();
  renderNav();
}

function readPassed() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE)) ?? [];
  } catch {
    return [];
  }
}

let previous = performance.now();
function frame(now) {
  const elapsed = Math.min(100, now - previous);
  previous = now;
  if (lab.tick?.(elapsed)) dirty = true;
  if (dirty) {
    dirty = false;
    lab.draw();
    checkTask();
  }
  requestAnimationFrame(frame);
}

const observer = new ResizeObserver(() => { dirty = true; });
for (const event of ['input', 'change', 'click', 'keydown']) {
  $('stage').addEventListener(event, () => { dirty = true; });
}
watchTheme(() => { dirty = true; });
addEventListener('hashchange', open);
open();
requestAnimationFrame(frame);
