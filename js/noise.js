// Noise: buffer de bruit blanc partage (batterie, vent, ocean, souffle de la flute)
// Il est cree une seule fois par contexte audio, car il est long a remplir.

const NOISE_SECONDS = 2;
const cache = new WeakMap();

export function getNoiseBuffer(context) {
  if (cache.has(context)) {
    return cache.get(context);
  }

  const length = context.sampleRate * NOISE_SECONDS;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  cache.set(context, buffer);
  return buffer;
}
