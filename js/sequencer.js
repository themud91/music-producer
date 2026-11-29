// Sequencer: grille de 16 pas, une ligne par instrument de batterie

import { DRUM_NAMES } from './drums.js';

const STEPS = 16;

const ROW_LABELS = {
  kick: 'Kick',
  snare: 'Snare',
  hat: 'Hi-hat',
  openhat: 'Open hat'
};

export class Sequencer {
  #drums;
  #engine;
  #container;
  #pattern;
  #cells = [];

  constructor(container, drums, engine) {
    this.#container = container;
    this.#drums = drums;
    this.#engine = engine;
    this.#pattern = DRUM_NAMES.map(() => new Array(STEPS).fill(false));
    this.#loadDefaultPattern();
    this.#build();
  }

  // Rythme de depart pour entendre quelque chose des le premier essai
  #loadDefaultPattern() {
    [0, 4, 8, 12].forEach((step) => (this.#pattern[0][step] = true));
    [4, 12].forEach((step) => (this.#pattern[1][step] = true));
    [0, 2, 4, 6, 8, 10, 12, 14].forEach((step) => (this.#pattern[2][step] = true));
  }

  #build() {
    this.#container.textContent = '';

    DRUM_NAMES.forEach((name, row) => {
      const rowElement = document.createElement('div');
      rowElement.className = 'seq-row';

      const label = document.createElement('span');
      label.className = 'seq-label';
      label.textContent = ROW_LABELS[name];
      rowElement.appendChild(label);

      this.#cells[row] = [];

      for (let step = 0; step < STEPS; step++) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'seq-cell';
        if (step % 4 === 0) {
          cell.classList.add('beat');
        }
        if (this.#pattern[row][step]) {
          cell.classList.add('on');
        }
        cell.setAttribute('aria-label', `${ROW_LABELS[name]} step ${step + 1}`);
        cell.addEventListener('click', () => this.#toggle(row, step));

        this.#cells[row][step] = cell;
        rowElement.appendChild(cell);
      }

      this.#container.appendChild(rowElement);
    });
  }

  #toggle(row, step) {
    this.#pattern[row][step] = !this.#pattern[row][step];
    this.#cells[row][step].classList.toggle('on', this.#pattern[row][step]);
  }

  clear() {
    this.#pattern.forEach((row, rowIndex) => {
      row.fill(false);
      this.#cells[rowIndex].forEach((cell) => cell.classList.remove('on'));
    });
  }

  // Appele par le transport a chaque pas: joue les coups actifs et allume la colonne
  onStep({ step, time }) {
    const column = step % STEPS;

    DRUM_NAMES.forEach((name, row) => {
      if (this.#pattern[row][column]) {
        this.#drums.play(name, time);
      }
    });

    const delay = Math.max(0, (time - this.#engine.context.currentTime) * 1000);
    setTimeout(() => this.#highlight(column), delay);
  }

  #highlight(column) {
    this.#cells.forEach((row) => {
      row.forEach((cell, step) => cell.classList.toggle('playing', step === column));
    });
  }

  clearHighlight() {
    this.#highlight(-1);
  }
}
