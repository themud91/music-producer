// Effects: chaine d'effets (reverb et delay) avec melange sec/humide

const REVERB_SECONDS = 2.5;

export class Effects {
  constructor(context) {
    this.input = context.createGain();
    this.output = context.createGain();

    // Signal sec: passe directement
    const dry = context.createGain();
    this.input.connect(dry);
    dry.connect(this.output);

    // Delay avec boucle de retroaction
    this.delay = context.createDelay(2);
    this.delay.delayTime.value = 0.3;
    this.feedback = context.createGain();
    this.feedback.gain.value = 0.35;
    this.delayWet = context.createGain();
    this.delayWet.gain.value = 0;

    this.input.connect(this.delay);
    this.delay.connect(this.delayWet);
    this.delayWet.connect(this.output);
    this.delay.connect(this.feedback);
    this.feedback.connect(this.delay);

    // Reverb par convolution avec une reponse impulsionnelle generee
    this.convolver = context.createConvolver();
    this.convolver.buffer = Effects.#createImpulse(context);
    this.reverbWet = context.createGain();
    this.reverbWet.gain.value = 0;

    this.input.connect(this.convolver);
    this.convolver.connect(this.reverbWet);
    this.reverbWet.connect(this.output);
  }

  // Bruit blanc qui s'attenue de facon exponentielle, sert de salle virtuelle
  static #createImpulse(context) {
    const length = Math.floor(context.sampleRate * REVERB_SECONDS);
    const impulse = context.createBuffer(2, length, context.sampleRate);

    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.5);
      }
    }

    return impulse;
  }

  // Les quatre valeurs sont entre 0 et 1, sauf le temps du delay (secondes)
  setReverbMix(value) {
    this.reverbWet.gain.value = value;
  }

  setDelayMix(value) {
    this.delayWet.gain.value = value;
  }

  setDelayTime(seconds) {
    this.delay.delayTime.value = seconds;
  }

  setDelayFeedback(value) {
    this.feedback.gain.value = value;
  }
}
