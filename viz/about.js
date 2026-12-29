import { exerciseAt, kinds, questions } from '../exercises/list.js';

const lessonUrl = (lesson) => `../../guida/index.html#${lesson}`;
const LESSONS = { task: 'types', supervised: 'types/3', evolution: 'evolution', reinforcement: 'reinforcement', cnn: 'types/2', dense: 'layer/2' };

// Chi chiude la scheda di un esercizio la ritrova chiusa.
const storageKey = (path) => `scheda-${path}`;
function isClosed(path) {
  try {
    return localStorage.getItem(storageKey(path)) === 'chiusa';
  } catch {
    return false;
  }
}
function rememberState({ target }) {
  if (!target.classList.contains('about')) return;
  try {
    localStorage.setItem(storageKey(target.dataset.path), target.open ? 'aperta' : 'chiusa');
  } catch { /* senza memoria la scheda resta aperta */ }
}

export const header = (path) => {
  const { title, subtitle } = exerciseAt(path);
  return `
    <header class="top">
      <h1>${title}</h1>
      <p class="muted">${subtitle}</p>
      <nav><a href="../../guida/index.html">Tour guidato</a><a href="../../index.html">Tutti gli esercizi</a></nav>
    </header>`;
};

// Scheda che spiega l'esercizio: cosa succede, le tre etichette, i concetti e cosa provare.
export function about(path) {
  document.addEventListener('toggle', rememberState, true);
  const exercise = exerciseAt(path);
  const { story, concepts, steps } = exercise;
  return `
    <details class="about" data-path="${path}" ${isClosed(path) ? '' : 'open'}>
      <summary>Cosa impari qui</summary>
      <p class="story">${story}</p>
      <dl class="kinds">${Object.entries(questions).map(([key, question]) => {
        const { name, text } = kinds[exercise[key]];
        const lesson = LESSONS[exercise[key]] ?? LESSONS[key];
        return `<div><dt>${question}</dt><dd><a href="${lessonUrl(lesson)}" target="_blank" rel="noopener">${name}</a><p>${text}</p></dd></div>`;
      }).join('')}</dl>
      <div class="about-columns">
        <div>
          <h2>Le parole da conoscere</h2>
          <dl class="concepts">${concepts.map(([name, text, lesson]) => `<div>
            <dt>${lesson ? `<a href="${lessonUrl(lesson)}" target="_blank" rel="noopener">${name}</a>` : name}</dt><dd>${text}</dd></div>`).join('')}</dl>
        </div>
        <div>
          <h2>Prova così</h2>
          <ol>${steps.map((step) => `<li>${step}</li>`).join('')}</ol>
        </div>
      </div>
    </details>`;
}
