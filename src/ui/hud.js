// MURDER_MYSTERY_HUD_V2
import { CONFIG } from '../config.js';
import { POWERS } from '../data/powers.js';
import { audio } from '../core/audio.js';

export function createHUD(root, store, controller, { onGraphicsChange }) {
  const toastStack = document.createElement('div');
  toastStack.className = 'toast-stack';
  document.body.appendChild(toastStack);

  function pushToast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    toastStack.appendChild(el);
    setTimeout(() => el.remove(), 3600);
  }

  function toggleFullscreen() {
    const docEl = document.documentElement;
    if (!document.fullscreenElement) {
      docEl.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  function render() {
    const s = store.getState();
    const energyPct = Math.round((s.energy / s.maxEnergy) * 100);
    const clues = s.mystery?.cluesFound || [];
    const currentApp = s.phase === 'prologue' ? s.tenants.find((t) => t.id === s.prologue.currentApplicantId) : null;
    const killer = s.tenants.find((t) => t.id === s.mystery?.killerId);
    const accused = s.tenants.find((t) => t.id === s.mystery?.accusedId);

    let overlayHTML = '';

    // 1. Living Prologue: Applicant Rent Offer Card
    if (s.phase === 'prologue' && currentApp && s.prologue.applicantState === 'waiting') {
      overlayHTML = `
        <div class="prologue-card hud-interactive">
          <div class="list-row">
            <strong style="color:var(--accent-warm);font-size:15px;">🛎️ Hotel Check-In (${s.prologue.acceptedCount}/4 Suites Filled)</strong>
            <span class="tag">Alive</span>
          </div>
          <p style="margin:6px 0 4px;font-size:14px;"><strong>${currentApp.name}</strong> <span style="color:var(--text-muted);">(${currentApp.role})</span></p>
          <p style="margin:0 0 10px;font-size:13px;color:var(--text-main);">"${currentApp.pitch}"</p>
          <div class="list-row">
            <span style="font-weight:700;color:var(--comfort);">Offer: ₹${currentApp.offer.toLocaleString('en-IN')}/mo</span>
            <div class="pill-group">
              <button class="btn btn-danger" data-action="decline-applicant">Decline</button>
              <button class="btn btn-primary" data-action="accept-applicant">Rent Room</button>
            </div>
          </div>
        </div>
      `;
    } else if (s.phase === 'prologue' && currentApp) {
      overlayHTML = `
        <div class="prologue-card hud-interactive" style="text-align:center;">
          <strong style="color:var(--accent-warm);">🚶 ${currentApp.name} is walking up from the Front Gate...</strong>
          <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">Rooms Filled: ${s.prologue.acceptedCount}/4 · You are at the Grand Hotel Reception</div>
        </div>
      `;
    }

    // 2. Ghost Awakening Cinematic Transition
    if (s.phase === 'transition') {
      overlayHTML = `
        <div class="modal-backdrop">
          <div class="modal-card" style="text-align:center;">
            <h2>A Few Quiet Nights Later...</h2>
            <p style="font-size:15px;color:#fff;">All four rooms are filled. Tonight, someone in the Grand Gulmohar Hotel murdered you.</p>
            <p style="color:var(--accent-ghost);">You awaken as a ghost—floating above your own study. Find your killer.</p>
          </div>
        </div>
      `;
    }

    // 3. Case Solved / Cold Case / Game Over
    if (s.phase === 'solved' || s.phase === 'failed' || s.phase === 'gameover') {
      const won = s.phase === 'solved';
      overlayHTML = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <h2>${won ? '🕵️ Case Solved!' : s.phase === 'failed' ? '❌ Cold Case' : '👻 Exposed'}</h2>
            <p>${
              won
                ? `You proved that <strong>${killer?.name}</strong> (Flat ${killer?.flatId}) murdered you! Motive: ${killer?.motive}`
                : s.phase === 'failed'
                ? `You accused <strong>${accused?.name}</strong>, but the real killer was <strong>${killer?.name}</strong> (Flat ${killer?.flatId}), who slipped away into the night.`
                : s.gameOverReason
            }</p>
            <div class="list-box">
              <div class="list-row"><span>Evidence Found</span><strong>${clues.length} Clues</strong></div>
              <div class="list-row"><span>True Killer</span><strong>${killer?.name} (Flat ${killer?.flatId})</strong></div>
            </div>
            <div class="modal-actions">
              <button class="btn btn-primary" data-action="reset-save">Start New Case</button>
            </div>
          </div>
        </div>
      `;
    }

    // 4. Case Board Modal (J)
    let caseBoardHTML = '';
    if (s.showJournal) {
      const tab = s.mystery.caseBoardTab || 'suspects';
      const suspectsHTML = s.tenants
        .filter((t) => t.rented)
        .map(
          (t) => `
          <div class="list-box">
            <div class="list-row"><strong>${t.name}</strong><span class="tag">Flat ${t.flatId}</span></div>
            <p><strong>Motive:</strong> ${t.alibiKnown ? t.motive : 'Observe [O] in their flat to uncover.'}</p>
            <p><strong>Claimed Alibi:</strong> ${t.alibiKnown ? t.alibi : 'Unknown'}</p>
          </div>`
        )
        .join('');

      const evidenceHTML = clues.length
        ? clues
            .map(
              (c) => `
            <div class="list-box">
              <div class="list-row"><strong>${c.source}</strong><span class="tag">Flat ${c.flatId} · ${c.suspectName}</span></div>
              <p>${c.text}</p>
            </div>`
            )
            .join('')
        : '<p>No physical evidence logged yet. Roam the 4 flats and open drawers, cupboards, phones, and taps!</p>';

      const accuseHTML = `
        <p>${clues.length >= 3 ? 'Choose who murdered you. You only get one accusation!' : `Gather at least 3 clues first (${clues.length}/3 found).`}</p>
        <div class="list-box">
          ${s.tenants
            .filter((t) => t.rented)
            .map(
              (t) => `
              <div class="list-row">
                <span><strong>${t.name}</strong> (Flat ${t.flatId})</span>
                <button class="btn btn-danger" data-accuse="${t.id}" ${clues.length < 3 ? 'disabled' : ''}>Accuse</button>
              </div>`
            )
            .join('')}
        </div>
      `;

      caseBoardHTML = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <div class="list-row">
              <h2>🔍 Murder Case Board</h2>
              <span class="tag">${clues.length} Clues</span>
            </div>
            <div class="segmented">
              <button class="btn ${tab === 'suspects' ? 'active' : ''}" data-cb-tab="suspects">Suspects</button>
              <button class="btn ${tab === 'evidence' ? 'active' : ''}" data-cb-tab="evidence">Evidence (${clues.length})</button>
              <button class="btn ${tab === 'accuse' ? 'active' : ''}" data-cb-tab="accuse">Accuse Killer</button>
            </div>
            ${tab === 'suspects' ? suspectsHTML : tab === 'evidence' ? evidenceHTML : accuseHTML}
            <div class="modal-actions">
              <button class="btn btn-primary" data-action="close-journal">Close</button>
            </div>
          </div>
        </div>
      `;
    }

    // 5. Settings Modal
    const settingsHTML = s.showSettings
      ? `
        <div class="modal-backdrop">
          <div class="modal-card">
            <h2>Settings</h2>
            <div class="list-box">
              <div class="list-row">
                <span>Graphics</span>
                <div class="segmented">
                  ${Object.keys(CONFIG.GRAPHICS_PRESETS)
                    .map((k) => `<button class="btn ${s.graphics === k ? 'active' : ''}" data-graphics="${k}">${CONFIG.GRAPHICS_PRESETS[k].label}</button>`)
                    .join('')}
                </div>
              </div>
              <div class="list-row">
                <span>Audio</span>
                <button class="btn" data-action="toggle-mute">${s.muted ? 'Unmute' : 'Mute'}</button>
              </div>
            </div>
            <div class="modal-actions">
              <button class="btn btn-danger" data-action="reset-save">New Case</button>
              <button class="btn btn-primary" data-action="close-settings">Done</button>
            </div>
          </div>
        </div>
      `
      : '';

    root.innerHTML = `
      <div class="top-bar">
        <div class="pill-group hud-interactive">
          ${
            s.phase === 'mystery'
              ? `
                <div class="hud-card stat-chip">
                  <span class="label">👻</span>
                  <div class="energy-bar-wrap"><div class="energy-bar-fill" data-live="energy-bar" style="width:${energyPct}%"></div></div>
                  <span data-live="energy-text">${Math.floor(s.energy)}/${s.maxEnergy}</span>
                </div>
                <div class="hud-card stat-chip"><span class="label">🔍 Clues</span> ${clues.length}</div>
              `
              : `<div class="hud-card stat-chip"><span class="label">🏠</span> Grand Gulmohar Hotel (${s.prologue.acceptedCount}/4 Suites)</div>`
          }
        </div>

        <div class="pill-group hud-interactive">
          <button class="btn hud-card active" data-action="toggle-camera-mode" title="Cycle 1st / 3rd / Map (V)">${(s.cameraMode || 'pov') === 'pov' ? '👁️ 1st' : s.cameraMode === 'third' ? '👻 3rd' : '🗺️ Map'}</button>
          ${s.phase === 'mystery' ? '<button class="btn hud-card" data-action="open-journal" title="Case Board (J)">🔍 Case Board</button>' : ''}
          <button class="btn hud-card" data-action="toggle-fullscreen" title="Fullscreen (F)">⛶</button>
          <button class="btn hud-card" data-action="open-settings">⚙️</button>
        </div>
      </div>

      ${
        s.phase === 'mystery'
          ? `
          <div class="bottom-dock">
            <div class="powers-bar hud-interactive">
              <button class="btn hud-card power-btn" data-action="observe-tenant">
                <div class="power-top"><span>👁️ Observe</span><span>[O]</span></div>
                <div class="power-meta">Alibi & Motive</div>
              </button>
              ${(s.unlockedPowers || []).map((id) => {
                const p = POWERS[id];
                if (!p) return '';
                const cd = s.cooldowns[id] || 0;
                return `
                  <button class="btn hud-card power-btn" data-power="${id}" ${cd > 0 || s.energy < p.cost ? 'disabled' : ''}>
                    <div class="power-top"><span>${p.icon} ${p.name}</span><span>[${p.hotkey}]</span></div>
                    <div class="power-meta">${cd > 0 ? `CD ${cd.toFixed(1)}s` : `${p.cost}E`}</div>
                  </button>`;
              }).join('')}
            </div>
          </div>
          `
          : ''
      }

      ${
        (s.cameraMode || 'pov') !== 'dollhouse' && (s.phase === 'mystery' || s.phase === 'prologue') && !s.showJournal && !s.showSettings
          ? `
            <div class="pov-reticle" aria-hidden="true"></div>
            <div class="joy-wrap hud-interactive" id="ghost-joystick">
              <div class="joy-knob" id="ghost-joy-knob"></div>
            </div>
          `
          : ''
      }
      ${overlayHTML}
      ${caseBoardHTML}
      ${settingsHTML}
    `;
  }

  root.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    audio.unlock();
    if (btn.dataset.power) return controller.castPower(btn.dataset.power);
    if (btn.dataset.accuse) return controller.accuseSuspect(btn.dataset.accuse);
    if (btn.dataset.cbTab) {
      store.update((s) => (s.mystery.caseBoardTab = btn.dataset.cbTab));
      return;
    }
    if (btn.dataset.graphics) {
      store.update((s) => (s.graphics = btn.dataset.graphics), { save: true });
      onGraphicsChange(btn.dataset.graphics);
      return;
    }
    switch (btn.dataset.action) {
      case 'accept-applicant':
        controller.decideApplicant(true);
        break;
      case 'decline-applicant':
        controller.decideApplicant(false);
        break;
      case 'observe-tenant':
        controller.observeSelected();
        break;
      case 'toggle-camera-mode':
        store.update((s) => {
          const cur = s.cameraMode || 'pov';
          s.cameraMode = cur === 'pov' ? 'third' : cur === 'third' ? 'dollhouse' : 'pov';
        });
        break;
      case 'open-journal':
        store.update((s) => (s.showJournal = true));
        break;
      case 'close-journal':
        store.update((s) => (s.showJournal = false));
        break;
      case 'toggle-fullscreen':
        toggleFullscreen();
        break;
      case 'open-settings':
        store.update((s) => (s.showSettings = true));
        break;
      case 'close-settings':
        store.update((s) => (s.showSettings = false));
        break;
      case 'toggle-mute':
        store.update((s) => {
          s.muted = !s.muted;
          audio.setMuted(s.muted);
        }, { save: true });
        break;
      case 'reset-save':
        store.resetAll();
        onGraphicsChange(store.getState().graphics);
        pushToast('New Murder Mystery case started!');
        break;
    }
  });

  function updateLive(s) {
    const eBar = root.querySelector('[data-live="energy-bar"]');
    const eTxt = root.querySelector('[data-live="energy-text"]');
    if (eBar) eBar.style.width = `${Math.round((s.energy / s.maxEnergy) * 100)}%`;
    if (eTxt) eTxt.textContent = `${Math.floor(s.energy)}/${s.maxEnergy}`;
  }

  let lastKey = '';
  store.subscribe((s) => {
    const key = [
      s.phase,
      s.cameraMode,
      s.showJournal,
      s.showSettings,
      s.mystery?.caseBoardTab,
      s.mystery?.cluesFound?.length,
      s.prologue?.currentApplicantId,
      s.prologue?.applicantState,
      s.prologue?.acceptedCount,
    ].join('|');
    if (key !== lastKey) {
      lastKey = key;
      render();
    } else {
      updateLive(s);
    }
  });

  render();
  return { pushToast, toggleFullscreen };
}
