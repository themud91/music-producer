// main: orchestre l'interface. Capte le clavier et la souris, puis appelle les modules.

import { AudioEngine } from './engine.js';
import { Synth } from './synth.js';
import { PRESETS, DEFAULT_PRESET } from './presets.js';
import { Piano, KEYS } from './piano.js';
import { SCALES, CHORDS, NOTE_NAMES, scaleSemitones } from './theory.js';
import { Drums, DRUM_NAMES } from './drums.js';
import { Transport, TICKS_PER_BEAT } from './transport.js';
import { Arpeggiator, ARP_PATTERNS, ARP_RATES } from './arpeggiator.js';
import { Metronome } from './metronome.js';
import { Sequencer } from './sequencer.js';
import { Recorder } from './recorder.js';
import { Visualizer } from './visualizer.js';
import { Sparks } from './sparks.js';
import { Stage3D } from './stage3d.js';

const MIN_OCTAVE = 1;
const MAX_OCTAVE = 5;

// Au dela de cette note les sons sont inaudibles ou deformes: on les redescend d'une octave
const MAX_MIDI = 108;
const BEND_RANGE_SEMITONES = 2;
const MAX_VIBRATO_CENTS = 60;

// Touches de batterie, dans l'ordre de DRUM_NAMES: fleches bas, gauche, droite, haut
const DRUM_CODES = ['ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp'];

const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------------------
// Modules et etat
// ---------------------------------------------------------------------------

const engine = new AudioEngine();
const synth = new Synth(engine);
const drums = new Drums(engine);
const transport = new Transport(engine);
const metronome = new Metronome(engine);
const sequencer = new Sequencer($('sequencer'), drums, engine);
const visualizer = new Visualizer($('visualizer'), engine);
const sparks = new Sparks($('sparks'));
const stage = new Stage3D($('neurons'), engine);

// Chaque coup de batterie, du clavier ou du sequenceur, fait reagir les visuels
drums.onHit = (name) => stage.drum(name);

let octave = 4;
let scaleKey = 'chromatic';
let rootOffset = 0;
let chordKey = 'off';
let metronomeOn = false;
let sequencerOn = false;
let arpOn = false;

const keyByCode = new Map(KEYS.map((key) => [key.code, key]));

// Notes jouees par touche, pour relacher les bonnes notes meme si l'octave ou l'accord change
const playingByCode = new Map();

// ---------------------------------------------------------------------------
// Jeu des notes
// ---------------------------------------------------------------------------

// Liste des notes MIDI d'une touche, selon la gamme et l'accord choisis
function resolveNotes(key) {
  const base = 12 * (octave + 1);
  const steps = SCALES[scaleKey].steps;
  const root = steps ? rootOffset + scaleSemitones(steps, key.offset) : key.offset;

  return CHORDS[chordKey].intervals.map((interval) => {
    let midi = base + root + interval;
    while (midi > MAX_MIDI) {
      midi -= 12;
    }
    return midi;
  });
}

function startNote(code) {
  if (playingByCode.has(code)) {
    return;
  }

  const notes = resolveNotes(keyByCode.get(code));
  playingByCode.set(code, notes);
  piano.setActive(code, true);

  const origin = piano.keyOrigin(code);
  sparks.emit(origin.x, origin.y);

  // Avec l'arpegiateur, la touche ne sonne pas seule: ses notes vont au motif
  if (arpOn) {
    arp.press(code, notes);
    return;
  }

  notes.forEach((midi) => synth.noteOn(midi, `${code}-${midi}`));
  stage.pulse(notes[0]);

  recorder.record({ type: 'on', notes });
}

function stopNote(code) {
  const notes = playingByCode.get(code);
  if (!notes) {
    return;
  }

  playingByCode.delete(code);
  piano.setActive(code, false);

  if (arpOn) {
    arp.release(code);
    return;
  }

  notes.forEach((midi) => synth.noteOff(`${code}-${midi}`));

  recorder.record({ type: 'off', notes });
}

function stopAllNotes() {
  [...playingByCode.keys()].forEach(stopNote);
}

function hitDrum(index) {
  const name = DRUM_NAMES[index];
  drums.play(name);
  recorder.record({ type: 'drum', name });
}

function changeOctave(delta) {
  const next = octave + delta;
  if (next < MIN_OCTAVE || next > MAX_OCTAVE) {
    return;
  }

  octave = next;
  $('octave-value').textContent = octave;
}

// ---------------------------------------------------------------------------
// Enregistreur
// ---------------------------------------------------------------------------

