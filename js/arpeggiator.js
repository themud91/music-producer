// Arpeggiator: joue les notes maintenues une par une, au rythme du transport
//
// A chaque tick de la bonne valeur (noire, croche, double croche ou triolet), il choisit la note
// suivante du motif et la programme avec un instant precis. Les notes sont donc exactement
// sur le tempo, meme si l'usager joue un peu en retard.

import { TICKS_PER_BEAT } from './transport.js';

const MAX_MIDI = 108;

export const ARP_PATTERNS = {
  up: 'Up',
  down: 'Down',
  updown: 'Up and down',
  random: 'Random',
  played: 'As played'
};

// ticks: nombre de ticks entre deux notes
export const ARP_RATES = {
  quarter: { label: 'Quarter notes', ticks: TICKS_PER_BEAT },
  eighth: { label: 'Eighth notes', ticks: TICKS_PER_BEAT / 2 },
  sixteenth: { label: 'Sixteenth notes', ticks: TICKS_PER_BEAT / 4 },
  triplet: { label: 'Triplets', ticks: TICKS_PER_BEAT / 3 }
};

export class Arpeggiator {
  #synth;
  #onNote;
  #held = new Map();
  #index = 0;
  #count = 0;
  #serial = 0;

  enabled = false;
  pattern = 'up';
  rate = 'eighth';
  range = 1;

  // Fraction de l'espace entre deux notes pendant laquelle la note sonne (0 a 1)
  gate = 0.6;

  // Retard des notes paires, de 0 (droit) a 1 (swing maximal)
  swing = 0;

  // onNote({ midi, start, end }) previent l'interface de chaque note programmee
  constructor(synth, onNote) {
    this.#synth = synth;
    this.#onNote = onNote;
  }

  // notes: toutes les notes MIDI de la touche (plusieurs si un accord est choisi)
  press(code, notes) {
    this.#held.set(code, notes);
  }

  release(code) {
    this.#held.delete(code);

    // Sans touche maintenue, le prochain motif repart du debut
    if (this.#held.size === 0) {
      this.#index = 0;
      this.#count = 0;
    }
  }

  clear() {
    this.#held.clear();
    this.#index = 0;
    this.#count = 0;
  }

  // Liste ordonnee des notes a parcourir, selon le motif et le nombre d'octaves
  #buildSequence() {
    const pressed = [...this.#held.values()].flat();
    const unique = [...new Set(pressed)];

    // 'played' garde l'ordre d'appui, les autres motifs trient du grave a l'aigu
    const base = this.pattern === 'played' ? unique : unique.sort((a, b) => a - b);

    const extended = [];
    for (let octave = 0; octave < this.range; octave++) {
      base.forEach((note) => {
        let midi = note + 12 * octave;
        while (midi > MAX_MIDI) {
          midi -= 12;
        }
        extended.push(midi);
      });
    }

    switch (this.pattern) {
      case 'down':
        return extended.reverse();
      case 'updown':
        // On ne repete pas la note du haut ni celle du bas aux extremites
        return extended.length > 2 ? extended.concat(extended.slice(1, -1).reverse()) : extended;
      default:
        return extended;
    }
  }

  // Appele par le transport a chaque tick
  onTick({ tick, time, duration }) {
    if (!this.enabled || this.#held.size === 0) {
      return;
    }

    const ticksPerNote = ARP_RATES[this.rate].ticks;
    if (tick % ticksPerNote !== 0) {
      return;
    }

    const sequence = this.#buildSequence();
    const midi =
      this.pattern === 'random'
        ? sequence[Math.floor(Math.random() * sequence.length)]
        : sequence[this.#index % sequence.length];
    this.#index++;

    const spacing = ticksPerNote * duration;
    const isOffBeat = this.#count % 2 === 1;
    this.#count++;

    // Le swing retarde une note sur deux, jusqu'a la moitie de l'espace
    const start = time + (isOffBeat ? spacing * 0.5 * this.swing : 0);
    const end = start + spacing * this.gate;
    const id = `arp-${this.#serial++}`;

    this.#synth.noteOn(midi, id, start);
    this.#synth.noteOff(id, end);
    this.#onNote({ midi, start, end });
  }
}
