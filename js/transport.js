// Transport: horloge commune du metronome et du sequenceur
// Programme les pas un peu a l'avance (lookahead) avec le temps precis du contexte audio,
// car setInterval seul n'est pas assez regulier pour un rythme.

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD = 0.1;

export class Transport {
  #engine;
  #listeners = [];
  #timer = null;
  #nextTime = 0;
  #step = 0;

  tempo = 120;

  constructor(engine) {
    this.#engine = engine;
  }

  get running() {
    return this.#timer !== null;
  }

  // Chaque ecouteur recoit { step, time }, un pas = une double croche
  addListener(listener) {
    this.#listeners.push(listener);
  }

  start() {
    if (this.running) {
      return;
    }

    const context = this.#engine.ensure();
    this.#step = 0;
    this.#nextTime = context.currentTime + 0.05;
    this.#timer = setInterval(() => this.#schedule(), LOOKAHEAD_MS);
  }

  stop() {
    clearInterval(this.#timer);
    this.#timer = null;
  }

  #schedule() {
    const context = this.#engine.context;
    const stepDuration = 60 / this.tempo / 4;

    while (this.#nextTime < context.currentTime + SCHEDULE_AHEAD) {
      const event = { step: this.#step, time: this.#nextTime };
      this.#listeners.forEach((listener) => listener(event));

      this.#nextTime += stepDuration;
      this.#step++;
    }
  }
}
