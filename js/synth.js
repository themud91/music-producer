// Synth: genere le son avec Web Audio, sans aucun fichier audio externe
//
// Chaque note cree une "voix": des sources sonores, un filtre et une enveloppe ADSR.
// Les sources dependent de la methode de synthese du preset (voir presets.js):
//   oscillateurs (par defaut), FM, corde pincee, formants de voix, bruit filtre.
//
// Une note se designe par un id (texte ou nombre), pour pouvoir jouer la meme hauteur
// depuis deux sources a la fois (clavier et lecture d'un enregistrement).

import { PRESETS, DEFAULT_PRESET } from './presets.js';
import { getNoiseBuffer } from './noise.js';
import { createPluckBuffer, pluckPeriod } from './pluck.js';

const NOTE_GAIN = 0.3;
const STOP_MARGIN = 0.1;

// Les filtres de voyelle laissent passer une bande etroite: on compense le volume perdu
const FORMANT_BOOST = 4;

export class Synth {
  #engine;
  #voices = new Map();
  #pluckCache = new Map();
  #preset = PRESETS[DEFAULT_PRESET];
  #attack = PRESETS[DEFAULT_PRESET].attack;
  #release = PRESETS[DEFAULT_PRESET].release;
  #cutoff = PRESETS[DEFAULT_PRESET].cutoff;
  #bend = 0;

  constructor(engine) {
    this.#engine = engine;
  }

