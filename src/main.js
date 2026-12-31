import './styles.css';
import { createStore } from './core/state.js';
import { createGameController } from './core/loop.js';
import { createSceneEngine } from './scene/engine.js';
import { createHUD } from './ui/hud.js';
import { audio } from './core/audio.js';
import { ALL_POWER_IDS } from './data/powers.js';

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
  onBuildingChanged: () => sceneEngine?.rebuildBuilding(),
});

sceneEngine = createSceneEngine(canvas, floatingLayer, store, {
  onClueTap: (clueId) => controller.tapClue(clueId),
  onSelect: (flatId, propId) => {
    audio.unlock();
    audio.playUI('select');
    const prevFlat = store.getState().selectedFlatId;
    if (prevFlat === flatId && !propId) {
      controller.openFlatRecord(flatId);
      return;
    }
    store.update((s) => {
      s.selectedFlatId = flatId;
      s.selectedPropId = propId;
    });
    controller.advanceTutorial(1);
  },
});

hud = createHUD(hudRoot, store, controller, {
  onGraphicsChange: (preset) => sceneEngine.applyGraphics(preset),
});

// Desktop keyboard shortcuts: 1-3 powers, Space pause/resume
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  const numKey = Number(e.key);
  if (numKey >= 1 && numKey <= ALL_POWER_IDS.length) {
    controller.castPower(ALL_POWER_IDS[numKey - 1]);
  }
  if (e.key === 'o' || e.key === 'O') controller.observeSelected();
  if (e.key === 'j' || e.key === 'J') {
    store.update((st) => {
      st.showJournal = !st.showJournal;
    });
  }
  if (e.key === 'f' || e.key === 'F') hud?.toggleFullscreen?.();
  if (e.key === 'c' || e.key === 'C') {
    store.update((st) => {
      st.showCodex = !st.showCodex;
    });
  }
  if (e.key === 'v' || e.key === 'V') {
    store.update((st) => {
      st.cameraMode = (st.cameraMode || 'pov') === 'pov' ? 'dollhouse' : 'pov';
    });
  }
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
  // Wire mobile/desktop on-screen Ghost POV float pad
hudRoot.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('button[data-move]');
  if (b) sceneEngine.setMoveInput(b.dataset.move, true);
});
['pointerup', 'pointercancel', 'pointerleave'].forEach((evt) => {
  hudRoot.addEventListener(evt, (e) => {
    const b = e.target.closest?.('button[data-move]');
    if (b) sceneEngine.setMoveInput(b.dataset.move, false);
  });
});

requestAnimationFrame(frame);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
}
requestAnimationFrame(frame);
