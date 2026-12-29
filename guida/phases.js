const PHASES = ['forward', 'loss', 'backward', 'update'];

// Le quattro phase di uno step, con quella in corso evidenziata.
export const phaseStrip = (current) => `<ol class="phases" aria-label="Phase dello step">
  ${PHASES.map((phase) => `<li ${phase === current ? 'aria-current="step"' : ''}>${phase}</li>`).join('')}
</ol>`;

export const PHASE_COUNT = PHASES.length;
export const phaseAt = (index) => PHASES[index];