  // Convertit une note MIDI en frequence (La4 = 69 = 440 Hz)
  static midiToFrequency(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  get preset() {
    return this.#preset;
  }

  // Charge un preset et recopie ses reglages dans les valeurs modifiables
  setPreset(preset) {
    this.#preset = preset;
    this.#attack = preset.attack;
    this.#release = preset.release;
    this.#cutoff = preset.cutoff;
  }

  setAttack(seconds) {
    this.#attack = seconds;
  }

  setRelease(seconds) {
    this.#release = seconds;
  }

  // Le filtre s'applique aussi aux notes deja en cours
  setCutoff(hz) {
    this.#cutoff = hz;
    for (const voice of this.#voices.values()) {
      voice.filter.frequency.value = hz;
    }
  }

  // Deviation de hauteur en demi-tons, appliquee aux notes en cours et aux suivantes
  setBend(semitones) {
    this.#bend = semitones * 100;
    for (const voice of this.#voices.values()) {
      voice.detunables.forEach(({ param, base }) => {
        param.value = base + this.#bend;
      });
    }
  }

  // when (optionnel): instant du contexte audio ou la note doit demarrer, pour l'arpegiateur.
  // Sans when, la note demarre tout de suite.
  noteOn(midi, id = midi, when) {
    const context = this.#engine.ensure();

    // Evite de superposer deux fois la meme note
    if (this.#voices.has(id)) {
      return;
    }

    const preset = this.#preset;
    const now = Math.max(when ?? 0, context.currentTime);

    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = preset.q;

    if (preset.filterSweep) {
      // Le filtre part ouvert puis se ferme vers la valeur choisie (son "acid")
      filter.frequency.setValueAtTime(Math.max(preset.filterSweep.from, this.#cutoff), now);
      filter.frequency.exponentialRampToValueAtTime(this.#cutoff, now + preset.filterSweep.time);
    } else {
      filter.frequency.value = this.#cutoff;
    }

    // Enveloppe: montee (attack), descente vers le niveau tenu (decay), puis maintien
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(NOTE_GAIN, now + this.#attack);
    envelope.gain.setTargetAtTime(
      NOTE_GAIN * preset.sustain,
      now + this.#attack,
      Math.max(preset.decay / 3, 0.005)
    );

    // sources: noeuds a arreter. detunables: parametres de hauteur (pitch bend).
    // vibratoTargets: parametres relies au vibrato global, a debrancher a la fin.
    const voice = { filter, envelope, sources: [], detunables: [], vibratoTargets: [] };
    const frequency = Synth.midiToFrequency(midi + preset.octaveShift);

    switch (preset.kind) {
      case 'fm':
        this.#buildFm(context, voice, preset, frequency, now);
        break;
      case 'pluck':
        this.#buildPluck(context, voice, preset, frequency, now);
        break;
      case 'formant':
        this.#buildFormant(context, voice, preset, frequency, now);
        break;
      case 'noise':
        this.#buildNoise(context, voice, preset, frequency, now);
        break;
      default:
        this.#buildOscillators(context, voice, preset, frequency, now);
    }

    if (preset.wobble) {
      this.#addWobble(context, voice, preset.wobble, now);
    }
    if (preset.breath) {
      this.#addBreath(context, voice, preset.breath, now);
    }

    filter.connect(envelope);
    envelope.connect(this.#engine.bus);

    this.#voices.set(id, voice);
  }

  // Enregistre un parametre de hauteur: sensible au pitch bend et au vibrato global
  #addDetunable(voice, param, base) {
    voice.detunables.push({ param, base });
    this.#engine.vibratoDepth.connect(param);
    voice.vibratoTargets.push(param);
    param.value = base + this.#bend;
  }

  #createOscillator(context, voice, type, frequency, detune, now) {
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    this.#addDetunable(voice, oscillator.detune, detune);
    oscillator.start(now);
    voice.sources.push(oscillator);
    return oscillator;
  }

  // Methode par defaut: plusieurs oscillateurs melanges
  #buildOscillators(context, voice, preset, frequency, now) {
    const totalWeight = preset.oscillators.reduce((sum, osc) => sum + osc.gain, 0);

    preset.oscillators.forEach((definition) => {
      const oscillator = this.#createOscillator(
        context, voice, definition.type, frequency, definition.detune, now
      );

      // Le laser: la hauteur demarre tres haut et retombe sur la note
      if (preset.sweep) {
        oscillator.frequency.setValueAtTime(frequency * preset.sweep.from, now);
        oscillator.frequency.exponentialRampToValueAtTime(frequency, now + preset.sweep.time);
      }

      const weight = context.createGain();
      weight.gain.value = definition.gain / totalWeight;
      oscillator.connect(weight);
      weight.connect(voice.filter);
    });
  }

  // FM: un oscillateur (modulateur) fait varier la frequence d'un autre (porteuse)
  // L'indice de modulation est grand au debut puis diminue: c'est le claquement initial
  #buildFm(context, voice, preset, frequency, now) {
    const { ratio, index, sustain, decay } = preset.fm;

    const carrier = this.#createOscillator(context, voice, 'sine', frequency, 0, now);
    const modulator = this.#createOscillator(context, voice, 'sine', frequency * ratio, 0, now);

    const depth = context.createGain();
    depth.gain.setValueAtTime(index * frequency, now);
    depth.gain.setTargetAtTime(index * frequency * sustain, now, Math.max(decay / 3, 0.005));

    modulator.connect(depth);
    depth.connect(carrier.frequency);
    carrier.connect(voice.filter);
  }

  // Corde pincee: un buffer Karplus-Strong, mis en cache par periode
  #buildPluck(context, voice, preset, frequency, now) {
    const period = pluckPeriod(context, frequency);
    const key = `${period}-${preset.pluck.decay}-${preset.pluck.seconds}`;

    if (!this.#pluckCache.has(key)) {
      this.#pluckCache.set(key, createPluckBuffer(context, period, preset.pluck));
    }
    const { buffer, frequency: produced } = this.#pluckCache.get(key);

    const source = context.createBufferSource();
    source.buffer = buffer;
    // La periode est entiere, donc on ajuste la vitesse de lecture pour tomber juste
    source.playbackRate.value = frequency / produced;
    this.#addDetunable(voice, source.detune, 0);
    source.connect(voice.filter);
    source.start(now);
    voice.sources.push(source);
  }

  // Voix: deux dents de scie passent par des filtres de bande qui imitent une voyelle
  #buildFormant(context, voice, preset, frequency, now) {
    const oscillators = [-6, 6].map((detune) =>
      this.#createOscillator(context, voice, 'sawtooth', frequency, detune, now)
    );

