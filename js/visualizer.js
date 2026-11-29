// Visualizer: barres de frequences et courbe d'onde dorees, dessinees sur un canvas 2D

const GOLD = '#d4af37';
const GOLD_LIGHT = '#f0d878';
const BAR_COUNT = 64;

export class Visualizer {
  #canvas;
  #context;
  #engine;
  #frequencyData = null;
  #waveData = null;
  #active = false;

  constructor(canvas, engine) {
    this.#canvas = canvas;
    this.#context = canvas.getContext('2d');
    this.#engine = engine;
  }

  // Ajuste la resolution interne a la taille affichee, avec les ecrans haute densite
  resize() {
    const ratio = window.devicePixelRatio || 1;
    const rect = this.#canvas.getBoundingClientRect();
    this.#canvas.width = Math.max(1, Math.floor(rect.width * ratio));
    this.#canvas.height = Math.max(1, Math.floor(rect.height * ratio));
  }

  setActive(active) {
    if (active === this.#active) {
      return;
    }

    this.#active = active;
    if (active) {
      this.resize();
      this.#loop();
    }
  }

  #loop() {
    if (!this.#active) {
      return;
    }

    this.#draw();
    requestAnimationFrame(() => this.#loop());
  }

  #draw() {
    const { width, height } = this.#canvas;
    const context = this.#context;
    context.clearRect(0, 0, width, height);

    const analyser = this.#engine.visualAnalyser;
    if (!analyser) {
      this.#drawIdle(width, height);
      return;
    }

    if (!this.#frequencyData || this.#frequencyData.length !== analyser.frequencyBinCount) {
      this.#frequencyData = new Uint8Array(analyser.frequencyBinCount);
      this.#waveData = new Uint8Array(analyser.fftSize);
    }

    analyser.getByteFrequencyData(this.#frequencyData);
    analyser.getByteTimeDomainData(this.#waveData);

    // Un micro capte beaucoup moins fort que la sortie: la sensibilite compense
    const boost = this.#engine.micActive ? this.#engine.micSensitivity / 2 : 1;

    // Barres: on n'utilise que le debut du spectre, ou se trouve l'energie musicale
    const usable = Math.floor(this.#frequencyData.length / 4);
    const step = Math.floor(usable / BAR_COUNT);
    const barWidth = width / BAR_COUNT;

    context.fillStyle = GOLD;
    for (let i = 0; i < BAR_COUNT; i++) {
      const value = Math.min(1, (this.#frequencyData[i * step] / 255) * boost);
      const barHeight = value * height * 0.9;
      context.globalAlpha = 0.35 + value * 0.65;
      context.fillRect(i * barWidth + 1, height - barHeight, barWidth - 2, barHeight);
    }
    context.globalAlpha = 1;

    // Courbe d'onde par dessus
    context.strokeStyle = GOLD_LIGHT;
    context.lineWidth = 2;
    context.beginPath();
    for (let i = 0; i < this.#waveData.length; i++) {
      const x = (i / this.#waveData.length) * width;
      const y = (this.#waveData[i] / 255) * height;
      if (i === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
    }
    context.stroke();
  }

  // Ligne plate tant que l'audio n'a pas demarre
  #drawIdle(width, height) {
    this.#context.strokeStyle = GOLD;
    this.#context.lineWidth = 1;
    this.#context.beginPath();
    this.#context.moveTo(0, height / 2);
    this.#context.lineTo(width, height / 2);
    this.#context.stroke();
  }
}
