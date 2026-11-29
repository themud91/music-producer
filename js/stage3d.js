// Stage3D: scene commune (rendu, camera, souris) qui heberge les scenes 3D
// Chaque scene (NeuralNetwork, Galaxy) expose: group, pulse(midi), burst(strength), update(energy, dt).
// Le stage mesure l'energie du son et la donne a la scene active.

import * as THREE from '../vendor/three.module.js';
import { NeuralNetwork } from './neural.js';
import { Galaxy } from './galaxy.js';

const MIN_ZOOM = 4;
const MAX_ZOOM = 20;
const DEFAULT_ZOOM = 12.5;
const MAX_TILT = 1.3;
const BASS_BINS = 8;
const ENERGY_BINS = 128;

// Detection d'attaques avec le micro
const ONSET_COOLDOWN_MS = 120;
const PITCH_MIN_BIN = 4;
const PITCH_MAX_BIN = 180;

export class Stage3D {
  #container;
  #engine;
  #renderer = null;
  #scene = null;
  #camera = null;
  #root = null;
  #scenes = {};
  #current = null;
  #active = false;
  #lastFrame = 0;
  #frequencyData = null;
  #lastOnset = 0;

  // Rotation donnee par la souris, en plus de la rotation automatique de chaque scene
  #rotationX = 0;
  #rotationY = 0;
  #spin = 0;
  #dragging = false;
  #lastPointer = { x: 0, y: 0 };

  #energy = { level: 0, bass: 0 };

  constructor(container, engine) {
    this.#container = container;
    this.#engine = engine;

    try {
      this.#init();
    } catch {
      // WebGL indisponible: on laisse le conteneur vide
      this.#renderer = null;
    }
  }

  #init() {
    this.#renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.#container.appendChild(this.#renderer.domElement);

    this.#scene = new THREE.Scene();
    this.#camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
    this.#camera.position.z = DEFAULT_ZOOM;

    this.#root = new THREE.Group();
    this.#scene.add(this.#root);

