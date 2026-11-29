// Pluck: algorithme de Karplus-Strong, une corde pincee simulee
//
// On remplit une courte ligne a retard avec du bruit, puis on la lit en boucle.
// A chaque tour, chaque valeur est remplacee par la moyenne de deux voisines, ce qui
// adoucit le son et le fait mourir comme une vraie corde.
// La longueur de la ligne (la periode) fixe la hauteur de la note.

// Le filtre de moyenne ajoute un demi echantillon de retard a la periode
const FILTER_DELAY = 0.5;

// Retourne le buffer et la frequence qu'il produit reellement.
// La periode est un nombre entier d'echantillons, donc la hauteur est un peu fausse:
// l'appelant corrige avec playbackRate.
export function createPluckBuffer(context, period, { decay, seconds }) {
  const sampleRate = context.sampleRate;
  const length = Math.floor(sampleRate * seconds);
  const buffer = context.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  const line = new Float32Array(period);
  for (let i = 0; i < period; i++) {
    line[i] = Math.random() * 2 - 1;
  }

  let index = 0;
  for (let i = 0; i < length; i++) {
    const next = (index + 1) % period;
    const value = line[index];

    data[i] = value;
    line[index] = (value + line[next]) * 0.5 * decay;
    index = next;
  }

  return { buffer, frequency: sampleRate / (period + FILTER_DELAY) };
}

// Periode entiere (en echantillons) la plus proche pour une frequence voulue
export function pluckPeriod(context, frequency) {
  return Math.max(2, Math.round(context.sampleRate / frequency - FILTER_DELAY));
}
