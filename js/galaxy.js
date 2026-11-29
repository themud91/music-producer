// Galaxy: scene de milliers de particules dorees qui tournent en spirale
// Une note pousse les particules d'un secteur de la galaxie, un coup de batterie les pousse toutes.
// Les particules reviennent ensuite vers leur orbite, comme sur un ressort.

import * as THREE from '../vendor/three.module.js';
import { getDotTexture } from './sprites.js';

const COUNT = 5000;
const ARMS = 3;
const MAX_RADIUS = 6;
const SECTORS = 24;
const SECTOR_WIDTH = 0.5;
const KICK_DECAY = 0.94;
const GLOW_DECAY = 0.95;

const DIM = new THREE.Color('#5c4710');
const BRIGHT = new THREE.Color('#fff2b0');

export class Galaxy {
  group = new THREE.Group();

  #radius = new Float32Array(COUNT);
  #angle = new Float32Array(COUNT);
  #speed = new Float32Array(COUNT);
  #height = new Float32Array(COUNT);
  #kick = new Float32Array(COUNT);
  #glow = new Float32Array(COUNT);

  #positions = new Float32Array(COUNT * 3);
  #colors = new Float32Array(COUNT * 3);
  #points = null;
  #time = 0;

  constructor() {
    for (let i = 0; i < COUNT; i++) {
      const radius = 0.4 + Math.pow(Math.random(), 0.7) * MAX_RADIUS;
      const arm = (i % ARMS) * ((Math.PI * 2) / ARMS);

      this.#radius[i] = radius;
      // Les bras en spirale viennent de l'angle qui augmente avec le rayon
      this.#angle[i] = arm + radius * 0.6 + (Math.random() - 0.5) * 0.6;
      this.#speed[i] = 0.5 / (0.6 + radius * 0.5);
      this.#height[i] = (Math.random() - 0.5) * 0.5 * (1 - radius / (MAX_RADIUS + 1));
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.#positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.#colors, 3));

    this.#points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 0.09,
        map: getDotTexture(),
        vertexColors: true,
        sizeAttenuation: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.#points.frustumCulled = false;
    this.group.add(this.#points);

    // Vue inclinee, pour voir le disque en perspective
    this.group.rotation.x = 1.0;
  }

  // La note choisit un secteur de la galaxie selon sa hauteur
  pulse(midi) {
    const center = ((midi % SECTORS) / SECTORS) * Math.PI * 2;

    for (let i = 0; i < COUNT; i++) {
      const normalized = ((this.#angle[i] % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      let distance = Math.abs(normalized - center);
      distance = Math.min(distance, Math.PI * 2 - distance);

      if (distance < SECTOR_WIDTH) {
        const weight = 1 - distance / SECTOR_WIDTH;
        this.#kick[i] += weight * 0.8;
        this.#glow[i] = Math.max(this.#glow[i], weight);
      }
    }
  }

  // Un coup de batterie pousse toutes les particules, selon sa force (0 a 1)
  burst(strength) {
    for (let i = 0; i < COUNT; i++) {
      this.#kick[i] += strength * (0.5 + Math.random());
      this.#glow[i] = Math.max(this.#glow[i], strength);
    }
  }

  // energy.level (0 a 1) vient du volume reel de la musique, dt en secondes
  update(energy, dt) {
    this.#time += dt;
    this.group.rotation.y += dt * (0.05 + energy.level * 0.4);

    const color = new THREE.Color();

    for (let i = 0; i < COUNT; i++) {
      this.#angle[i] += this.#speed[i] * dt * (1 + energy.level * 3);
      this.#kick[i] *= KICK_DECAY;
      this.#glow[i] *= GLOW_DECAY;

      const radius = this.#radius[i] + this.#kick[i];
      const angle = this.#angle[i];
      const wave = Math.sin(angle * 3 + this.#time) * 0.04 * energy.level;

      this.#positions[i * 3] = Math.cos(angle) * radius;
      this.#positions[i * 3 + 1] = this.#height[i] + wave;
      this.#positions[i * 3 + 2] = Math.sin(angle) * radius;

      const brightness = Math.min(1, this.#glow[i] + energy.level * 0.3);
      color.copy(DIM).lerp(BRIGHT, brightness);
      color.toArray(this.#colors, i * 3);
    }

    this.#points.geometry.attributes.position.needsUpdate = true;
    this.#points.geometry.attributes.color.needsUpdate = true;
  }
}
