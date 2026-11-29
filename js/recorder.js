// Recorder: enregistre ce que l'usager joue (evenements) et le son final (PCM)
//
// Les evenements servent a rejouer et a boucler: on les renvoie au callback onEvent.
// Le PCM sert a exporter un fichier .wav du son reellement entendu pendant l'enregistrement.
// Il est capte par un AudioWorklet (voir recorder-worklet.js).

export class Recorder {
  #engine;
  #onEvent;
  #onStateChange;
  #events = [];
  #duration = 0;
  #startTime = 0;
  #timers = [];
  #recording = false;
  #playing = false;
  #loop = false;

  #processor = null;
  #silence = null;
  #workletLoaded = false;
  #chunks = [[], []];

  // onEvent(event) recoit chaque evenement a la lecture
  // onStateChange() est appele quand l'etat (enregistre, lit) change
  constructor(engine, onEvent, onStateChange) {
    this.#engine = engine;
    this.#onEvent = onEvent;
    this.#onStateChange = onStateChange;
  }

  get recording() {
    return this.#recording;
  }

  get playing() {
    return this.#playing;
  }

  get hasTake() {
    return this.#duration > 0;
  }

  set loop(value) {
    this.#loop = value;
  }

  // Ajoute un evenement a la prise en cours, s'il y en a une
  record(event) {
    if (this.#recording) {
      this.#events.push({ ...event, t: performance.now() - this.#startTime });
    }
  }

  async start() {
    this.stopPlayback();

    // Le module de capture se charge une seule fois, la premiere fois
    await this.#loadWorklet();

    this.#events = [];
    this.#duration = 0;
    this.#chunks = [[], []];
    this.#startTime = performance.now();
    this.#recording = true;
    this.#startCapture();
    this.#onStateChange();
  }

  stop() {
    if (!this.#recording) {
      return;
    }

    this.#duration = performance.now() - this.#startTime;
    this.#recording = false;
    this.#stopCapture();
    this.#onStateChange();
  }

  play() {
    if (!this.hasTake || this.#recording) {
      return;
    }

    this.#playing = true;
    this.#scheduleCycle();
    this.#onStateChange();
  }

  #scheduleCycle() {
    this.#events.forEach((event) => {
      this.#timers.push(setTimeout(() => this.#onEvent(event), event.t));
    });

    this.#timers.push(
      setTimeout(() => {
        this.#timers = [];
        if (this.#loop) {
          this.#scheduleCycle();
        } else {
          this.stopPlayback();
        }
      }, this.#duration)
    );
  }

  stopPlayback() {
    this.#timers.forEach(clearTimeout);
    this.#timers = [];

    if (this.#playing) {
      this.#playing = false;
      this.#onEvent({ type: 'release-all' });
      this.#onStateChange();
    }
  }

  clear() {
    this.stopPlayback();
    this.#events = [];
    this.#duration = 0;
    this.#chunks = [[], []];
    this.#onStateChange();
  }

  async #loadWorklet() {
    if (this.#workletLoaded) {
      return;
    }

    const context = this.#engine.ensure();
    await context.audioWorklet.addModule(new URL('./recorder-worklet.js', import.meta.url));
    this.#workletLoaded = true;
  }

  // Capture du son final: on branche le worklet sur le recordBus
  #startCapture() {
    const context = this.#engine.ensure();

    this.#processor = new AudioWorkletNode(context, 'capture-processor', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2]
    });
    this.#processor.port.onmessage = (event) => {
      this.#chunks[0].push(event.data[0]);
      this.#chunks[1].push(event.data[1]);
    };

    // Un noeud doit etre relie a la sortie pour tourner, on utilise un gain nul
    this.#silence = context.createGain();
    this.#silence.gain.value = 0;

    this.#engine.recordBus.connect(this.#processor);
    this.#processor.connect(this.#silence);
    this.#silence.connect(context.destination);
  }

  #stopCapture() {
    this.#processor.port.onmessage = null;
    this.#engine.recordBus.disconnect(this.#processor);
    this.#processor.disconnect();
    this.#silence.disconnect();
    this.#processor = null;
    this.#silence = null;
  }

  // Retourne un Blob .wav 16 bits stereo, ou null s'il n'y a rien d'enregistre
  exportWav() {
    const left = Recorder.#merge(this.#chunks[0]);
    const right = Recorder.#merge(this.#chunks[1]);

    if (left.length === 0) {
      return null;
    }

    const sampleRate = this.#engine.context.sampleRate;
    const dataSize = left.length * 4;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    Recorder.#writeText(view, 0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    Recorder.#writeText(view, 8, 'WAVE');
    Recorder.#writeText(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 2, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 4, true);
    view.setUint16(32, 4, true);
    view.setUint16(34, 16, true);
    Recorder.#writeText(view, 36, 'data');
    view.setUint32(40, dataSize, true);

    let offset = 44;
    for (let i = 0; i < left.length; i++) {
      view.setInt16(offset, Recorder.#toInt16(left[i]), true);
      view.setInt16(offset + 2, Recorder.#toInt16(right[i]), true);
      offset += 4;
    }

    return new Blob([buffer], { type: 'audio/wav' });
  }

  static #merge(chunks) {
    const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const result = new Float32Array(total);
    let offset = 0;
    chunks.forEach((chunk) => {
      result.set(chunk, offset);
      offset += chunk.length;
    });
    return result;
  }

  static #toInt16(sample) {
    const clamped = Math.max(-1, Math.min(1, sample));
    return clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }

  static #writeText(view, offset, text) {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  }
}