// Rejoue un evenement enregistre. Les notes de lecture ont leur propre id (prefixe p-).
function handlePlayback(event) {
  switch (event.type) {
    case 'on':
      event.notes.forEach((midi) => synth.noteOn(midi, `p-${midi}`));
      stage.pulse(event.notes[0]);
      break;
    case 'off':
      event.notes.forEach((midi) => synth.noteOff(`p-${midi}`));
      break;
    case 'drum':
      drums.play(event.name);
      break;
    case 'release-all':
      synth.releaseGroup('p-');
      break;
  }
}

function updateRecorderUi() {
  const recording = recorder.recording;
  const playing = recorder.playing;
  const busy = recording || playing;

  $('rec').disabled = busy;
  $('rec-stop').disabled = !busy;
  $('rec-play').disabled = busy || !recorder.hasTake;
  $('rec-clear').disabled = busy || !recorder.hasTake;
  $('rec-export').disabled = busy || !recorder.hasTake;
  $('rec').classList.toggle('recording', recording);

  let status = 'Ready';
  if (recording) {
    status = 'Recording';
  } else if (playing) {
    status = 'Playing';
  } else if (recorder.hasTake) {
    status = 'Take ready';
  }
  $('rec-status').textContent = status;
}

const recorder = new Recorder(engine, handlePlayback, updateRecorderUi);

