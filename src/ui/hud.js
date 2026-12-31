import { CONFIG } from '../config.js';
import { POWERS, ALL_POWER_IDS } from '../data/powers.js';
import { REPAIRS_DATA, SECRET_HELPS_DATA } from '../data/economy.js';
import { EXPANSION_TIERS, SPECIAL_ZONES } from '../data/flats.js';
import { CHAPTERS, ENDINGS } from '../data/chapters.js';
import { PERSONALITIES } from '../data/personalities.js';
import { computePairStatus } from '../core/social.js';
import { RELATIONSHIP_TYPES } from '../data/relationships.js';
import { SOCIAL_INTERVENTIONS } from '../data/socialEvents.js';
import { audio } from '../core/audio.js';
import { exportSaveJSON, importSaveJSON } from '../core/save.js';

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

  function isFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function toggleFullscreen() {
    const docEl = document.documentElement;
    if (!isFullscreen()) {
      const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
      if (!req) {
        pushToast('Fullscreen is not supported on this browser.');
        return;
      }
      Promise.resolve(req.call(docEl)).catch(() => {
        pushToast('Could not enter fullscreen.');
      });
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) Promise.resolve(exit.call(document)).catch(() => {});
    }
  }

  function formatTime(sec) {
    const s = Math.ceil(sec);
    const m = Math.floor(s / 60);
    const r = String(s % 60).padStart(2, '0');
    return `${m}:${r}`;
  }

  const TUTORIAL_STEPS = [
    { title: '1/8 · Welcome to Gulmohar Mansion', text: 'You are the ghost of the landlord. Click "Begin Evening Haunt" to start your first night.' },
    { title: '2/8 · Select a Flat', text: 'Tap any occupied flat (1A–2B) in the 3D dollhouse to inspect who lives there.' },
    { title: '3/8 · Observe Tenants', text: 'Click 👁 Observe [O] in the bottom-left card to uncover hidden personalities and habits.' },
    { title: '4/8 · Cast a Haunting Power', text: 'Tap Creak [1], Cold Spot [2], or Move Object [3]. Some powers comfort Good tenants and scare Bad ones!' },
    { title: '5/8 · Watch the 3 Meters', text: 'Keep Good tenants comfortable, push Bad tenants past 85 Fear to drive them out, and never let Suspicion hit 100.' },
    { title: '6/8 · Spot Glowing Clues', text: 'When a pulsing golden clue appears in a flat, tap it (or use a power) to save dated evidence automatically.' },
    { title: '7/8 · Open the Record Book', text: 'Tap 📖 Record Book [J] anytime to pause, view flat pages, loyalty clues, notes, and Mira’s story.' },
    { title: '8/8 · Control Time & Upgrade', text: 'Use Pause / 0.5× / 2× speed anytime. At night, spend Rent & Energy on repairs, powers, and expansions!' },
  ];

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
            <p><strong>${(CHAPTERS[(s.story?.chapter || 1) - 1] || CHAPTERS[0]).title}:</strong> ${(CHAPTERS[(s.story?.chapter || 1) - 1] || CHAPTERS[0]).summary}</p>
            ${
              s.morningWatchlist?.length
                ? `<div class="list-box">
                    <div class="list-row"><strong>Worth Watching Today</strong><span class="tag">Max 3</span></div>
                    ${s.morningWatchlist.slice(0, 3).map((w) => `<p>• ${w}</p>`).join('')}
                  </div>`
                : ''
            }
            ${
              s.activeThreat
                ? `<div class="list-box">
                    <div class="list-row"><strong>${s.activeThreat.icon} Threat: ${s.activeThreat.name}</strong><span class="tag">Active</span></div>
                    <p>${s.activeThreat.description}</p>
                  </div>`
                : ''
            }
            ${
              s.pendingConsequences?.length
                ? `<div class="list-box">
                    <div class="list-row"><strong>Overnight Building News</strong><span class="tag">Consequences</span></div>
                    ${s.pendingConsequences.map((line) => `<p>• ${line}</p>`).join('')}
                  </div>`
                : ''
            }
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
              <div class="list-row"><strong>Building Expansion (${s.flats.length}/16 Flats)</strong><span class="tag">Growth</span></div>
              ${(() => {
                const next = EXPANSION_TIERS.find((t) => t.tier === (s.buildingTier || 0) + 1);
                return next
                  ? `<div class="list-row"><span>${next.name}</span><button class="btn" data-action="buy-expansion" ${s.rentBank < next.costRent ? 'disabled' : ''}>₹${next.costRent.toLocaleString('en-IN')}</button></div>`
                  : `<div class="list-row"><span>All 16 Flats Built!</span><span class="tag">MAX</span></div>`;
              })()}
              ${SPECIAL_ZONES.map(
                (z) => `<div class="list-row"><span>${z.icon} ${z.name} <span style="color:var(--text-muted);font-size:11px;">(${z.bonusText})</span></span><button class="btn" data-buy-zone="${z.id}" ${s.specialZones?.[z.id] || s.rentBank < z.costRent ? 'disabled' : ''}>${s.specialZones?.[z.id] ? 'Built' : `₹${z.costRent.toLocaleString('en-IN')}`}</button></div>`
              ).join('')}
            </div>
            <div class="list-box">
              <div class="list-row"><strong>Building Repairs (Rent ₹)</strong><span class="tag">Economy</span></div>
              ${REPAIRS_DATA.map(
                (r) => `
                <div class="list-row">
                  <span>${r.name} <span style="color:var(--text-muted);font-size:11px;">(+${r.nightlyComfort} Comfort${r.rentBonus ? `, +${Math.round(r.rentBonus * 100)}% Rent` : ''})</span></span>
                  <button class="btn" data-buy-repair="${r.id}" ${s.repairs?.[r.id] || s.rentBank < r.costRent ? 'disabled' : ''}>
                    ${s.repairs?.[r.id] ? 'Done' : `₹${r.costRent.toLocaleString('en-IN')}`}
                  </button>
                </div>`
              ).join('')}
            </div>
            <div class="list-box">
              <div class="list-row"><strong>Haunting Powers & Upgrades (Energy)</strong><span class="tag">Grimoire</span></div>
              <div class="list-row">
                <span>Expand Max Ghost Energy (+20)</span>
                <button class="btn" data-action="buy-energy" ${s.energyBank < upgCost ? 'disabled' : ''}>${upgCost}E</button>
              </div>
              ${ALL_POWER_IDS.map((pid) => {
                const p = POWERS[pid];
                const unlocked = (s.unlockedPowers || []).includes(pid);
                const lvl = s.powerLevels?.[pid] || 1;
                if (!unlocked) {
                  return `
                    <div class="list-row">
                      <span>${p.icon} Unlock ${p.name}</span>
                      <button class="btn" data-unlock-power="${pid}" ${s.energyBank < p.unlockCost ? 'disabled' : ''}>${p.unlockCost}E</button>
                    </div>`;
                }
                const nextCost = p.upgradeCost * lvl;
                return `
                  <div class="list-row">
                    <span>${p.icon} ${p.name} (Lv.${lvl})</span>
                    <button class="btn" data-upgrade-power="${pid}" ${lvl >= 3 || s.energyBank < nextCost ? 'disabled' : ''}>
                      ${lvl >= 3 ? 'MAX' : `Up (${nextCost}E)`}
                    </button>
                  </div>`;
              }).join('')}
            </div>
            <div class="list-box">
              <div class="list-row"><strong>Secret Helps (Good Tenants)</strong><span class="tag">Kindness</span></div>
              ${SECRET_HELPS_DATA.map(
                (h) => `
                <div class="list-row">
                  <span>${h.icon} ${h.name}</span>
                  <button class="btn" data-secret-help="${h.id}" ${s.energyBank < h.costEnergy ? 'disabled' : ''}>${h.costEnergy}E</button>
                </div>`
              ).join('')}
            </div>
            <div class="modal-actions">
              <button class="btn btn-primary" data-action="next-day">Start Day ${s.day + 1}</button>
            </div>
          </div>
        </div>
      `;
    } else if (s.phase === 'ending') {
      const end = ENDINGS[s.story?.endingId] || ENDINGS.miras_sanctuary;
      modalHTML = `
        <div class="modal-backdrop">
          <div class="modal-card">
            <h2>${end.title}</h2>
            <p>${end.summary}</p>
            <div class="list-box">
              <div class="list-row"><span>Days Haunted</span><strong>${s.day - 1}</strong></div>
              <div class="list-row"><span>Final Rent Bank</span><strong>₹${s.rentBank.toLocaleString('en-IN')}</strong></div>
              <div class="list-row"><span>Second Will Choice</span><strong>${s.story?.willChoice === 'reveal' ? 'Revealed' : 'Hidden'}</strong></div>
            </div>
            <div class="modal-actions">
              <button class="btn" data-action="reset-save">New Run</button>
              <button class="btn btn-primary" data-action="enter-endless">Continue in Endless Mode</button>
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

    function buildJournalWebHTML() {
      const activeNodes = s.tenants.filter((t) => !t.evicted);
      const nodes = activeNodes.map((t, idx) => {
        const angle = (idx / Math.max(1, activeNodes.length)) * Math.PI * 2 - Math.PI / 2;
        return {
          id: t.id,
          x: Math.round(230 + Math.cos(angle) * 165),
          y: Math.round(135 + Math.sin(angle) * 96),
        };
      });
      const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
      const discovered = (s.relationships || []).filter((r) => r.discovered);

      const edgesSVG = discovered
        .map((r) => {
          const a = byId[r.a];
          const b = byId[r.b];
          if (!a || !b) return '';
          const meta = RELATIONSHIP_TYPES[r.type] || { label: r.type, color: '#6ff2e3' };
          const mx = (a.x + b.x) * 0.5;
          const my = (a.y + b.y) * 0.5 - 6;
          return `
            <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${meta.color}" stroke-width="3" stroke-dasharray="${meta.tone === 'secret' ? '6 4' : 'none'}" />
            <rect x="${mx - 48}" y="${my - 10}" width="96" height="18" rx="6" fill="#0d1528" stroke="${meta.color}" stroke-width="1" />
            <text x="${mx}" y="${my + 3}" text-anchor="middle" fill="#f4f1e8" font-size="10" font-weight="600">${meta.label}</text>
          `;
        })
        .join('');

      const nodesSVG = nodes
        .map((n) => {
          const t = s.tenants.find((x) => x.id === n.id);
          if (!t) return '';
          return `
            <g>
              <circle cx="${n.x}" cy="${n.y}" r="24" fill="#182542" stroke="${t.evicted ? '#555' : '#6ff2e3'}" stroke-width="2" />
              <text x="${n.x}" y="${n.y - 2}" text-anchor="middle" fill="#f4f1e8" font-size="11" font-weight="700">${t.name.split(' ')[0]}</text>
              <text x="${n.x}" y="${n.y + 12}" text-anchor="middle" fill="#a6b4cc" font-size="9">${t.flatId}</text>
            </g>
          `;
        })
        .join('');

      const cards = discovered.length
        ? discovered
            .map((r) => {
              const ta = s.tenants.find((t) => t.id === r.a);
              const tb = s.tenants.find((t) => t.id === r.b);
              const meta = RELATIONSHIP_TYPES[r.type] || { label: r.type, color: '#6ff2e3' };
              const foundClues = r.secret ? r.secret.clues.slice(0, r.secret.cluesFound) : [];
              return `
                <div class="list-box">
                  <div class="list-row">
                    <strong>${ta?.name.split(' ')[0]} & ${tb?.name.split(' ')[0]}</strong>
                    <span class="tag" style="border:1px solid ${meta.color};color:${meta.color}">${meta.label}</span>
                  </div>
                  <div class="rel-metrics">
                    <span>Trust ${r.metrics.trust}</span>
                    <span>Affection ${r.metrics.affection}</span>
                    <span>Jealousy ${r.metrics.jealousy}</span>
                    <span>Suspicion ${r.metrics.suspicion}</span>
                  </div>
                  ${
                    foundClues.length
                      ? foundClues.map((c) => `<p>• ${c}</p>`).join('')
                      : `<p>No secret clues uncovered yet. Observe either tenant to learn more.</p>`
                  }
                  <div class="pill-group" style="margin-top:4px;">
                    ${Object.values(SOCIAL_INTERVENTIONS)
                      .filter((act) => act.tones.includes(meta.tone))
                      .map(
                        (act) => `
                        <button class="btn" style="font-size:11px;padding:4px 8px;"
                          data-intervene-rel="${r.id}"
                          data-intervene-act="${act.id}"
                          title="${act.description}"
                          ${s.phase === 'evening' && s.energy < act.cost ? 'disabled' : ''}>
                          ${act.icon} ${act.label} (${act.cost}E)
                        </button>`
                      )
                      .join('')}
                  </div>
                </div>
              `;
            })
            .join('')
        : `<p>No relationships discovered yet. Tap a flat and click <strong>Observe [O]</strong> to uncover connections and secrets.</p>`;

      const tab = s.journalTab || 'flats';
      const activeFlat = s.flats.find((f) => f.id === (s.journalFlatId || s.selectedFlatId || '1A')) || s.flats[0];
      const flatTenant = s.tenants.find((t) => !t.evicted && t.flatId === activeFlat.id);
      const repairCount = REPAIRS_DATA.filter((r) => s.repairs?.[r.id]).length;
      const flatCondition = repairCount >= 3 ? 'Restored' : repairCount >= 1 ? 'Maintained' : 'Needs Repairs';

      const portraitSVG = flatTenant
        ? `<svg width="46" height="46" viewBox="0 0 46 46" style="border-radius:10px;background:#0d1528;flex-shrink:0;">
            <rect x="9" y="28" width="28" height="18" rx="8" fill="#${flatTenant.appearance.shirt.toString(16).padStart(6, '0')}" />
            <circle cx="23" cy="18" r="10" fill="#${flatTenant.appearance.skin.toString(16).padStart(6, '0')}" />
            <path d="M13 17 Q23 5 33 17 Z" fill="#${flatTenant.appearance.hair.toString(16).padStart(6, '0')}" />
            <circle cx="19" cy="19" r="1.4" fill="#111" /><circle cx="27" cy="19" r="1.4" fill="#111" />
          </svg>`
        : '';

      const flatsTabHTML = `
        <div class="segmented" style="flex-wrap:wrap;">
          ${s.flats.map((f) => `<button class="btn ${activeFlat.id === f.id ? 'active' : ''}" data-journal-flat="${f.id}">${f.id}</button>`).join('')}
        </div>
        <div class="list-box">
          <div class="list-row"><strong>${activeFlat.label}</strong><span class="tag">${flatCondition}</span></div>
          <div class="list-row"><span>Resident</span><strong>${flatTenant ? flatTenant.name : 'Vacant'}</strong></div>
          <div class="list-row"><span>Rent Status</span><strong>${flatTenant ? `Paid (₹${Math.round(CONFIG.BASE_RENT * activeFlat.rentMultiplier).toLocaleString('en-IN')})` : 'Vacant'}</strong></div>
          ${flatTenant ? `<p><strong>Recent Complaint:</strong> "${flatTenant.complaints[(s.day - 1) % flatTenant.complaints.length]}"</p>` : ''}
        </div>
        ${
          flatTenant
            ? `<div class="list-box">
                <div style="display:flex;gap:10px;align-items:center;">
                  ${portraitSVG}
                  <div>
                    <div style="font-weight:700;font-size:14px;">${flatTenant.name}, ${flatTenant.age || 28}</div>
                    <div style="font-size:12px;color:var(--text-muted);">${flatTenant.role} · Routine: ${flatTenant.activity || 'Active'}</div>
                  </div>
                </div>
                <p><strong>Traits:</strong> ${flatTenant.knownPersonalities?.length ? flatTenant.knownPersonalities.map((id) => PERSONALITIES[id]?.label || id).join(', ') : 'Observe to uncover'}</p>
                <p><strong>Fears:</strong> ${(flatTenant.fears || []).join(', ')} · <strong>Likes:</strong> ${(flatTenant.likes || []).join(', ')}</p>
                <div class="rel-metrics"><span>😊 Comfort ${flatTenant.meters.comfort}</span><span>😱 Fear ${flatTenant.meters.fear}</span><span>🕵️ Suspicion ${flatTenant.meters.suspicion}</span></div>
              </div>`
            : ''
        }
      `;

      const relTabHTML = `
        <svg class="rel-web-svg" viewBox="0 0 460 270" role="img" aria-label="Discovered relationship web">
          ${edgesSVG}
          ${nodesSVG}
        </svg>
        ${discovered.length
          ? discovered
              .map((r) => {
                const ta = s.tenants.find((t) => t.id === r.a);
                const tb = s.tenants.find((t) => t.id === r.b);
                const meta = RELATIONSHIP_TYPES[r.type] || { label: r.type, color: '#6ff2e3' };
                const clues = r.foundClues || [];
                const visualClues = (s.discoveredClues || []).filter((c) => c.relId === r.id);
                const pairStatus = computePairStatus(r, s.discoveredClues);
                return `
                  <div class="list-box">
                    <div class="list-row">
                      <strong>${ta?.name.split(' ')[0]} & ${tb?.name.split(' ')[0]}</strong>
                      <span class="tag" style="border:1px solid ${meta.color};color:${meta.color}">${meta.label}</span>
                    </div>
                    <div class="list-row">
                      <span style="font-size:12px;color:var(--text-muted);">Evidence: <strong>${pairStatus}</strong> · Loyalty:</span>
                      <span class="tag">${r.loyaltyStatus || 'Unknown'}</span>
                    </div>
                    <div class="rel-metrics">
                      <span>Trust ${r.metrics.trust}</span>
                      <span>Affection ${r.metrics.affection}</span>
                      <span>Jealousy ${r.metrics.jealousy}</span>
                      <span>Suspicion ${r.metrics.suspicion}</span>
                    </div>
                    ${
                      visualClues.length || clues.length
                        ? [
                            ...visualClues.map((vc) =>
                              vc.isFalse && vc.explained
                                ? `<p class="clue-false-explained">• <strong>Day ${vc.day} (${vc.timeSlot}):</strong> ${vc.title} — ${vc.detail}</p>`
                                : `<p>• <strong>Day ${vc.day} (${vc.timeSlot}):</strong> ${vc.title} — ${vc.detail}</p>`
                            ),
                            ...clues.map((c) => `<p>• <strong>Day ${c.day}:</strong> ${c.text}</p>`),
                          ].join('')
                        : `<p>No evidence logged yet. Tap glowing clues in the building or Observe tenants.</p>`
                    }
                    <div class="pill-group" style="margin-top:4px;">
                      ${Object.values(SOCIAL_INTERVENTIONS)
                        .filter((act) => act.tones.includes(meta.tone))
                        .map(
                          (act) => `
                          <button class="btn" style="font-size:11px;padding:4px 8px;"
                            data-intervene-rel="${r.id}"
                            data-intervene-act="${act.id}"
                            title="${act.description}"
                            ${s.phase === 'evening' && s.energy < act.cost ? 'disabled' : ''}>
                            ${act.icon} ${act.label} (${act.cost}E)
                          </button>`
                        )
                        .join('')}
                    </div>
                  </div>
                `;
              })
              .join('')
          : `<p>No relationships discovered yet. Observe tenants to uncover connections and loyalty clues.</p>`}
      `;

      const historyTabHTML = `
        <div class="list-box">
          <div class="list-row"><strong>My Notes & Pins</strong><span class="tag">Saved</span></div>
          <div style="display:flex;gap:6px;">
            <input id="record-note-input" type="text" placeholder="Write a note (e.g., Check 2B late)..." style="flex:1;background:#0d1528;border:1px solid var(--panel-border);border-radius:8px;color:#fff;padding:6px 8px;font-size:12px;" />
            <button class="btn btn-primary" data-action="add-note">Add</button>
          </div>
          ${(s.recordNotes || []).map((n) => {
            const pinned = (s.pinnedIds || []).includes(n.id);
            return `<div class="list-row"><span>${pinned ? '📌 ' : ''}<strong>Day ${n.day}:</strong> ${n.text}</span><button class="btn" style="padding:2px 6px;font-size:11px;" data-pin-id="${n.id}">${pinned ? 'Unpin' : 'Pin'}</button></div>`;
          }).join('') || '<p>No personal notes yet.</p>'}
        </div>
        <div class="list-box">
          <div class="list-row"><strong>Building History Log</strong><span class="tag">Events</span></div>
          ${(s.socialHistory || []).length
            ? s.socialHistory
                .slice()
                .reverse()
                .map((h, idx) => {
                  const hid = `hist_${h.day}_${idx}`;
                  const pinned = (s.pinnedIds || []).includes(hid);
                  return `<div class="list-row"><span>${pinned ? '📌 ' : ''}<strong>Day ${h.day}:</strong> ${h.text}</span><button class="btn" style="padding:2px 6px;font-size:11px;" data-pin-id="${hid}">${pinned ? 'Unpin' : 'Pin'}</button></div>`;
                })
                .join('')
            : '<p>No fights, breakups, or major events logged yet.</p>'}
        </div>
      `;

      const unlockedChapters = CHAPTERS.filter((c) => c.day <= s.day);
      const storyTabHTML = `
        ${unlockedChapters
          .map(
            (c) => `<div class="list-box">
              <div class="list-row"><strong>${c.title}</strong><span class="tag">Day ${c.day}</span></div>
              <p>${c.summary}</p>
              ${c.willClue ? `<p style="color:var(--accent-warm);">${c.willClue}</p>` : ''}
            </div>`
          )
          .join('')}
        ${
          s.day >= 4
            ? `<div class="list-box">
                <div class="list-row"><strong>The Second Will Decision</strong><span class="tag">${s.story?.willChoice ? s.story.willChoice.toUpperCase() : 'Undecided'}</span></div>
                <p>Reveal the second will naming Meera Nair to Mira, or keep it hidden so Mira inherits alone?</p>
                <div class="pill-group">
                  <button class="btn ${s.story?.willChoice === 'reveal' ? 'active' : ''}" data-will-choice="reveal">Reveal Second Will</button>
                  <button class="btn ${s.story?.willChoice === 'hide' ? 'active' : ''}" data-will-choice="hide">Hide Second Will</button>
                </div>
              </div>`
            : `<p>Keep playing to Day 4 to uncover all clues about the Second Will.</p>`
        }
      `;

      return `
        <div class="modal-backdrop">
          <div class="modal-card">
            <div class="list-row">
              <h2>📖 Record Book</h2>
              <span class="tag">Paused</span>
            </div>
            <div class="segmented" style="flex-wrap:wrap;">
              <button class="btn ${tab === 'flats' ? 'active' : ''}" data-journal-tab="flats">Flats</button>
              <button class="btn ${tab === 'relationships' ? 'active' : ''}" data-journal-tab="relationships">Relationships</button>
              <button class="btn ${tab === 'history' ? 'active' : ''}" data-journal-tab="history">History & Notes</button>
              <button class="btn ${tab === 'story' ? 'active' : ''}" data-journal-tab="story">Story</button>
            </div>
            ${tab === 'flats' ? flatsTabHTML : tab === 'relationships' ? relTabHTML : tab === 'history' ? historyTabHTML : storyTabHTML}
            <div class="modal-actions">
              <button class="btn btn-primary" data-action="close-journal">Resume</button>
            </div>
          </div>
        </div>
      `;
    }

    const journalHTML = s.showJournal ? buildJournalWebHTML() : '';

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
                <span>Walkthrough</span>
                <button class="btn" data-action="replay-tutorial">Replay (8 Steps)</button>
              </div>
              <div class="list-row">
                <span>Audio</span>
                <button class="btn" data-action="toggle-mute">${s.muted ? 'Unmute' : 'Mute'}</button>
              </div>
              <div class="list-row">
                <span>Save Data</span>
                <div class="pill-group">
                  <button class="btn" data-action="export-save">Export JSON</button>
                  <button class="btn" data-action="import-save">Import JSON</button>
                  <input id="save-import-input" type="file" accept="application/json,.json" style="display:none;" />
                </div>
              </div>
            </div>
            <div class="list-box">
              <div class="list-row"><strong>Controls & Shortcuts</strong><span class="tag">Desktop & Touch</span></div>
              <div class="controls-grid">
                <div><span class="kbd">1</span>–<span class="kbd">9</span> Cast unlocked powers</div>
                <div><span class="kbd">O</span> Observe selected tenant</div>
                <div><span class="kbd">J</span> Open / pause Record Book</div>
                <div><span class="kbd">Space</span> Pause / resume evening</div>
                <div><span class="kbd">F</span> Toggle fullscreen</div>
                <div><span class="kbd">Tap ×2</span> Open flat’s Record page</div>
                <div><span class="kbd">Drag</span> Pan across building</div>
                <div><span class="kbd">Pinch / Scroll</span> Zoom camera</div>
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
          <div class="hud-card stat-chip"><span class="label">Day</span> ${s.day}${s.story?.endlessMode ? ' <span class="tag">∞ Endless</span>' : ''}</div>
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
          <button class="btn hud-card" data-action="open-journal" title="Record Book (J)">📖 Record Book</button>
          <button class="btn hud-card ${isFullscreen() ? 'active' : ''}" data-action="toggle-fullscreen" title="Fullscreen (F)">⛶</button>
          <button class="btn hud-card" data-action="open-settings">⚙️</button>
        </div>
      </div>

      <div class="bottom-dock">
        <div class="hud-card inspector-card hud-interactive">
          <div class="inspector-header">
            <span class="inspector-title">${selectedFlat ? selectedFlat.label : 'Select a Flat'} ${selectedFlat ? `<button class="btn" style="padding:2px 6px;font-size:11px;margin-left:4px;" data-open-flat-record="${selectedFlat.id}">📖 Page</button>` : ''}</span>
            <span class="tag">${selectedTenant ? (selectedTenant.alignmentKnown ? (selectedTenant.alignment === 'good' ? 'Good Tenant' : 'Bad Tenant') : 'Unknown Type') : 'Vacant'}</span>
          </div>
          ${
            selectedTenant
              ? `
            <div class="list-row">
              <span style="font-size:13px;font-weight:600;">${selectedTenant.name} <span style="color:var(--text-muted);font-weight:400;">(${selectedTenant.role})</span></span>
              <button class="btn" style="padding:3px 8px;font-size:11px;" data-action="observe-tenant" title="Observe (O)">👁 Observe [O]</button>
            </div>
            <div style="font-size:11.5px;color:var(--accent-warm);">Now: ${selectedTenant.activity || 'Active'}</div>
            <div class="meter-row"><span>😊 Comfort</span><div class="meter-track"><div class="meter-fill meter-comfort" style="width:${selectedTenant.meters.comfort}%"></div></div><span>${selectedTenant.meters.comfort}</span></div>
            <div class="meter-row"><span>😱 Fear</span><div class="meter-track"><div class="meter-fill meter-fear" style="width:${selectedTenant.meters.fear}%"></div></div><span>${selectedTenant.meters.fear}</span></div>
            <div class="meter-row"><span>🕵️ Suspicion</span><div class="meter-track"><div class="meter-fill meter-suspicion" style="width:${selectedTenant.meters.suspicion}%"></div></div><span>${selectedTenant.meters.suspicion}</span></div>
            <div style="font-size:11px;color:var(--accent-ghost);">
              Personality: ${
                selectedTenant.knownPersonalities?.length
                  ? selectedTenant.knownPersonalities.map((id) => PERSONALITIES[id]?.label || id).join(' · ')
                  : 'Unobserved'
              }
            </div>
            <div style="font-size:11px;color:var(--text-muted);">
              Habits: ${selectedTenant.knownTraits?.length ? selectedTenant.knownTraits.join(', ') : 'None observed yet'}
              ${selectedTenant.memory?.length ? ` · Remembers ${selectedTenant.memory.length} haunt(s)` : ''}
            </div>
          `
              : `<div style="font-size:12.5px;color:var(--text-muted);">Tap an occupied flat (1A–2B) to observe its tenant and haunt.</div>`
          }
        </div>

        <div class="powers-bar hud-interactive">
          ${(s.unlockedPowers || []).map((id) => {
            const p = POWERS[id];
            if (!p) return '';
            const lvl = s.powerLevels?.[id] || 1;
            const effCost = Math.max(4, Math.round(p.cost * (1 - (lvl - 1) * 0.12)));
            const cd = s.cooldowns[id] || 0;
            const disabled = s.phase !== 'evening' || cd > 0 || s.energy < effCost;
            const cdPct = cd > 0 ? Math.round((cd / p.cooldown) * 100) : 0;
            return `
              <button class="btn hud-card power-btn" data-power="${id}" ${disabled ? 'disabled' : ''}>
                <div class="power-top"><span>${p.icon} ${p.name}</span><span>[${p.hotkey}]</span></div>
                <div class="power-meta">${cd > 0 ? `CD ${cd.toFixed(1)}s` : `${effCost}E · Lv.${lvl}`}</div>
                ${cd > 0 ? `<div class="power-cd-bar" style="width:${cdPct}%"></div>` : ''}
              </button>
            `;
          }).join('')}
        </div>
      </div>

      ${
        s.tutorial?.active && !s.showSettings && s.phase !== 'gameover' && s.phase !== 'ending'
          ? (() => {
              const stepIdx = Math.min(TUTORIAL_STEPS.length - 1, Math.max(0, s.tutorial.step || 0));
              const step = TUTORIAL_STEPS[stepIdx];
              return `
                <div class="tutorial-card hud-interactive">
                  <div class="list-row">
                    <strong style="color:var(--accent-warm);font-size:13px;">${step.title}</strong>
                    <button class="btn" style="padding:2px 7px;font-size:11px;" data-action="tut-skip">Skip</button>
                  </div>
                  <p style="margin:4px 0 8px;font-size:12.5px;color:var(--text-main);line-height:1.4;">${step.text}</p>
                  <div style="display:flex;justify-content:flex-end;">
                    <button class="btn btn-primary" style="padding:4px 10px;font-size:12px;" data-action="tut-next">
                      ${stepIdx >= TUTORIAL_STEPS.length - 1 ? 'Got It!' : 'Next →'}
                    </button>
                  </div>
                </div>
              `;
            })()
          : ''
      }
      ${modalHTML}
      ${journalHTML}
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
    if (btn.dataset.unlockPower) {
      controller.unlockPower(btn.dataset.unlockPower);
      return;
    }
    if (btn.dataset.upgradePower) {
      controller.upgradePower(btn.dataset.upgradePower);
      return;
    }
    if (btn.dataset.action === 'buy-expansion') {
      controller.buyExpansion();
      return;
    }
    if (btn.dataset.buyZone) {
      controller.buySpecialZone(btn.dataset.buyZone);
      return;
    }
    if (btn.dataset.buyRepair) {
      controller.buyRepair(btn.dataset.buyRepair);
      return;
    }
    if (btn.dataset.journalTab) {
      store.update((s) => {
        s.journalTab = btn.dataset.journalTab;
      });
      return;
    }
    if (btn.dataset.journalFlat) {
      store.update((s) => {
        s.journalFlatId = btn.dataset.journalFlat;
      });
      return;
    }
    if (btn.dataset.openFlatRecord) {
      controller.openFlatRecord(btn.dataset.openFlatRecord);
      return;
    }
    if (btn.dataset.willChoice) {
      controller.chooseWill(btn.dataset.willChoice);
      return;
    }
    if (btn.dataset.pinId) {
      controller.togglePin(btn.dataset.pinId);
      return;
    }
    if (btn.dataset.action === 'add-note') {
      const inp = root.querySelector('#record-note-input');
      if (inp) controller.addRecordNote(inp.value);
      return;
    }
    if (btn.dataset.secretHelp) {
      controller.doSecretHelp(btn.dataset.secretHelp);
      return;
    }
    if (btn.dataset.interveneRel && btn.dataset.interveneAct) {
      controller.interveneRelationship(btn.dataset.interveneRel, btn.dataset.interveneAct);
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
      case 'observe-tenant':
        controller.observeSelected();
        break;
      case 'open-journal':
        store.update((s) => {
          s.showJournal = true;
          if (s.tutorial?.active && s.tutorial.step === 6) {
            s.tutorial.step = 7;
          }
        });
        break;
      case 'close-journal':
        store.update((s) => {
          s.showJournal = false;
        });
        break;
      case 'toggle-fullscreen':
        toggleFullscreen();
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
      case 'export-save': {
        const s = store.getState();
        const json = exportSaveJSON(s);
        if (!json) {
          audio.playUI('error');
          pushToast('Could not export save.');
          break;
        }
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ghost-landlord-day-${s.day}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        audio.playUI('click');
        pushToast('Save exported as JSON.');
        break;
      }
      case 'import-save': {
        const fileInput = root.querySelector('#save-import-input');
        if (fileInput) fileInput.click();
        break;
      }
      case 'tut-next':
        controller.advanceTutorial();
        break;
      case 'tut-skip':
        controller.skipTutorial();
        break;
      case 'replay-tutorial':
        controller.replayTutorial();
        break;
      case 'enter-endless':
        controller.enterEndlessMode();
        break;
      case 'reset-save':
        store.resetAll();
        onGraphicsChange(store.getState().graphics);
        pushToast('Save reset.');
        break;
    }
  });

  // Throttle live-evening DOM updates (~8 Hz) while keeping modals/phase shifts instant
  let lastRenderAt = 0;
  let pendingTimer = null;
  let lastPhase = null;
  let lastModalKey = '';

  function scheduleRender(state) {
    const modalKey = `${state.showSettings}|${state.showJournal}|${state.journalTab}|${state.journalFlatId}|${state.selectedFlatId}`;
    const immediate = state.phase !== lastPhase || modalKey !== lastModalKey || state.phase !== 'evening';
    lastPhase = state.phase;
    lastModalKey = modalKey;

    if (immediate) {
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        pendingTimer = null;
      }
      lastRenderAt = performance.now();
      render();
      return;
    }

    const now = performance.now();
    if (now - lastRenderAt >= 120) {
      lastRenderAt = now;
      render();
    } else if (!pendingTimer) {
      pendingTimer = setTimeout(() => {
        pendingTimer = null;
        lastRenderAt = performance.now();
        render();
      }, 120);
    }
  }

  store.subscribe(scheduleRender);
  render();

  root.addEventListener('change', async (e) => {
    const inp = e.target;
    if (!inp || inp.id !== 'save-import-input' || !inp.files?.[0]) return;
    try {
      const text = await inp.files[0].text();
      const res = importSaveJSON(text);
      if (!res.ok) {
        audio.playUI('error');
        pushToast(res.error || 'Import failed.');
      } else {
        audio.playUI('click');
        pushToast('Save imported! Reloading building...');
        setTimeout(() => window.location.reload(), 450);
      }
    } catch {
      audio.playUI('error');
      pushToast('Failed to read save file.');
    } finally {
      inp.value = '';
    }
  });

  document.addEventListener('fullscreenchange', render);
  document.addEventListener('webkitfullscreenchange', render);

  return { pushToast, toggleFullscreen };
}
