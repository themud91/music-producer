// Drums: batterie synthetisee par code (aucun echantillon audio)

import { getNoiseBuffer } from './noise.js';

export const DRUM_NAMES = ['kick', 'snare', 'hat', 'openhat'];

export class Drums {
  #engine;

  // Callback optionnel appele a chaque coup, utile pour les visuels
  onHit = null;

  constructor(engine) {
    this.#engine = engine;
  }

  // time en secondes du contexte audio, pour programmer un coup a l'avance
  play(name, time) {
    const context = this.#engine.ensure();
    const when = time ?? context.currentTime;

    this.onHit?.(name);

    switch (name) {
      case 'kick':
        this.#kick(context, when);
        break;
      case 'snare':
        this.#snare(context, when);
        break;
      case 'hat':
        this.#hat(context, when, 0.05);
        break;
      case 'openhat':
        this.#hat(context, when, 0.3);
        break;
    }
  }

  #kick(context, when) {
    const oscillator = context.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(150, when);
    oscillator.frequency.exponentialRampToValueAtTime(40, when + 0.12);

    const gain = context.createGain();
    gain.gain.setValueAtTime(1, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.4);

    oscillator.connect(gain);
    gain.connect(this.#engine.bus);
    oscillator.start(when);
    oscillator.stop(when + 0.45);
  }

  #snare(context, when) {
    // Partie bruit, filtree vers les aigus
    const noise = context.createBufferSource();
    noise.buffer = getNoiseBuffer(context);

    const highpass = context.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 1800;

    const noiseGain = context.createGain();
    noiseGain.gain.setValueAtTime(0.7, when);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, when + 0.2);

    noise.connect(highpass);
    highpass.connect(noiseGain);
    noiseGain.connect(this.#engine.bus);
    noise.start(when);
    noise.stop(when + 0.25);

    // Partie tonale, le corps de la caisse
    const oscillator = context.createOscillator();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(220, when);
    oscillator.frequency.exponentialRampToValueAtTime(120, when + 0.1);

    const toneGain = context.createGain();
    toneGain.gain.setValueAtTime(0.5, when);
    toneGain.gain.exponentialRampToValueAtTime(0.001, when + 0.12);

    oscillator.connect(toneGain);
    toneGain.connect(this.#engine.bus);
    oscillator.start(when);
    oscillator.stop(when + 0.15);
  }

  #hat(context, when, length) {
    const noise = context.createBufferSource();
    noise.buffer = getNoiseBuffer(context);

    const highpass = context.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 7000;

    const gain = context.createGain();
    gain.gain.setValueAtTime(0.4, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + length);

    noise.connect(highpass);
    highpass.connect(gain);
    gain.connect(this.#engine.bus);
    noise.start(when);
    noise.stop(when + length + 0.02);
  }
}
