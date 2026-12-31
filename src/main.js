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
  onInteractMsg: (msg) => hud?.pushToast(msg),
  onClueDiscovered: (obj) => controller.discoverObjectClue(obj),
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
  if (e.key === 'e' || e.key === 'E') {
    sceneEngine?.interactFocused?.();
  }
  if (e.key === 'v' || e.key === 'V') {
    store.update((st) => {
      st.cameraMode = (st.cameraMode || 'third') === 'dollhouse' ? 'third' : 'dollhouse';
    });
  }
  if (e.key === 'r' || e.key === 'R') {
    sceneEngine?.resetCamera?.();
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

  // STAGE1_MAIN_CLEANUP
  controller.tick(dt);
  sceneEngine.render(dt);
  // MOBILE_FORCE_FULLSCREEN_LANDSCAPE: Enforce fullscreen + landscape on mobile touch devices
const isMobileTouch = () =>
  window.matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

const gateEl = document.createElement('div');
gateEl.id = 'mobile-landscape-gate';
gateEl.innerHTML = `
  <div class="gate-icon">📱↻</div>
  <h2>Landscape Fullscreen Required</h2>
  <p>Rotate your device horizontally and tap below to enter fullscreen mode.</p>
  <button class="btn btn-primary" id="enter-mobile-fs" style="padding:10px 20px;font-size:15px;">Tap to Play Fullscreen</button>
`;
document.body.appendChild(gateEl);

async function enterFullscreenLandscape() {
  const docEl = document.documentElement;
  try {
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
      if (req) await req.call(docEl);
    }
  } catch {}
  try {
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch {}
  updateMobileGate();
}

function updateMobileGate() {
  if (!isMobileTouch()) {
    gateEl.classList.remove('visible');
    return;
  }
  const isPortrait = window.innerHeight > window.innerWidth;
  const isFS = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  gateEl.classList.toggle('visible', isPortrait || !isFS);
}

gateEl.addEventListener('click', () => {
  audio.unlock();
  enterFullscreenLandscape();
});

window.addEventListener('resize', updateMobileGate);
window.addEventListener('orientationchange', updateMobileGate);
document.addEventListener('fullscreenchange', updateMobileGate);
document.addEventListener('webkitfullscreenchange', updateMobileGate);
updateMobileGate();

requestAnimationFrame(frame);
}

// Smooth virtual thumb joystick for mobile & desktop touch
let joyActiveId = null;
hudRoot.addEventListener('pointerdown', (e) => {
  const joy = e.target.closest('#ghost-joystick');
  if (!joy) return;
  joyActiveId = e.pointerId;
  joy.setPointerCapture(e.pointerId);
});
hudRoot.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyActiveId) return;
  const joy = hudRoot.querySelector('#ghost-joystick');
  const knob = hudRoot.querySelector('#ghost-joy-knob');
  if (!joy || !knob) return;
  const r = joy.getBoundingClientRect();
  const dx = e.clientX - (r.left + r.width * 0.5);
  const dy = e.clientY - (r.top + r.height * 0.5);
  const maxR = r.width * 0.36;
  const dist = Math.hypot(dx, dy) || 1;
  const clamped = Math.min(dist, maxR);
  const nx = (dx / dist) * (clamped / maxR);
  const ny = (dy / dist) * (clamped / maxR);
  knob.style.transform = `translate(calc(-50% + ${nx * maxR}px), calc(-50% + ${ny * maxR}px))`;
  sceneEngine.setJoystick(nx, ny);
});
['pointerup', 'pointercancel'].forEach((evt) => {
  window.addEventListener(evt, (e) => {
    if (e.pointerId === joyActiveId || evt === 'pointercancel') {
      joyActiveId = null;
      const knob = hudRoot.querySelector('#ghost-joy-knob');
      if (knob) knob.style.transform = 'translate(-50%, -50%)';
      sceneEngine?.clearMoveInputs?.();
    }
  });
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

requestAnimationFrame(frame);
