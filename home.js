import { exercises, kinds, questions } from './exercises/list.js';

document.getElementById('exercises').innerHTML = exercises.map((exercise) => `
  <li><a href="exercises/${exercise.path}/index.html">
    <b>${exercise.title}</b><small>Apri</small>
    <p>${exercise.subtitle}</p>
    <ul class="tags">${Object.entries(questions).map(([key, question]) =>
      `<li class="${key}" title="${question}">${kinds[exercise[key]].name}</li>`).join('')}</ul>
  </a></li>`).join('');