function downloadTake() {
  const blob = recorder.exportWav();
  if (!blob) {
    return;
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'keyboard-studio-take.wav';
  link.click();
  URL.revokeObjectURL(url);
}

$('rec').addEventListener('click', () => recorder.start());
$('rec-stop').addEventListener('click', () => {
  if (recorder.recording) {
    recorder.stop();
  } else {
    recorder.stopPlayback();
  }
});
$('rec-play').addEventListener('click', () => recorder.play());
$('rec-clear').addEventListener('click', () => recorder.clear());
$('rec-export').addEventListener('click', downloadTake);
$('rec-loop').addEventListener('change', (event) => {
  recorder.loop = event.target.checked;
});

// ---------------------------------------------------------------------------
// Transport: metronome et sequenceur partagent la meme horloge
// ---------------------------------------------------------------------------

// Une note de l'arpegiateur: on previent les visuels et l'enregistreur a l'instant ou elle sonne
function handleArpNote({ midi, start, end }) {
  const context = engine.context;

  setTimeout(() => {
    stage.pulse(midi);
    recorder.record({ type: 'on', notes: [midi] });
  }, Math.max(0, (start - context.currentTime) * 1000));

  setTimeout(() => {
    recorder.record({ type: 'off', notes: [midi] });
  }, Math.max(0, (end - context.currentTime) * 1000));
}

const arp = new Arpeggiator(synth, handleArpNote);

// Le transport compte en ticks (1/12 de temps). Un temps = 12 ticks, une double croche = 3 ticks.
transport.addListener(({ tick, time }) => {
  if (metronomeOn && tick % TICKS_PER_BEAT === 0) {
    metronome.click(time, tick % (TICKS_PER_BEAT * 4) === 0);
  }
});
transport.addListener(({ tick, time }) => {
  if (sequencerOn && tick % 3 === 0) {
    sequencer.onStep({ step: tick / 3, time });
  }
});
transport.addListener((event) => arp.onTick(event));

function syncTransport() {
  if (metronomeOn || sequencerOn || arpOn) {
    transport.start();
  } else {
    transport.stop();
  }
}

function setToggle(button, on, textOn, textOff) {
  button.classList.toggle('selected', on);
  button.textContent = on ? textOn : textOff;
}

$('metronome').addEventListener('click', () => {
  metronomeOn = !metronomeOn;
  setToggle($('metronome'), metronomeOn, 'Metronome on', 'Metronome off');
  syncTransport();
});

$('seq-play').addEventListener('click', () => {
  sequencerOn = !sequencerOn;
  setToggle($('seq-play'), sequencerOn, 'Stop', 'Play');
  if (!sequencerOn) {
    sequencer.clearHighlight();
  }
  syncTransport();
});

$('seq-clear').addEventListener('click', () => sequencer.clear());

// ---------------------------------------------------------------------------
// Arpegiateur
// ---------------------------------------------------------------------------

$('arp-toggle').addEventListener('click', () => {
  // On relache d'abord les touches tenues, dans l'ancien mode, pour ne laisser aucune note coincee
  stopAllNotes();
  arp.clear();
  synth.releaseGroup('arp-');

  arpOn = !arpOn;
  arp.enabled = arpOn;
  setToggle($('arp-toggle'), arpOn, 'Arpeggiator on', 'Arpeggiator off');
  syncTransport();
});

// ---------------------------------------------------------------------------
// Microphone: les visuels suivent le micro au lieu du son du piano
// ---------------------------------------------------------------------------

let meterTimer = null;

// Petit indicateur du niveau du micro, visible dans la barre d'enregistrement:
// permet de voir tout de suite si un signal arrive
function startMeter() {
  const meter = $('mic-meter');
  const fill = $('mic-meter-fill');
  const data = new Uint8Array(engine.micAnalyser.fftSize);

  meter.hidden = false;
  meterTimer = setInterval(() => {
    engine.micAnalyser.getByteTimeDomainData(data);

    let sum = 0;
    for (const value of data) {
      const centered = (value - 128) / 128;
      sum += centered * centered;
    }

    const level = Math.sqrt(sum / data.length);
    fill.style.width = `${Math.min(100, level * 400)}%`;
  }, 80);
}

function stopMeter() {
  clearInterval(meterTimer);
  meterTimer = null;
  $('mic-meter').hidden = true;
}

function showMicState(on) {
  setToggle($('mic-toggle'), on, 'Microphone on', 'Use microphone');
  $('mic-status').textContent = on ? 'Listening' : '';

  if (on) {
    startMeter();
  } else {
    stopMeter();
  }
}

// Le message d'erreur s'affiche aux deux endroits (onglet Visuels et barre d'enregistrement),
// car l'usager peut allumer le micro depuis l'un ou l'autre
function showMicError(error) {
  const messages = {
    NotAllowedError: 'Microphone blocked: allow it in the browser',
    NotFoundError: 'No microphone found',
    NotReadableError: 'Microphone is used by another app',
    SecurityError: 'Microphone needs https or localhost'
  };
  const text = messages[error?.name] ?? 'Microphone unavailable';

  $('mic-status').textContent = text;
  $('rec-status').textContent = text;
}

// Allume le micro. Retourne false si l'acces est refuse ou impossible.
async function startMic() {
  try {
    await engine.startMic();
    showMicState(true);
    return true;
  } catch (error) {
    showMicError(error);
    return false;
  }
}

$('mic-toggle').addEventListener('click', async () => {
  if (engine.micActive) {
    engine.stopMic();
    showMicState(false);
    // Sans micro, il n'y a plus rien a inclure dans l'enregistrement ni a ecouter
    $('rec-mic').checked = false;
    $('mic-monitor').checked = false;
  } else {
    await startMic();
  }
});

// Ecouter le micro en direct: l'allume au besoin, puis le relie a la sortie
$('mic-monitor').addEventListener('change', async (event) => {
  const checkbox = event.target;

  if (!checkbox.checked) {
    engine.setMicMonitoring(false);
    return;
  }

  if (!engine.micActive && !(await startMic())) {
    checkbox.checked = false;
    return;
  }

  engine.setMicMonitoring(true);
});

// Inclure le micro dans l'enregistrement: l'allume au besoin, puis le relie a l'enregistreur
$('rec-mic').addEventListener('change', async (event) => {
  const checkbox = event.target;

  if (!checkbox.checked) {
    engine.setMicRecording(false);
    return;
  }

  if (!engine.micActive && !(await startMic())) {
    checkbox.checked = false;
    return;
  }

  engine.setMicRecording(true);
});

// ---------------------------------------------------------------------------
// Boutons rotatifs (curseurs) et conversions
// ---------------------------------------------------------------------------

// Les curseurs vont de 0 a 100. Ces fonctions les convertissent en vraies valeurs,
// avec une courbe qui donne plus de precision aux petites valeurs.
const MAPS = {
  attack: {
    toValue: (slider) => 0.005 + Math.pow(slider / 100, 2) * 2,
    toSlider: (seconds) => Math.sqrt(Math.max(seconds - 0.005, 0) / 2) * 100,
    format: (seconds) => `${seconds.toFixed(2)} s`
  },
  release: {
    toValue: (slider) => 0.02 + Math.pow(slider / 100, 2) * 3,
    toSlider: (seconds) => Math.sqrt(Math.max(seconds - 0.02, 0) / 3) * 100,
    format: (seconds) => `${seconds.toFixed(2)} s`
  },
  cutoff: {
    toValue: (slider) => 200 * Math.pow(60, slider / 100),
    toSlider: (hz) => (100 * Math.log(hz / 200)) / Math.log(60),
    format: (hz) => `${Math.round(hz)} Hz`
  }
};

function setKnobDisplay(id, text) {
  $(`${id}-out`).textContent = text;
}

// Associe un curseur a une action, et affiche sa valeur
function bindKnob(id, onChange, format) {
  const input = $(id);
  const apply = () => {
    const result = onChange(Number(input.value));
    setKnobDisplay(id, format(result));
  };

  input.addEventListener('input', apply);
  apply();
}

const percent = (value) => `${Math.round(value)}%`;

bindKnob('volume', (v) => {
  engine.setVolume(v / 100);
  return v;
}, percent);

bindKnob('attack', (v) => {
  const seconds = MAPS.attack.toValue(v);
  synth.setAttack(seconds);
  return seconds;
}, MAPS.attack.format);

bindKnob('release', (v) => {
  const seconds = MAPS.release.toValue(v);
  synth.setRelease(seconds);
  return seconds;
}, MAPS.release.format);

bindKnob('cutoff', (v) => {
  const hz = MAPS.cutoff.toValue(v);
  synth.setCutoff(hz);
  return hz;
}, MAPS.cutoff.format);

bindKnob('reverb', (v) => {
  engine.setReverbMix(v / 100);
  return v;
}, percent);

bindKnob('delay-mix', (v) => {
  engine.setDelayMix(v / 100);
  return v;
}, percent);

bindKnob('delay-time', (v) => {
  engine.setDelayTime(v / 1000);
  return v;
}, (v) => `${Math.round(v)} ms`);

bindKnob('delay-feedback', (v) => {
  engine.setDelayFeedback(v / 100);
  return v;
}, percent);

bindKnob('mic-sensitivity', (v) => {
  engine.micSensitivity = v;
  return v;
}, (v) => `x${v}`);

bindKnob('arp-gate', (v) => {
  arp.gate = v / 100;
  return v;
}, percent);

bindKnob('arp-swing', (v) => {
  arp.swing = v / 100;
  return v;
}, percent);

bindKnob('tempo', (v) => {
  transport.tempo = v;
  return v;
}, (v) => `${Math.round(v)} BPM`);

// ---------------------------------------------------------------------------
// Presets, gammes et accords
// ---------------------------------------------------------------------------

function fillSelect(select, entries, labelOf) {
  Object.entries(entries).forEach(([key, value]) => {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = labelOf(value);
    select.appendChild(option);
  });
}

function loadPreset(key) {
  const preset = PRESETS[key];
  synth.setPreset(preset);

  // Les curseurs refletent les reglages du preset
  [
    ['attack', preset.attack],
    ['release', preset.release],
    ['cutoff', preset.cutoff]
  ].forEach(([id, value]) => {
    $(id).value = MAPS[id].toSlider(value);
    setKnobDisplay(id, MAPS[id].format(value));
  });
}

// La liste des sons est groupee par categorie (optgroup)
function fillPresetSelect(select) {
  const groups = new Map();

  Object.entries(PRESETS).forEach(([key, preset]) => {
    if (!groups.has(preset.group)) {
      const group = document.createElement('optgroup');
      group.label = preset.group;
      groups.set(preset.group, group);
      select.appendChild(group);
    }

    const option = document.createElement('option');
    option.value = key;
    option.textContent = preset.label;
    groups.get(preset.group).appendChild(option);
  });
}

fillPresetSelect($('preset'));
$('preset').value = DEFAULT_PRESET;
$('preset').addEventListener('change', (event) => {
  loadPreset(event.target.value);
});
loadPreset(DEFAULT_PRESET);

fillSelect($('scale'), SCALES, (scale) => scale.label);
$('scale').addEventListener('change', (event) => {
  scaleKey = event.target.value;
});

NOTE_NAMES.forEach((name, index) => {
  const option = document.createElement('option');
  option.value = index;
  option.textContent = name;
  $('root').appendChild(option);
});
$('root').addEventListener('change', (event) => {
  rootOffset = Number(event.target.value);
});

fillSelect($('chord'), CHORDS, (chord) => chord.label);
$('chord').addEventListener('change', (event) => {
  chordKey = event.target.value;
});

Object.entries(ARP_PATTERNS).forEach(([key, label]) => {
  const option = document.createElement('option');
  option.value = key;
  option.textContent = label;
  $('arp-pattern').appendChild(option);
});
$('arp-pattern').addEventListener('change', (event) => {
  arp.pattern = event.target.value;
});

fillSelect($('arp-rate'), ARP_RATES, (rate) => rate.label);
$('arp-rate').value = arp.rate;
$('arp-rate').addEventListener('change', (event) => {
  arp.rate = event.target.value;
});

$('arp-range').addEventListener('change', (event) => {
  arp.range = Number(event.target.value);
});

// Apres un choix, le select rend le focus: sinon taper une lettre changerait l'option
document.querySelectorAll('select').forEach((select) => {
  select.addEventListener('change', () => select.blur());
});

// ---------------------------------------------------------------------------
// Pad de pitch bend et vibrato
// ---------------------------------------------------------------------------

const bendPad = $('bend-pad');
const bendDot = $('bend-dot');

function moveBend(event) {
  const rect = bendPad.getBoundingClientRect();
  const x = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1);
  const y = Math.min(Math.max((event.clientY - rect.top) / rect.height, 0), 1);

  // Horizontal: de -2 a +2 demi-tons. Vertical: plus haut = plus de vibrato.
  synth.setBend((x * 2 - 1) * BEND_RANGE_SEMITONES);
  engine.setVibrato((1 - y) * MAX_VIBRATO_CENTS);

  bendDot.style.left = `${x * 100}%`;
  bendDot.style.top = `${y * 100}%`;
}

