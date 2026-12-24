// Lantern Vale boot: build the world, wire input and sound, and run the fixed
// -step simulation. Opening index.html drops you straight onto Lantern Hill at
// golden hour — no menu — with the whole vale to cross on foot, horse or boat.
import { WORLD } from './config.js';
import { createAudio } from './audio.js';
import { attack, createGame, interact, objectiveText, updateGame } from './game.js';
import { attachInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 7;
const shot = params.get('shot');

const state = createGame(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
const ui = { map: false, help: false, paused: false };

function resize() {
  const scale = Math.min(window.devicePixelRatio || 1, 1.6);
  canvas.width = Math.round(window.innerWidth * scale);
  canvas.height = Math.round(window.innerHeight * scale);
}
window.addEventListener('resize', resize);
resize();

const input = attachInput(canvas, state, {
  onFirstInput: () => audio.ensure(),
  onInteract: () => { if (!ui.paused && !ui.map) interact(state); },
  onAttack: () => { if (!ui.paused && !ui.map) attack(state); },
  onToggleMap: () => { ui.map = !ui.map; },
  onToggleHelp: () => { ui.help = !ui.help; },
  onTogglePause: () => { ui.paused = !ui.paused; },
});

if (shot) {
  stageShot(shot, state);
  renderer.draw(state, ui);
  window.__lanternVale = state;
  window.__shotReady = true;
} else {
  window.__lanternVale = state;
  let last = performance.now();
  let accumulator = 0;
  let statusT = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!ui.paused && !ui.map && !ui.help) {
      accumulator += dt;
      const controls = input.read();
      while (accumulator >= WORLD.step) {
        updateGame(state, WORLD.step, controls);
        accumulator -= WORLD.step;
      }
      for (const event of state.events.splice(0)) audio.play(event);
      statusT -= dt;
      if (statusT <= 0) {
        statusT = 2;
        status.textContent = `Lantern Vale. ${objectiveText(state)}`;
      }
    }
    renderer.draw(state, ui);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
