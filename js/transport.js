// Transport: horloge commune du metronome, du sequenceur et de l'arpegiateur
// Programme les ticks un peu a l'avance (lookahead) avec le temps precis du contexte audio,
// car setInterval seul n'est pas assez regulier pour un rythme.
//
// Un tick vaut 1/12 de temps. 12 est le plus petit nombre divisible par 4 (doubles croches)
// et par 3 (triolets), donc tous les rythmes tombent exactement sur un tick.

export const TICKS_PER_BEAT = 12;

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD = 0.1;

export class Transport {
  #engine;
  #listeners = [];
  #timer = null;
  #nextTime = 0;
  #tick = 0;

  tempo = 120;

  constructor(engine) {
    this.#engine = engine;
  }

  get running() {
    return this.#timer !== null;
  }

  // Chaque ecouteur recoit { tick, time, duration }: le numero du tick, son instant dans
  // le contexte audio, et sa duree en secondes
  addListener(listener) {
    this.#listeners.push(listener);
  }

  start() {
    if (this.running) {
      return;
    }

    const context = this.#engine.ensure();
    this.#tick = 0;
    this.#nextTime = context.currentTime + 0.05;
    this.#timer = setInterval(() => this.#schedule(), LOOKAHEAD_MS);
  }

  stop() {
    clearInterval(this.#timer);
    this.#timer = null;
  }

  #schedule() {
    const context = this.#engine.context;
    const duration = 60 / this.tempo / TICKS_PER_BEAT;

    while (this.#nextTime < context.currentTime + SCHEDULE_AHEAD) {
      const event = { tick: this.#tick, time: this.#nextTime, duration };
      this.#listeners.forEach((listener) => listener(event));

      this.#nextTime += duration;
      this.#tick++;
    }
  }
}