function resetBend() {
  synth.setBend(0);
  engine.setVibrato(0);
  bendDot.style.left = '50%';
  bendDot.style.top = '100%';
}

bendPad.addEventListener('pointerdown', (event) => {
  engine.ensure();
  bendPad.setPointerCapture(event.pointerId);
  moveBend(event);
});
bendPad.addEventListener('pointermove', (event) => {
  if (bendPad.hasPointerCapture(event.pointerId)) {
    moveBend(event);
  }
});
bendPad.addEventListener('pointerup', resetBend);
bendPad.addEventListener('pointercancel', resetBend);

// ---------------------------------------------------------------------------
// Clavier de l'ordinateur
// ---------------------------------------------------------------------------

document.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }

  if (event.target instanceof HTMLSelectElement) {
    return;
  }

  if (event.code === 'Comma') {
    changeOctave(-1);
  } else if (event.code === 'Period') {
    changeOctave(1);
  } else if (keyByCode.has(event.code)) {
    startNote(event.code);
  } else if (DRUM_CODES.includes(event.code)) {
    // Si un curseur a le focus, les fleches servent a le regler
    if (event.target instanceof HTMLInputElement) {
      return;
    }
    event.preventDefault();
    hitDrum(DRUM_CODES.indexOf(event.code));
  }
});

