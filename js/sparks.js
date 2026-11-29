// Sparks: etincelles dorees qui montent depuis une touche, sur un canvas superpose au piano

const GOLD = '212, 175, 55';
const GRAVITY = -0.02;

export class Sparks {
  #canvas;
  #context;
  #particles = [];
  #running = false;

  constructor(canvas) {
    this.#canvas = canvas;
    this.#context = canvas.getContext('2d');
  }

  resize() {
    const ratio = window.devicePixelRatio || 1;
    const rect = this.#canvas.getBoundingClientRect();
    this.#canvas.width = Math.max(1, Math.floor(rect.width * ratio));
    this.#canvas.height = Math.max(1, Math.floor(rect.height * ratio));
    this.#context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  // x et y en pixels CSS, relatifs au canvas
  emit(x, y) {
    for (let i = 0; i < 10; i++) {
      this.#particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 1.6,
        vy: -1 - Math.random() * 2,
        life: 1,
        size: 1.5 + Math.random() * 2
      });
    }

    if (!this.#running) {
      this.#running = true;
      requestAnimationFrame(() => this.#loop());
    }
  }

  #loop() {
    const rect = this.#canvas.getBoundingClientRect();
    this.#context.clearRect(0, 0, rect.width, rect.height);

    this.#particles = this.#particles.filter((particle) => particle.life > 0);

    this.#particles.forEach((particle) => {
      particle.x += particle.vx;
      particle.y += particle.vy;
      particle.vy += GRAVITY;
      particle.life -= 0.02;

      this.#context.fillStyle = `rgba(${GOLD}, ${Math.max(particle.life, 0)})`;
      this.#context.beginPath();
      this.#context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      this.#context.fill();
    });

    if (this.#particles.length > 0) {
      requestAnimationFrame(() => this.#loop());
    } else {
      this.#running = false;
    }
  }
}
