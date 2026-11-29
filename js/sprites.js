// Sprites: texture ronde a bord doux, pour que les points 3D soient des disques lumineux et non des carres

import * as THREE from '../vendor/three.module.js';

let dotTexture = null;

// La texture est creee une seule fois et partagee par toutes les scenes
export function getDotTexture() {
  if (dotTexture) {
    return dotTexture;
  }

  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;

  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.4, 'rgba(255, 255, 255, 0.9)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);

  dotTexture = new THREE.CanvasTexture(canvas);
  return dotTexture;
}
