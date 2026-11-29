// NeuralNetwork: scene de reseau de neurones dore
// Chaque note active un neurone, puis l'impulsion voyage de voisin en voisin en laissant une estelle.
// Le reseau pulse avec le volume de la musique (voir update).

import * as THREE from '../vendor/three.module.js';
import { getDotTexture } from './sprites.js';

const NODE_COUNT = 150;
const NEIGHBORS = 3;
const PROPAGATION_DEPTH = 3;
const TRAVEL_MS = 140;
const DECAY = 0.96;

const MAX_TRAVELERS = 48;
const TRAIL_POINTS = 5;

const DIM = new THREE.Color('#4a3a10');
const BRIGHT = new THREE.Color('#fff2b0');

export class NeuralNetwork {
  group = new THREE.Group();

  #positions = [];
  #neighbors = [];
  #edges = [];
  #activation = new Float32Array(NODE_COUNT);

  #nodeColors = null;
  #lineColors = null;
  #nodePoints = null;
  #lines = null;

  #travelers = [];
  #travelerPositions = new Float32Array(MAX_TRAVELERS * TRAIL_POINTS * 3);
  #travelerColors = new Float32Array(MAX_TRAVELERS * TRAIL_POINTS * 3);
  #travelerPoints = null;

  constructor() {
    this.#buildNetwork();
    this.#buildTravelers();
  }

