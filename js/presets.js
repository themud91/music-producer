// Presets de sons. Chaque son est un objet de donnees.
//
// Champs communs
//   group: categorie dans la liste deroulante
//   kind: methode de synthese. Absent = oscillateurs. 'fm', 'pluck', 'formant' ou 'noise'
//   attack, decay, release: secondes. sustain: niveau entre 0 et 1
//   cutoff: frequence du filtre passe-bas en Hz. q: resonance du filtre
//   octaveShift: decalage en demi-tons
//
// Champs optionnels
//   oscillators: type d'onde, ecart en cents et poids relatif (kind absent)
//   wobble: { hz, cents } vibrato propre au son
//   sweep: { from, time } la hauteur descend d'un multiple de la note vers la note
//   filterSweep: { from, time } le filtre redescend de 'from' Hz vers cutoff
//   breath: { gain, time, freq } souffle de bruit au debut de la note
//   fm: { ratio, index, sustain, decay } modulation de frequence
//   pluck: { decay, seconds } corde pincee (Karplus-Strong)
//   formants: liste { f, q, gain } filtres qui imitent une voyelle
//   noise: { type, follow, frequency, q, gain, lfoHz, lfoDepth } bruit filtre

export const PRESETS = {
  // Ondes de base
  sine: {
    group: 'Basic waves', label: 'Sine',
    oscillators: [{ type: 'sine', detune: 0, gain: 1 }],
    attack: 0.01, decay: 0.2, sustain: 0.8, release: 0.25,
    cutoff: 8000, q: 0.7, octaveShift: 0
  },
  triangle: {
    group: 'Basic waves', label: 'Triangle',
    oscillators: [{ type: 'triangle', detune: 0, gain: 1 }],
    attack: 0.01, decay: 0.2, sustain: 0.8, release: 0.25,
    cutoff: 8000, q: 0.7, octaveShift: 0
  },
  square: {
    group: 'Basic waves', label: 'Square',
    oscillators: [{ type: 'square', detune: 0, gain: 1 }],
    attack: 0.01, decay: 0.2, sustain: 0.8, release: 0.2,
    cutoff: 4000, q: 0.7, octaveShift: 0
  },
  sawtooth: {
    group: 'Basic waves', label: 'Sawtooth',
    oscillators: [{ type: 'sawtooth', detune: 0, gain: 1 }],
    attack: 0.01, decay: 0.2, sustain: 0.8, release: 0.2,
    cutoff: 4000, q: 0.7, octaveShift: 0
  },

  // Claviers et percussions melodiques
  organ: {
    group: 'Keys', label: 'Organ',
    oscillators: [
      { type: 'sine', detune: 0, gain: 1 },
      { type: 'sine', detune: 1200, gain: 0.6 },
      { type: 'sine', detune: 1902, gain: 0.35 },
      { type: 'sine', detune: 2400, gain: 0.25 }
    ],
    attack: 0.01, decay: 0.05, sustain: 1, release: 0.08,
    cutoff: 9000, q: 0.5, octaveShift: 0
  },
  rhodes: {
    group: 'Keys', label: 'Electric piano',
    kind: 'fm',
    fm: { ratio: 1, index: 1.6, sustain: 0.2, decay: 0.7 },
    attack: 0.004, decay: 1.2, sustain: 0.35, release: 0.45,
    cutoff: 6500, q: 0.5, octaveShift: 0
  },
  harpsichord: {
    group: 'Keys', label: 'Harpsichord',
    oscillators: [
      { type: 'sawtooth', detune: 0, gain: 1 },
      { type: 'square', detune: 1200, gain: 0.5 }
    ],
    attack: 0.002, decay: 0.35, sustain: 0.15, release: 0.08,
    cutoff: 6500, q: 1, octaveShift: 0
  },
  marimba: {
    group: 'Keys', label: 'Marimba',
    oscillators: [
      { type: 'sine', detune: 0, gain: 1 },
      { type: 'sine', detune: 2400, gain: 0.35 }
    ],
    attack: 0.002, decay: 0.45, sustain: 0, release: 0.3,
    cutoff: 5000, q: 0.5, octaveShift: 0
  },
  musicBox: {
    group: 'Keys', label: 'Music box',
    oscillators: [
      { type: 'sine', detune: 0, gain: 1 },
      { type: 'sine', detune: 2400, gain: 0.4 },
      { type: 'sine', detune: 3600, gain: 0.15 }
    ],
    attack: 0.002, decay: 1.5, sustain: 0, release: 1.4,
    cutoff: 10000, q: 0.5, octaveShift: 12
  },
  bell: {
    group: 'Keys', label: 'Bell',
    oscillators: [
      { type: 'sine', detune: 0, gain: 1 },
      { type: 'sine', detune: 2166, gain: 0.45 },
      { type: 'sine', detune: 3366, gain: 0.25 }
    ],
    attack: 0.003, decay: 1.4, sustain: 0, release: 1.2,
    cutoff: 10000, q: 0.5, octaveShift: 0
  },

  // Cordes, vents et voix
  strings: {
    group: 'Strings and winds', label: 'Strings',
    oscillators: [
      { type: 'sawtooth', detune: -14, gain: 1 },
      { type: 'sawtooth', detune: -7, gain: 1 },
      { type: 'sawtooth', detune: 0, gain: 1 },
      { type: 'sawtooth', detune: 7, gain: 1 },
      { type: 'sawtooth', detune: 14, gain: 1 },
      { type: 'triangle', detune: 0, gain: 0.5 }
    ],
    wobble: { hz: 5, cents: 6 },
    attack: 0.45, decay: 0.3, sustain: 0.9, release: 0.8,
    cutoff: 2600, q: 0.5, octaveShift: 0
  },
  flute: {
    group: 'Strings and winds', label: 'Flute',
    oscillators: [
      { type: 'sine', detune: 0, gain: 1 },
      { type: 'sine', detune: 1200, gain: 0.12 }
    ],
    wobble: { hz: 5, cents: 9 },
    breath: { gain: 0.25, time: 0.25, freq: 3500 },
    attack: 0.07, decay: 0.1, sustain: 0.9, release: 0.15,
    cutoff: 5000, q: 0.5, octaveShift: 0
  },
  harp: {
    group: 'Strings and winds', label: 'Harp',
    kind: 'pluck',
    pluck: { decay: 0.9975, seconds: 4 },
    attack: 0.002, decay: 0.05, sustain: 1, release: 0.3,
    cutoff: 9000, q: 0.5, octaveShift: 0
  },
  guitar: {
    group: 'Strings and winds', label: 'Plucked guitar',
    kind: 'pluck',
    pluck: { decay: 0.995, seconds: 3 },
    attack: 0.002, decay: 0.05, sustain: 1, release: 0.2,
    cutoff: 5000, q: 0.7, octaveShift: 0
  },
  choir: {
    group: 'Strings and winds', label: 'Choir (ahh)',
    kind: 'formant',
    formants: [
      { f: 800, q: 9, gain: 1 },
      { f: 1200, q: 11, gain: 0.6 },
      { f: 2800, q: 14, gain: 0.3 }
    ],
    wobble: { hz: 5.2, cents: 14 },
    attack: 0.35, decay: 0.3, sustain: 0.85, release: 0.6,
    cutoff: 6000, q: 0.5, octaveShift: 0
  },

  // Synthes
  bass: {
    group: 'Synths', label: 'Bass',
    oscillators: [
      { type: 'sawtooth', detune: 0, gain: 1 },
      { type: 'square', detune: -1200, gain: 0.8 }
    ],
    attack: 0.01, decay: 0.25, sustain: 0.6, release: 0.15,
    cutoff: 700, q: 2, octaveShift: -12
  },
  acidBass: {
    group: 'Synths', label: 'Acid bass',
    oscillators: [{ type: 'sawtooth', detune: 0, gain: 1 }],
    filterSweep: { from: 3500, time: 0.18 },
    attack: 0.005, decay: 0.2, sustain: 0.6, release: 0.1,
    cutoff: 500, q: 12, octaveShift: -12
  },
  subBass: {
    group: 'Synths', label: 'Sub bass',
    oscillators: [{ type: 'sine', detune: 0, gain: 1 }],
    attack: 0.01, decay: 0.1, sustain: 1, release: 0.12,
    cutoff: 400, q: 0.5, octaveShift: -12
  },
  pad: {
    group: 'Synths', label: 'Soft pad',
    oscillators: [
      { type: 'sawtooth', detune: -9, gain: 1 },
      { type: 'sawtooth', detune: 9, gain: 1 },
      { type: 'triangle', detune: 0, gain: 0.6 }
    ],
    attack: 0.6, decay: 0.5, sustain: 0.8, release: 1.2,
    cutoff: 1400, q: 0.8, octaveShift: 0
  },
  lead: {
    group: 'Synths', label: 'Lead',
    oscillators: [
      { type: 'sawtooth', detune: -6, gain: 1 },
      { type: 'square', detune: 6, gain: 0.6 }
    ],
    attack: 0.01, decay: 0.15, sustain: 0.75, release: 0.2,
    cutoff: 3500, q: 3, octaveShift: 0
  },
  supersaw: {
    group: 'Synths', label: 'Supersaw',
    oscillators: [
      { type: 'sawtooth', detune: -25, gain: 1 },
      { type: 'sawtooth', detune: -15, gain: 1 },
      { type: 'sawtooth', detune: -7, gain: 1 },
      { type: 'sawtooth', detune: 0, gain: 1 },
      { type: 'sawtooth', detune: 7, gain: 1 },
      { type: 'sawtooth', detune: 15, gain: 1 },
      { type: 'sawtooth', detune: 25, gain: 1 }
    ],
    attack: 0.02, decay: 0.2, sustain: 0.85, release: 0.35,
    cutoff: 6000, q: 0.7, octaveShift: 0
  },
  fm: {
    group: 'Synths', label: 'FM synth',
    kind: 'fm',
    fm: { ratio: 3.5, index: 4, sustain: 0.15, decay: 0.8 },
    attack: 0.005, decay: 0.8, sustain: 0.5, release: 0.5,
    cutoff: 8000, q: 0.5, octaveShift: 0
  },

  // Textures et effets
  wind: {
    group: 'Textures and effects', label: 'Wind',
    kind: 'noise',
    noise: { type: 'bandpass', follow: true, q: 3, gain: 2.5, lfoHz: 0.25, lfoDepth: 0.5 },
    attack: 0.8, decay: 0.5, sustain: 1, release: 1.4,
    cutoff: 9000, q: 0.5, octaveShift: 0
  },
  ocean: {
    group: 'Textures and effects', label: 'Ocean',
    kind: 'noise',
    noise: { type: 'bandpass', follow: false, frequency: 500, q: 0.7, gain: 3, lfoHz: 0.12, lfoDepth: 0.8 },
    attack: 1.2, decay: 0.5, sustain: 1, release: 2,
    cutoff: 3000, q: 0.5, octaveShift: 0
  },
  laser: {
    group: 'Textures and effects', label: 'Laser',
    oscillators: [{ type: 'square', detune: 0, gain: 1 }],
    sweep: { from: 6, time: 0.16 },
    attack: 0.001, decay: 0.25, sustain: 0.2, release: 0.1,
    cutoff: 8000, q: 0.7, octaveShift: 0
  },
  siren: {
    group: 'Textures and effects', label: 'Siren',
    oscillators: [{ type: 'triangle', detune: 0, gain: 1 }],
    wobble: { hz: 1.5, cents: 600 },
    attack: 0.1, decay: 0.1, sustain: 1, release: 0.2,
    cutoff: 5000, q: 0.5, octaveShift: 0
  }
};

export const DEFAULT_PRESET = 'sine';
