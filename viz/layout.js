import { about, header } from './about.js';

// Gruppo di scelte alternative. options: { valore: etichetta }.
export const segmented = (name, label, options, selected) => `
  <div id="${name}" class="segmented" role="radiogroup" aria-label="${label}">
    ${Object.entries(options).map(([value, text]) => `<label>
      <input type="radio" name="${name}" value="${value}" ${value === selected ? 'checked' : ''}><span>${text}</span>
    </label>`).join('')}
  </div>`;

export const options = (values, selected) => values.map(([value, text]) =>
  `<option value="${value}" ${value === selected ? 'selected' : ''}>${text}</option>`).join('');

// Rimando alla lezione del tour che spiega un termine. Si apre in un'altra scheda per non perdere il training.
export const learn = (lesson, term) =>
  `<a class="learn" href="../../guida/index.html#${lesson}" target="_blank" rel="noopener" aria-label="Spiegazione: ${term}" title="Spiegazione: ${term}">?</a>`;

// Pagina comune a tutti gli esercizi.
export const layout = ({ path, dataControls, view, series, limits }) => `
  ${header(path)}
  ${about(path)}
  <div class="toolbar">
    ${segmented('mode', 'Modalità', { micro: 'Microscopio', train: 'Training' }, 'micro')}
    <button id="play" class="primary"></button>
    <button id="step"></button>
    <label class="speed">Velocità
      <input id="speed" type="range" step="1" min="0">
      <output id="speed-value" for="speed"></output>
    </label>
    <button id="restart" title="Riparte da nuovi weight casuali, con gli stessi dati">Ricomincia</button>
  </div>

  <main class="workbench">
    <aside class="stack config" aria-label="Configurazione">
      <fieldset><legend>Dati</legend>${dataControls}</fieldset>
      <fieldset>
        <legend>Network ${learn('layer', 'network e layer')}</legend>
        <div id="hidden-layers" class="field"></div>
        <div class="pair">
          <button id="add-layer">+ Layer</button>
          <button id="remove-layer">− Layer</button>
        </div>
        <label class="field"><span>Activation ${learn('activation', 'activation')}</span><select id="activation"></select></label>
      </fieldset>
      <fieldset>
        <legend>Training ${learn('backprop', 'backpropagation')}</legend>
        <label class="field"><span>Learning rate ${learn('descent/2', 'learning rate')}</span><select id="learning-rate"></select></label>
        <label class="field"><span>Batch size ${learn('epoch/2', 'batch size')} <output id="batch-value"></output></span>
          <input id="batch" type="range" min="1" max="${limits.batch}" step="1">
        </label>
      </fieldset>
    </aside>

    <div class="stack graph">
      <section class="panel" aria-label="Rete neurale">
        <canvas id="graph" tabindex="0" role="img"
          aria-label="Grafo della rete. Frecce per spostarsi fra i neuroni."></canvas>
        <div class="explain" id="explain"></div>
        <div class="legend">
          <span><i class="key positive"></i>Valore o weight positivo</span>
          <span><i class="key negative"></i>Negativo</span>
          <span><i class="key error"></i>Errore che torna indietro</span>
          <span>Linea spessa = weight forte</span>
        </div>
      </section>
      <section class="panel" id="detail" aria-label="Neurone selezionato"></section>
    </div>

    <div class="stack results">
      <section class="panel plane">${view}</section>
      <section class="panel">
        <dl class="stats" id="stats"></dl>
        <h2>Loss ${learn('loss', 'loss')}</h2>
        <div class="chart">
          <canvas id="loss" role="img" aria-label="Andamento della loss"></canvas>
          <div class="tooltip" id="loss-tooltip" hidden></div>
        </div>
        ${Object.keys(series).length > 1 ? `<div class="legend">${Object.entries(series).map(([key, label]) =>
          `<span><i class="key ${key}"></i>${label}</span>`).join('')}</div>` : ''}
      </section>
    </div>
  </main>`;
