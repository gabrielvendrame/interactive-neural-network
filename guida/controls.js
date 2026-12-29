import { format } from '../viz/canvas.js';

export const $ = (id) => document.getElementById(id);

export const slider = (id, label, { min, max, step }) => `
  <label class="field"><span>${label} <output id="${id}-value"></output></span>
    <input id="${id}" type="range" min="${min}" max="${max}" step="${step}">
  </label>`;

export function showSlider(id, value, text = format(value)) {
  $(id).value = value;
  $(`${id}-value`).textContent = text;
}

export const onSlider = (id, handler) => $(id).addEventListener('input', (e) => handler(Number(e.target.value)));
export const onClick = (id, handler) => $(id).addEventListener('click', handler);

export function onChoice(name, handler) {
  $(name).addEventListener('change', (e) => handler(e.target.value));
}

export function showChoice(name, value) {
  for (const input of $(name).querySelectorAll('input')) input.checked = input.value === String(value);
}

export const stats = (values) => Object.entries(values).map(([label, value]) =>
  `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
