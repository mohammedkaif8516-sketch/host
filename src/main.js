import './styles.css';
import { createStore } from './core/state.js';
import { createGameController } from './core/loop.js';
import { createSceneEngine } from './scene/engine.js';
import { createHUD } from './ui/hud.js';
import { audio } from './core/audio.js';

const canvas = document.getElementById('game-canvas');
const floatingLayer = document.getElementById('floating-layer');
const hudRoot = document.getElementById('hud-root');

const store = createStore();
audio.setMuted(store.getState().muted);

let hud = null;
let sceneEngine = null;

const controller = createGameController(store, {
  onToast: (msg) => hud?.pushToast(msg),
  onPowerFX: (powerId, flatId, propId) => sceneEngine?.triggerPowerFX(powerId, flatId, propId),
});

sceneEngine = createSceneEngine(canvas, floatingLayer, store, {
  onSelect: (flatId, propId) => {
    audio.unlock();
    audio.playUI('click');
    store.update((s) => {
      s.selectedFlatId = flatId;
      s.selectedPropId = propId;
    });
  },
});

hud = createHUD(hudRoot, store, controller, {
  onGraphicsChange: (preset) => sceneEngine.applyGraphics(preset),
});

// Desktop keyboard shortcuts: 1-3 powers, Space pause/resume
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === '1') controller.castPower('creak');
  if (e.key === '2') controller.castPower('cold_spot');
  if (e.key === '3') controller.castPower('move_object');
  if (e.code === 'Space') {
    e.preventDefault();
    const s = store.getState();
    if (s.phase === 'evening') {
      store.update((st) => {
        st.timeScale = st.timeScale === 0 ? 1 : 0;
      });
    }
  }
});

// Main animation & simulation loop
let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  controller.tick(dt);
  sceneEngine.render(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
