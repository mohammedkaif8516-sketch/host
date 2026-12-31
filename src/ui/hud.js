import { CONFIG } from '../config.js';
import { POWERS, PHASE1_POWER_IDS } from '../data/powers.js';
import { CHAPTERS } from '../data/chapters.js';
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
    setTimeout(() => el.remove(), 3400);
  }

  function formatTime(sec) {
    const s = Math.ceil(sec);
    const m = Math.floor(s / 60);
    const r = String(s % 60).padStart(2, '0');
    return `${m}:${r}`;
  }

  function render() {
    const s = store.getState();
    const selectedFlat = s.flats.find((f) => f.id === s.selectedFlatId);
    const selectedTenant = s.tenants.find((t) => !t.evicted && t.flatId === s.selectedFlatId);
    const energyPct = Math.round((s.energy / s.maxEnergy) * 100);

    let modalHTML = '';
    if (s.phase === 'morning') {
      modalHTML = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <h2>Day ${s.day} — Morning Report</h2>
            <p><strong>${CHAPTERS[0].title}:</strong> ${CHAPTERS[0].summary}</p>
            <div class="list-box">
              <div class="list-row"><strong>${s.currentEvent.title}</strong><span class="tag">Today's Event</span></div>
              <p>${s.currentEvent.description}</p>
              <p><strong>Goal:</strong> ${s.currentEvent.goalText}</p>
            </div>
            <div class="list-box">
              ${s.tenants
                .map(
                  (t) => `
                <div class="list-row">
                  <span><strong>${t.name}</strong> (${t.flatId}) — ${t.evicted ? 'Moved Out' : t.role}</span>
                  <span class="tag">${t.evicted ? 'Vacant' : `Comfort ${t.meters.comfort}%`}</span>
                </div>
                ${!t.evicted ? `<p>"${t.complaints[(s.day - 1) % t.complaints.length]}"</p>` : ''}
              `
                )
                .join('')}
            </div>
            <div class="modal-actions">
              <button class="btn" data-action="open-settings">Settings</button>
              <button class="btn btn-primary" data-action="start-evening">Begin Evening Haunt</button>
            </div>
          </div>
        </div>
      `;
    } else if (s.phase === 'night') {
      const upgCost = 25 + s.upgrades.energyCapLevel * 20;
      modalHTML = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <h2>Day ${s.day} — Night Summary</h2>
            <div class="list-box">
              <div class="list-row"><span>Rent Collected</span><strong>₹${s.lastRentCollected.toLocaleString('en-IN')}</strong></div>
              <div class="list-row"><span>Rent Bank</span><strong>₹${s.rentBank.toLocaleString('en-IN')}</strong></div>
              <div class="list-row"><span>Ghost Energy Earned</span><strong>+${s.lastEnergyEarned}</strong></div>
              <div class="list-row"><span>Energy Bank</span><strong>${s.energyBank}</strong></div>
            </div>
            <div class="list-box">
              <div class="list-row">
                <span>Fix Corridor Tap (+5 Comfort/night)</span>
                <button class="btn" data-action="buy-tap" ${s.repairs.corridorTapFixed || s.rentBank < 6000 ? 'disabled' : ''}>
                  ${s.repairs.corridorTapFixed ? 'Fixed' : '₹6,000'}
                </button>
              </div>
              <div class="list-row">
                <span>Expand Ghost Energy (+20 Max)</span>
                <button class="btn" data-action="buy-energy" ${s.energyBank < upgCost ? 'disabled' : ''}>
                  ${upgCost} Energy
                </button>
              </div>
            </div>
            <div class="modal-actions">
              <button class="btn btn-primary" data-action="next-day">Start Day ${s.day + 1}</button>
            </div>
          </div>
        </div>
      `;
    } else if (s.phase === 'gameover') {
      modalHTML = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <h2>Exposed!</h2>
            <p>${s.gameOverReason || 'Your haunting was exposed.'}</p>
            <div class="modal-actions">
              <button class="btn btn-primary" data-action="reset-save">Start Fresh</button>
            </div>
          </div>
        </div>
      `;
    }

    const settingsHTML = s.showSettings
      ? `
        <div class="modal-backdrop">
          <div class="modal-card">
            <h2>Settings</h2>
            <div class="list-box">
              <div class="list-row">
                <span>Graphics Quality</span>
                <div class="segmented">
                  ${Object.keys(CONFIG.GRAPHICS_PRESETS)
                    .map(
                      (k) =>
                        `<button class="btn ${s.graphics === k ? 'active' : ''}" data-graphics="${k}">${CONFIG.GRAPHICS_PRESETS[k].label}</button>`
                    )
                    .join('')}
                </div>
              </div>
              <div class="list-row">
                <span>Difficulty</span>
                <div class="segmented">
                  ${Object.keys(CONFIG.DIFFICULTIES)
                    .map(
                      (k) =>
                        `<button class="btn ${s.difficulty === k ? 'active' : ''}" data-difficulty="${k}">${CONFIG.DIFFICULTIES[k].label}</button>`
                    )
                    .join('')}
                </div>
              </div>
              <div class="list-row">
                <span>Audio</span>
                <button class="btn" data-action="toggle-mute">${s.muted ? 'Unmute' : 'Mute'}</button>
              </div>
            </div>
            <div class="modal-actions">
              <button class="btn btn-danger" data-action="reset-save">Reset Save</button>
              <button class="btn btn-primary" data-action="close-settings">Done</button>
            </div>
          </div>
        </div>
      `
      : '';

    root.innerHTML = `
      <div class="top-bar">
        <div class="pill-group hud-interactive">
          <div class="hud-card stat-chip"><span class="label">Day</span> ${s.day}</div>
          <div class="hud-card stat-chip"><span class="label">₹</span> ${s.rentBank.toLocaleString('en-IN')}</div>
          <div class="hud-card stat-chip">
            <span class="label">👻</span>
            <div class="energy-bar-wrap"><div class="energy-bar-fill" style="width:${energyPct}%"></div></div>
            <span>${Math.floor(s.energy)}/${s.maxEnergy}</span>
          </div>
          ${s.phase === 'evening' ? `<div class="hud-card stat-chip"><span class="label">⏱</span> ${formatTime(s.timeLeft)}</div>` : ''}
        </div>

        <div class="pill-group hud-interactive">
          ${
            s.phase === 'evening'
              ? `
            <div class="hud-card segmented">
              <button class="btn ${s.timeScale === 0 ? 'active' : ''}" data-speed="0" title="Pause (Space)">⏸</button>
              <button class="btn ${s.timeScale === 0.5 ? 'active' : ''}" data-speed="0.5">0.5×</button>
              <button class="btn ${s.timeScale === 1 ? 'active' : ''}" data-speed="1">1×</button>
              <button class="btn ${s.timeScale === 2 ? 'active' : ''}" data-speed="2">2×</button>
            </div>
            <button class="btn hud-card" data-action="end-evening">End Night</button>
          `
              : ''
          }
          <button class="btn hud-card" data-action="open-settings">⚙️</button>
        </div>
      </div>

      <div class="bottom-dock">
        <div class="hud-card inspector-card hud-interactive">
          <div class="inspector-header">
            <span class="inspector-title">${selectedFlat ? selectedFlat.label : 'Select a Flat'}</span>
            <span class="tag">${selectedTenant ? selectedTenant.role : 'Vacant'}</span>
          </div>
          ${
            selectedTenant
              ? `
            <div style="font-size:13px;font-weight:600;">${selectedTenant.name}</div>
            <div class="meter-row"><span>😊 Comfort</span><div class="meter-track"><div class="meter-fill meter-comfort" style="width:${selectedTenant.meters.comfort}%"></div></div><span>${selectedTenant.meters.comfort}</span></div>
            <div class="meter-row"><span>😱 Fear</span><div class="meter-track"><div class="meter-fill meter-fear" style="width:${selectedTenant.meters.fear}%"></div></div><span>${selectedTenant.meters.fear}</span></div>
            <div class="meter-row"><span>🕵️ Suspicion</span><div class="meter-track"><div class="meter-fill meter-suspicion" style="width:${selectedTenant.meters.suspicion}%"></div></div><span>${selectedTenant.meters.suspicion}</span></div>
          `
              : `<div style="font-size:12.5px;color:var(--text-muted);">Tap an occupied flat (1A or 1B) to observe its tenant and haunt.</div>`
          }
        </div>

        <div class="powers-bar hud-interactive">
          ${PHASE1_POWER_IDS.map((id) => {
            const p = POWERS[id];
            const cd = s.cooldowns[id] || 0;
            const disabled = s.phase !== 'evening' || cd > 0 || s.energy < p.cost;
            const cdPct = cd > 0 ? Math.round((cd / p.cooldown) * 100) : 0;
            return `
              <button class="btn hud-card power-btn" data-power="${id}" ${disabled ? 'disabled' : ''}>
                <div class="power-top"><span>${p.icon} ${p.name}</span><span>[${p.hotkey}]</span></div>
                <div class="power-meta">${cd > 0 ? `CD ${cd.toFixed(1)}s` : `${p.cost} Energy`}</div>
                ${cd > 0 ? `<div class="power-cd-bar" style="width:${cdPct}%"></div>` : ''}
              </button>
            `;
          }).join('')}
        </div>
      </div>

      ${modalHTML}
      ${settingsHTML}
    `;
  }

  root.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    audio.unlock();

    if (btn.dataset.power) {
      controller.castPower(btn.dataset.power);
      return;
    }
    if (btn.dataset.speed !== undefined) {
      const sp = Number(btn.dataset.speed);
      store.update((s) => {
        s.timeScale = sp;
      });
      return;
    }
    if (btn.dataset.graphics) {
      const g = btn.dataset.graphics;
      store.update(
        (s) => {
          s.graphics = g;
        },
        { save: true }
      );
      onGraphicsChange(g);
      return;
    }
    if (btn.dataset.difficulty) {
      const d = btn.dataset.difficulty;
      store.update(
        (s) => {
          s.difficulty = d;
        },
        { save: true }
      );
      return;
    }

    switch (btn.dataset.action) {
      case 'start-evening':
        controller.startEvening();
        break;
      case 'end-evening':
        controller.finishEvening();
        break;
      case 'next-day':
        controller.startNextDay();
        break;
      case 'buy-tap':
        controller.buyRepairTap();
        break;
      case 'buy-energy':
        controller.buyEnergyUpgrade();
        break;
      case 'open-settings':
        store.update((s) => {
          s.showSettings = true;
        });
        break;
      case 'close-settings':
        store.update((s) => {
          s.showSettings = false;
        });
        break;
      case 'toggle-mute':
        store.update(
          (s) => {
            s.muted = !s.muted;
            audio.setMuted(s.muted);
          },
          { save: true }
        );
        break;
      case 'reset-save':
        store.resetAll();
        onGraphicsChange(store.getState().graphics);
        pushToast('Save reset.');
        break;
    }
  });

  store.subscribe(render);
  render();

  return { pushToast };
}
