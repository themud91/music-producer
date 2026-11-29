// Worklet de capture: tourne dans le fil audio et renvoie le son par blocs au fil principal
// Les blocs de 128 echantillons sont regroupes pour limiter le nombre de messages.

const BLOCK_FRAMES = 4096;

class CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.left = new Float32Array(BLOCK_FRAMES);
    this.right = new Float32Array(BLOCK_FRAMES);
    this.filled = 0;
  }

  process(inputs) {
    const input = inputs[0];

    if (input.length > 0) {
      const frames = input[0].length;
      const rightChannel = input[1] ?? input[0];

      this.left.set(input[0], this.filled);
      this.right.set(rightChannel, this.filled);
      this.filled += frames;

      if (this.filled + frames > BLOCK_FRAMES) {
        this.port.postMessage([this.left.slice(0, this.filled), this.right.slice(0, this.filled)]);
        this.filled = 0;
      }
    }

    return true;
  }
}

registerProcessor('capture-processor', CaptureProcessor);
