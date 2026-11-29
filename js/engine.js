// AudioEngine: possede le contexte audio et le graphe commun a tous les sons
//
// sources (synth, batterie) -> bus -> effets -> compresseur -> master -> analyseur -> sortie
// Le metronome sort directement vers la destination, pour ne pas etre enregistre.

import { Effects } from './effects.js';

const VIBRATO_HZ = 5.5;

export class AudioEngine {
  #context = null;
  #volume = 0.6;

  // Reglages des effets, gardes ici car les curseurs existent avant le contexte audio
  #effectSettings = { reverbMix: 0, delayMix: 0, delayTime: 0.3, delayFeedback: 0.35 };

  bus = null;
  effects = null;
  master = null;
  analyser = null;
  vibratoDepth = null;

  // Point de captation de l'enregistreur: la sortie du master, plus le micro si l'usager le veut.
  // Le micro n'arrive ici que par cette voie, jamais vers les haut-parleurs.
  recordBus = null;

  // Microfono: son propre analyseur, jamais relie a la sortie (sinon on s'entendrait en echo)
  micAnalyser = null;
  micSensitivity = 4;
  #micStream = null;
  #micSource = null;
  #monitorGain = null;

  get micActive() {
    return this.#micStream !== null;
  }

  // Analyseur dont les visuels suivent le son: le micro s'il est actif, sinon la sortie
  get visualAnalyser() {
    return this.micActive ? this.micAnalyser : this.analyser;
  }

  // Demande l'acces au micro (le navigateur affiche sa propre fenetre de permission).
  // On coupe les corrections automatiques: elles aplatissent la musique.
  async startMic() {
    const context = this.ensure();

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });

    this.micAnalyser = context.createAnalyser();
    this.micAnalyser.fftSize = 2048;
    this.micAnalyser.smoothingTimeConstant = 0.8;

    this.#micSource = context.createMediaStreamSource(stream);
    this.#micSource.connect(this.micAnalyser);
    this.#micStream = stream;
  }

  // Ecoute en direct du micro dans les haut-parleurs. Il passe directement a la sortie,
  // sans effets ni enregistrement. Avec des haut-parleurs, risque de larsen: a reserver au casque.
  setMicMonitoring(on) {
    if (!this.#micSource) {
      return;
    }

    if (!this.#monitorGain) {
      this.#monitorGain = this.context.createGain();
    }

    if (on) {
      this.#micSource.connect(this.#monitorGain);
      this.#monitorGain.connect(this.context.destination);
    } else {
      try {
        this.#micSource.disconnect(this.#monitorGain);
        this.#monitorGain.disconnect();
      } catch {
        // Il n'etait pas relie, rien a faire
      }
    }
  }

  // Ajoute ou retire le micro de ce qui est enregistre (fichier .wav)
  setMicRecording(on) {
    if (!this.#micSource) {
      return;
    }

    if (on) {
      this.#micSource.connect(this.recordBus);
    } else {
      try {
        this.#micSource.disconnect(this.recordBus);
      } catch {
        // Il n'etait pas relie, rien a faire
      }
    }
  }

  stopMic() {
    if (!this.#micStream) {
      return;
    }

    this.#micStream.getTracks().forEach((track) => track.stop());
    this.#micSource.disconnect();
    this.#monitorGain?.disconnect();
    this.#micStream = null;
    this.#micSource = null;
  }

  get ready() {
    return this.#context !== null;
  }

  // Le navigateur exige un geste de l'usager avant de demarrer l'audio:
  // le contexte se cree au premier appel et non dans le constructeur
  ensure() {
    if (this.#context) {
      if (this.#context.state === 'suspended') {
        this.#context.resume();
      }
      return this.#context;
    }

    const context = new AudioContext();
    this.#context = context;

    this.bus = context.createGain();
    this.effects = new Effects(context);
    this.effects.setReverbMix(this.#effectSettings.reverbMix);
    this.effects.setDelayMix(this.#effectSettings.delayMix);
    this.effects.setDelayTime(this.#effectSettings.delayTime);
    this.effects.setDelayFeedback(this.#effectSettings.delayFeedback);

    const compressor = context.createDynamicsCompressor();

    this.master = context.createGain();
    this.master.gain.value = this.#volume;

    this.analyser = context.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.8;

    this.bus.connect(this.effects.input);
    this.effects.output.connect(compressor);
    compressor.connect(this.master);
    this.master.connect(this.analyser);
    this.analyser.connect(context.destination);

    this.recordBus = context.createGain();
    this.master.connect(this.recordBus);

    // LFO de vibrato: sa sortie (en cents) se branche sur le detune de chaque oscillateur
    const lfo = context.createOscillator();
    lfo.frequency.value = VIBRATO_HZ;
    this.vibratoDepth = context.createGain();
    this.vibratoDepth.gain.value = 0;
    lfo.connect(this.vibratoDepth);
    lfo.start();

    return context;
  }

  get context() {
    return this.#context;
  }

  // Volume entre 0 et 1
  setVolume(value) {
    this.#volume = value;
    if (this.master) {
      this.master.gain.value = value;
    }
  }

  setReverbMix(value) {
    this.#effectSettings.reverbMix = value;
    this.effects?.setReverbMix(value);
  }

  setDelayMix(value) {
    this.#effectSettings.delayMix = value;
    this.effects?.setDelayMix(value);
  }

  setDelayTime(seconds) {
    this.#effectSettings.delayTime = seconds;
    this.effects?.setDelayTime(seconds);
  }

  setDelayFeedback(value) {
    this.#effectSettings.delayFeedback = value;
    this.effects?.setDelayFeedback(value);
  }

  // Profondeur du vibrato en cents (100 cents = 1 demi-ton)
  setVibrato(cents) {
    if (this.vibratoDepth) {
      this.vibratoDepth.gain.value = cents;
    }
  }
}