    this.#scenes = {
      network: new NeuralNetwork(),
      galaxy: new Galaxy()
    };
    Object.values(this.#scenes).forEach((scene) => {
      scene.group.visible = false;
      this.#root.add(scene.group);
    });
    this.setScene('network');

    this.#bindMouse(this.#renderer.domElement);
    this.resize();
  }

  // Glisser pour tourner (avec inertie), molette pour le zoom, double clic pour recentrer
  #bindMouse(canvas) {
    canvas.style.cursor = 'grab';
    canvas.style.touchAction = 'none';

    canvas.addEventListener('pointerdown', (event) => {
      this.#dragging = true;
      this.#spin = 0;
      this.#lastPointer = { x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = 'grabbing';
    });

    canvas.addEventListener('pointermove', (event) => {
      if (!this.#dragging) {
        return;
      }

      const dx = event.clientX - this.#lastPointer.x;
      const dy = event.clientY - this.#lastPointer.y;
      this.#lastPointer = { x: event.clientX, y: event.clientY };

      this.#rotationY += dx * 0.008;
      this.#rotationX = Math.max(-MAX_TILT, Math.min(MAX_TILT, this.#rotationX + dy * 0.008));
      this.#spin = dx * 0.008;
    });

    const release = () => {
      this.#dragging = false;
      canvas.style.cursor = 'grab';
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);

    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      const next = this.#camera.position.z + event.deltaY * 0.01;
      this.#camera.position.z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
    }, { passive: false });

    canvas.addEventListener('dblclick', () => {
      this.#rotationX = 0;
      this.#rotationY = 0;
      this.#spin = 0;
      this.#camera.position.z = DEFAULT_ZOOM;
    });
  }

  setScene(name) {
    if (!this.#scenes[name]) {
      return;
    }

    Object.entries(this.#scenes).forEach(([key, scene]) => {
      scene.group.visible = key === name;
    });
    this.#current = this.#scenes[name];
  }

  resize() {
    if (!this.#renderer) {
      return;
    }

    const width = this.#container.clientWidth || 1;
    const height = this.#container.clientHeight || 1;
    this.#renderer.setSize(width, height);
    this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();
  }

  setActive(active) {
    if (!this.#renderer || active === this.#active) {
      return;
    }

    this.#active = active;
    if (active) {
      this.resize();
      this.#lastFrame = performance.now();
      this.#loop();
    }
  }

  pulse(midi) {
    this.#current?.pulse(midi);
  }

  // Un coup de batterie. name sert a doser la force du coup.
  drum(name) {
    const strengths = { kick: 1, snare: 0.6, hat: 0.25, openhat: 0.4 };
    this.#current?.burst(strengths[name] ?? 0.5);
  }

  // Volume reel de la musique, mesure sur l'analyseur audio (sortie ou micro)
  #measureEnergy() {
    const analyser = this.#engine.visualAnalyser;
    if (!analyser) {
      this.#energy.level *= 0.9;
      this.#energy.bass *= 0.9;
      return;
    }

    if (!this.#frequencyData || this.#frequencyData.length !== analyser.frequencyBinCount) {
      this.#frequencyData = new Uint8Array(analyser.frequencyBinCount);
    }
    analyser.getByteFrequencyData(this.#frequencyData);

    let bass = 0;
    for (let i = 0; i < BASS_BINS; i++) {
      bass += this.#frequencyData[i];
    }

    let total = 0;
    for (let i = 0; i < ENERGY_BINS; i++) {
      total += this.#frequencyData[i];
    }

    // Ces facteurs compensent que la musique reste loin du maximum de l'analyseur.
    // Avec le micro, la sensibilite choisie par l'usager remplace le facteur fixe.
    const mic = this.#engine.micActive;
    const levelFactor = mic ? this.#engine.micSensitivity : 3;
    const bassFactor = mic ? this.#engine.micSensitivity / 2 : 1.5;

    const bassNow = Math.min(1, (bass / BASS_BINS / 255) * bassFactor);
    const levelNow = Math.min(1, (total / ENERGY_BINS / 255) * levelFactor);

    if (mic) {
      this.#reactToMic(levelNow);
    }

    // Montee rapide, descente lente, pour un mouvement plus doux
    this.#energy.bass = Math.max(bassNow, this.#energy.bass * 0.9);
    this.#energy.level = Math.max(levelNow, this.#energy.level * 0.92);
  }

  // Avec le micro, detecte les attaques (hausse brusque du volume): chacune declenche
  // un neurone ou un secteur de la galaxie selon la hauteur dominante captee.
  #reactToMic(levelNow) {
    const now = performance.now();
    const isOnset = levelNow > this.#energy.level * 1.4 + 0.05;

    if (!isOnset || now - this.#lastOnset < ONSET_COOLDOWN_MS) {
      return;
    }
    this.#lastOnset = now;

    // Hauteur dominante: le plus fort des bins entre ~80 Hz et ~4 kHz
    let strongest = PITCH_MIN_BIN;
    for (let i = PITCH_MIN_BIN; i < PITCH_MAX_BIN; i++) {
      if (this.#frequencyData[i] > this.#frequencyData[strongest]) {
        strongest = i;
      }
    }

    const hz = (strongest * this.#engine.context.sampleRate) / (this.#engine.visualAnalyser.fftSize);
    const midi = Math.round(69 + 12 * Math.log2(hz / 440));

    this.pulse(midi);
    this.#current?.burst(Math.min(1, levelNow));
  }

  #loop() {
    if (!this.#active) {
      return;
    }

    const now = performance.now();
    const dt = Math.min((now - this.#lastFrame) / 1000, 0.1);
    this.#lastFrame = now;

    this.#measureEnergy();

    // Inertie apres avoir relache la souris
    if (!this.#dragging) {
      this.#rotationY += this.#spin;
      this.#spin *= 0.95;
    }
    this.#root.rotation.set(this.#rotationX, this.#rotationY, 0);

    // L'ensemble gonfle avec les graves
    this.#root.scale.setScalar(1 + this.#energy.bass * 0.12);

    this.#current.update(this.#energy, dt);
    this.#renderer.render(this.#scene, this.#camera);
    requestAnimationFrame(() => this.#loop());
  }
}