document.addEventListener('keyup', (event) => {
  if (keyByCode.has(event.code)) {
    stopNote(event.code);
  }
});

// Evite les notes bloquees si la fenetre perd le focus
window.addEventListener('blur', stopAllNotes);

$('octave-down').addEventListener('click', () => changeOctave(-1));
$('octave-up').addEventListener('click', () => changeOctave(1));

// Le contexte audio ne peut demarrer qu'apres un geste de l'usager
['pointerdown', 'keydown'].forEach((type) => {
  document.addEventListener(type, () => engine.ensure(), { capture: true });
});

// ---------------------------------------------------------------------------
// Onglets
// ---------------------------------------------------------------------------

const tabs = document.querySelectorAll('.tab');
const panels = document.querySelectorAll('.panel');

function showTab(name) {
  panels.forEach((panel) => {
    panel.hidden = panel.id !== `panel-${name}`;
  });
  tabs.forEach((tab) => {
    const selected = tab.dataset.tab === name;
    tab.classList.toggle('selected', selected);
    tab.setAttribute('aria-selected', selected);
  });

  // Les visuels ne tournent que lorsqu'ils sont visibles
  const visuals = name === 'visuals';
  visualizer.setActive(visuals);
  stage.setActive(visuals);
}

tabs.forEach((tab) => {
  tab.addEventListener('click', () => showTab(tab.dataset.tab));
});

window.addEventListener('resize', () => {
  sparks.resize();
  visualizer.resize();
  stage.resize();
});

// Selecteur de scene 3D
document.querySelectorAll('.scene-switch button').forEach((button) => {
  button.addEventListener('click', () => {
    stage.setScene(button.dataset.scene);
    document.querySelectorAll('.scene-switch button').forEach((other) => {
      other.classList.toggle('selected', other === button);
    });
  });
});

// ---------------------------------------------------------------------------
// Demarrage
// ---------------------------------------------------------------------------

const piano = new Piano($('piano'), startNote, stopNote);
sparks.resize();
updateRecorderUi();
showTab('sound');
