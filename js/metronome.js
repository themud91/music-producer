// Metronome: clic court a chaque temps, plus aigu sur le premier temps de la mesure
// Sort directement vers la destination (pas par le bus), donc il n'entre pas dans l'enregistrement.

export class Metronome {
  #engine;

  constructor(engine) {
    this.#engine = engine;
  }

  click(time, accent) {
    const context = this.#engine.ensure();

    const oscillator = context.createOscillator();
    oscillator.type = 'square';
    oscillator.frequency.value = accent ? 2200 : 1500;

    const gain = context.createGain();
    gain.gain.setValueAtTime(0.15, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(time);
    oscillator.stop(time + 0.05);
  }
}
