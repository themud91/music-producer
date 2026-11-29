// Theory: gammes et accords, sous forme d'ecarts en demi-tons

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// steps null = pas de gamme, le clavier reste chromatique
export const SCALES = {
  chromatic: { label: 'Chromatic (off)', steps: null },
  major: { label: 'Major', steps: [0, 2, 4, 5, 7, 9, 11] },
  minor: { label: 'Natural minor', steps: [0, 2, 3, 5, 7, 8, 10] },
  pentatonicMajor: { label: 'Major pentatonic', steps: [0, 2, 4, 7, 9] },
  pentatonicMinor: { label: 'Minor pentatonic', steps: [0, 3, 5, 7, 10] },
  blues: { label: 'Blues', steps: [0, 3, 5, 6, 7, 10] },
  dorian: { label: 'Dorian', steps: [0, 2, 3, 5, 7, 9, 10] },
  mixolydian: { label: 'Mixolydian', steps: [0, 2, 4, 5, 7, 9, 10] },
  harmonicMinor: { label: 'Harmonic minor', steps: [0, 2, 3, 5, 7, 8, 11] }
};

export const CHORDS = {
  off: { label: 'Single notes', intervals: [0] },
  major: { label: 'Major', intervals: [0, 4, 7] },
  minor: { label: 'Minor', intervals: [0, 3, 7] },
  diminished: { label: 'Diminished', intervals: [0, 3, 6] },
  sus4: { label: 'Suspended 4th', intervals: [0, 5, 7] },
  dominant7: { label: 'Dominant 7th', intervals: [0, 4, 7, 10] },
  major7: { label: 'Major 7th', intervals: [0, 4, 7, 11] },
  minor7: { label: 'Minor 7th', intervals: [0, 3, 7, 10] }
};

// Ecart en demi-tons du degre numero index dans une gamme, en montant d'octave en octave
export function scaleSemitones(steps, index) {
  const octaves = Math.floor(index / steps.length);
  return octaves * 12 + steps[index % steps.length];
}
