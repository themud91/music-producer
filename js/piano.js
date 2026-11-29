// Piano: construit le clavier a l'ecran (3 octaves) et relaie les clics de souris
//
// Chaque touche a un ecart (offset) en demi-tons a partir du Do de l'octave courante.
// Les offsets vont de 0 a 36 sans trou, donc offset sert aussi de rang de la touche.
//
// Clavier de l'ordinateur, disposition standard des logiciels de musique:
//   rangee du bas (Z X C V B N M, noires S D G H J)        offsets 0 a 11
//   rangee du haut (Q W E R T Y U I O P [ ], noires sur les chiffres)   offsets 12 a 31
// Les 5 dernieres touches (offsets 32 a 36) se jouent seulement a la souris.

const OCTAVES = 3;
const BLACK_STEPS = [1, 3, 6, 8, 10];
const TOTAL_SEMITONES = OCTAVES * 12;

// offset -> [code physique de la touche, etiquette affichee]
const KEY_MAP = {
  0: ['KeyZ', 'Z'], 1: ['KeyS', 'S'], 2: ['KeyX', 'X'], 3: ['KeyD', 'D'],
  4: ['KeyC', 'C'], 5: ['KeyV', 'V'], 6: ['KeyG', 'G'], 7: ['KeyB', 'B'],
  8: ['KeyH', 'H'], 9: ['KeyN', 'N'], 10: ['KeyJ', 'J'], 11: ['KeyM', 'M'],
  12: ['KeyQ', 'Q'], 13: ['Digit2', '2'], 14: ['KeyW', 'W'], 15: ['Digit3', '3'],
  16: ['KeyE', 'E'], 17: ['KeyR', 'R'], 18: ['Digit5', '5'], 19: ['KeyT', 'T'],
  20: ['Digit6', '6'], 21: ['KeyY', 'Y'], 22: ['Digit7', '7'], 23: ['KeyU', 'U'],
  24: ['KeyI', 'I'], 25: ['Digit9', '9'], 26: ['KeyO', 'O'], 27: ['Digit0', '0'],
  28: ['KeyP', 'P'], 29: ['BracketLeft', '['], 30: ['Equal', '='], 31: ['BracketRight', ']']
};

// Toutes les touches du piano. Celles sans entree dans KEY_MAP n'ont pas de touche du clavier.
export const KEYS = Array.from({ length: TOTAL_SEMITONES + 1 }, (_, offset) => {
  const [code, label] = KEY_MAP[offset] ?? [`Mouse${offset}`, ''];
  return { code, label, offset, black: BLACK_STEPS.includes(offset % 12) };
});

export class Piano {
  #container;
  #elements = new Map();

  // onPress(code) et onRelease(code) sont appeles par les clics de souris
  constructor(container, onPress, onRelease) {
    this.#container = container;

    const whiteCount = KEYS.filter((key) => !key.black).length;
    const whiteWidth = 100 / whiteCount;
    const blackWidth = whiteWidth * 0.6;
    let whitesSoFar = 0;

    KEYS.forEach((key) => {
      const element = document.createElement('div');
      element.className = key.black ? 'key black' : 'key white';
      element.textContent = key.label;

      if (key.black) {
        // La touche noire se place a cheval entre la blanche precedente et la suivante
        element.style.left = `${whitesSoFar * whiteWidth - blackWidth / 2}%`;
        element.style.width = `${blackWidth}%`;
      } else {
        whitesSoFar++;
      }

      element.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        element.setPointerCapture(event.pointerId);
        onPress(key.code);
      });
      element.addEventListener('pointerup', () => onRelease(key.code));
      element.addEventListener('pointercancel', () => onRelease(key.code));

      this.#elements.set(key.code, element);
      container.appendChild(element);
    });
  }

  setActive(code, active) {
    this.#elements.get(code).classList.toggle('active', active);
  }

  // Centre haut de la touche, en pixels relatifs au conteneur (origine des etincelles)
  keyOrigin(code) {
    const keyRect = this.#elements.get(code).getBoundingClientRect();
    const containerRect = this.#container.getBoundingClientRect();
    return {
      x: keyRect.left - containerRect.left + keyRect.width / 2,
      y: keyRect.top - containerRect.top + 10
    };
  }
}