  #buildNetwork() {
    // Neurones repartis au hasard dans une sphere
    for (let i = 0; i < NODE_COUNT; i++) {
      const direction = new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5
      ).normalize();
      this.#positions.push(direction.multiplyScalar(2 + Math.random() * 3));
    }

    // Chaque neurone se relie a ses plus proches voisins
    const edgeKeys = new Set();
    const neighborSets = this.#positions.map(() => new Set());

    this.#positions.forEach((position, i) => {
      const nearest = this.#positions
        .map((other, j) => ({ j, distance: position.distanceToSquared(other) }))
        .filter(({ j }) => j !== i)
        .sort((a, b) => a.distance - b.distance)
        .slice(0, NEIGHBORS);

      nearest.forEach(({ j }) => {
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (!edgeKeys.has(key)) {
          edgeKeys.add(key);
          this.#edges.push([i, j]);
        }
        neighborSets[i].add(j);
        neighborSets[j].add(i);
      });
    });

    this.#neighbors = neighborSets.map((set) => [...set]);

    // Points (neurones)
    const pointPositions = new Float32Array(NODE_COUNT * 3);
    this.#positions.forEach((p, i) => p.toArray(pointPositions, i * 3));
    this.#nodeColors = new Float32Array(NODE_COUNT * 3);

    const pointGeometry = new THREE.BufferGeometry();
    pointGeometry.setAttribute('position', new THREE.BufferAttribute(pointPositions, 3));
    pointGeometry.setAttribute('color', new THREE.BufferAttribute(this.#nodeColors, 3));
    this.#nodePoints = new THREE.Points(
      pointGeometry,
      new THREE.PointsMaterial({
        size: 0.3,
        map: getDotTexture(),
        vertexColors: true,
        sizeAttenuation: true,
        transparent: true,
        depthWrite: false
      })
    );
    this.group.add(this.#nodePoints);

    // Lignes (connexions)
    const linePositions = new Float32Array(this.#edges.length * 6);
    this.#edges.forEach(([a, b], i) => {
      this.#positions[a].toArray(linePositions, i * 6);
      this.#positions[b].toArray(linePositions, i * 6 + 3);
    });
    this.#lineColors = new Float32Array(this.#edges.length * 6);

    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    lineGeometry.setAttribute('color', new THREE.BufferAttribute(this.#lineColors, 3));
    this.#lines = new THREE.LineSegments(
      lineGeometry,
      new THREE.LineBasicMaterial({ vertexColors: true })
    );
    this.group.add(this.#lines);

    this.#updateColors();
  }

  // Points lumineux qui voyagent le long des connexions, avec une queue de points plus pales
  #buildTravelers() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.#travelerPositions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.#travelerColors, 3));

    this.#travelerPoints = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        size: 0.24,
        map: getDotTexture(),
        vertexColors: true,
        sizeAttenuation: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.#travelerPoints.frustumCulled = false;
    this.group.add(this.#travelerPoints);
  }

  // Active le neurone associe a la note, puis propage l'impulsion
  pulse(midi) {
    this.#fire((midi * 7) % NODE_COUNT, 0, new Set());
  }

  // Un coup de batterie allume plusieurs neurones au hasard, selon sa force (0 a 1)
  burst(strength) {
    const count = 1 + Math.round(strength * 5);
    for (let i = 0; i < count; i++) {
      this.#fire(Math.floor(Math.random() * NODE_COUNT), 1, new Set());
    }
  }

  #fire(node, depth, visited) {
    visited.add(node);
    this.#activation[node] = 1;

    if (depth >= PROPAGATION_DEPTH) {
      return;
    }

    const targets = this.#neighbors[node].filter((next) => !visited.has(next));
    targets.forEach((next) => this.#spawnTraveler(node, next));

    setTimeout(() => {
      targets.forEach((next) => {
        if (!visited.has(next)) {
          this.#fire(next, depth + 1, visited);
        }
      });
    }, TRAVEL_MS);
  }

  #spawnTraveler(from, to) {
    if (this.#travelers.length >= MAX_TRAVELERS) {
      this.#travelers.shift();
    }
    this.#travelers.push({ from, to, start: performance.now() });
  }

  // energy.level (0 a 1) vient du volume reel de la musique
  update(energy) {
    this.group.rotation.y += 0.0025 + energy.level * 0.02;
    this.group.rotation.x += 0.001;

    for (let i = 0; i < NODE_COUNT; i++) {
      this.#activation[i] *= DECAY;
    }

    this.#nodePoints.material.size = 0.3 + energy.level * 0.2;

    this.#updateColors();
    this.#updateTravelers();
  }

  #updateColors() {
    const color = new THREE.Color();

    for (let i = 0; i < NODE_COUNT; i++) {
      color.copy(DIM).lerp(BRIGHT, this.#activation[i]);
      color.toArray(this.#nodeColors, i * 3);
    }

    this.#edges.forEach(([a, b], i) => {
      const level = Math.max(this.#activation[a], this.#activation[b]);
      color.copy(DIM).multiplyScalar(0.6).lerp(BRIGHT, level);
      color.toArray(this.#lineColors, i * 6);
      color.toArray(this.#lineColors, i * 6 + 3);
    });

    this.#nodePoints.geometry.attributes.color.needsUpdate = true;
    this.#lines.geometry.attributes.color.needsUpdate = true;
  }

  #updateTravelers() {
    const now = performance.now();
    this.#travelers = this.#travelers.filter((t) => now - t.start < TRAVEL_MS);

    this.#travelerColors.fill(0);

    this.#travelers.forEach((traveler, slot) => {
      const progress = (now - traveler.start) / TRAVEL_MS;
      const from = this.#positions[traveler.from];
      const to = this.#positions[traveler.to];

      for (let j = 0; j < TRAIL_POINTS; j++) {
        // Chaque point de la queue est un peu en arriere du precedent
        const t = Math.max(0, progress - j * 0.1);
        const index = (slot * TRAIL_POINTS + j) * 3;

        this.#travelerPositions[index] = from.x + (to.x - from.x) * t;
        this.#travelerPositions[index + 1] = from.y + (to.y - from.y) * t;
        this.#travelerPositions[index + 2] = from.z + (to.z - from.z) * t;

        const brightness = 1 - j / TRAIL_POINTS;
        this.#travelerColors[index] = BRIGHT.r * brightness;
        this.#travelerColors[index + 1] = BRIGHT.g * brightness;
        this.#travelerColors[index + 2] = BRIGHT.b * brightness;
      }
    });

    this.#travelerPoints.geometry.attributes.position.needsUpdate = true;
    this.#travelerPoints.geometry.attributes.color.needsUpdate = true;
  }
}