    preset.formants.forEach(({ f, q, gain }) => {
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = f;
      band.Q.value = q;

      const level = context.createGain();
      level.gain.value = (gain * FORMANT_BOOST) / oscillators.length;

      oscillators.forEach((oscillator) => oscillator.connect(band));
      band.connect(level);
      level.connect(voice.filter);
    });
  }

  // Bruit filtre, avec un LFO lent qui balaie la bande (vent, vagues)
  #buildNoise(context, voice, preset, frequency, now) {
    const { type, follow, q, gain, lfoHz, lfoDepth } = preset.noise;
    const center = follow ? frequency : preset.noise.frequency;

    const source = context.createBufferSource();
    source.buffer = getNoiseBuffer(context);
    source.loop = true;

    const band = context.createBiquadFilter();
    band.type = type;
    band.frequency.value = center;
    band.Q.value = q;

    const level = context.createGain();
    level.gain.value = gain;

    const lfo = context.createOscillator();
    lfo.frequency.value = lfoHz;
    const sweep = context.createGain();
    sweep.gain.value = center * lfoDepth;
    lfo.connect(sweep);
    sweep.connect(band.frequency);

    source.connect(band);
    band.connect(level);
    level.connect(voice.filter);

    source.start(now);
    lfo.start(now);
    voice.sources.push(source, lfo);
  }

  // Vibrato propre au preset (cordes, flute, sirene)
  #addWobble(context, voice, { hz, cents }, now) {
    const lfo = context.createOscillator();
    lfo.frequency.value = hz;

    const depth = context.createGain();
    depth.gain.value = cents;

    lfo.connect(depth);
    voice.detunables.forEach(({ param }) => depth.connect(param));

    lfo.start(now);
    voice.sources.push(lfo);
  }

  // Souffle de bruit au debut de la note (flute)
  #addBreath(context, voice, { gain, time, freq }, now) {
    const source = context.createBufferSource();
    source.buffer = getNoiseBuffer(context);
    source.loop = true;

    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = freq;
    band.Q.value = 0.8;

    const level = context.createGain();
    level.gain.setValueAtTime(gain, now);
    level.gain.setTargetAtTime(0.0001, now + 0.02, time / 3);

    source.connect(band);
    band.connect(level);
    level.connect(voice.filter);

    source.start(now);
    voice.sources.push(source);
  }

  // when (optionnel): instant futur ou la note doit se relacher (arpegiateur).
  // La voix quitte la liste tout de suite, mais continue de sonner jusqu'a cet instant.
  noteOff(id, when) {
    const voice = this.#voices.get(id);
    if (!voice) {
      return;
    }

    const context = this.#engine.context;
    const scheduled = when !== undefined && when > context.currentTime;
    const now = scheduled ? when : context.currentTime;
    const release = this.#release;
    const gain = voice.envelope.gain;

    if (scheduled && gain.cancelAndHoldAtTime) {
      // Fige la valeur que l'enveloppe aura a cet instant futur, puis lance le relachement
      gain.cancelAndHoldAtTime(now);
    } else {
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
    }
    gain.setTargetAtTime(0, now, Math.max(release / 4, 0.005));

    voice.sources.forEach((source) => source.stop(now + release + STOP_MARGIN));

    // Quand tout est arrete, on debranche la voix pour que le navigateur libere la memoire
    const last = voice.sources[voice.sources.length - 1];
    last.onended = () => this.#dispose(voice);

    this.#voices.delete(id);
  }

  #dispose(voice) {
    voice.vibratoTargets.forEach((param) => this.#engine.vibratoDepth.disconnect(param));
    voice.filter.disconnect();
    voice.envelope.disconnect();
  }

  // Relache toutes les notes dont l'id (texte) commence par le prefixe donne
  releaseGroup(prefix) {
    for (const id of [...this.#voices.keys()]) {
      if (typeof id === 'string' && id.startsWith(prefix)) {
        this.noteOff(id);
      }
    }
  }

  allNotesOff() {
    for (const id of [...this.#voices.keys()]) {
      this.noteOff(id);
    }
  }
}
