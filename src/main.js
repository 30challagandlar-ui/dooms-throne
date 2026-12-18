import './style.css';
import { Game } from './game/game.js';

const loading = document.getElementById('loading-screen');
const errorScreen = document.getElementById('error-screen');
const errorText = document.getElementById('error-text');

function showError(err) {
  console.error(err);
  loading.classList.add('done');
  if (errorScreen) errorScreen.classList.remove('hidden');
  if (errorText && err && err.message) {
    errorText.textContent = `This browser cannot start the 3D view (${err.message}). Try a newer browser or turn on hardware acceleration.`;
  }
}

try {
  const test = document.createElement('canvas');
  if (!test.getContext('webgl2')) {
    throw new Error('WebGL 2 is not available');
  }
  const canvas = document.getElementById('game-canvas');
  const game = new Game(canvas);
  window.__doomGame = game;
  // Let the loading screen paint before the first heavy frame.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => loading.classList.add('done'));
  });
} catch (err) {
  showError(err);
}
