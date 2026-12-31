import { CONFIG } from '../config.js';
import { POWERS, ALL_POWER_IDS } from '../data/powers.js';
import { REPAIRS_DATA, SECRET_HELPS_DATA } from '../data/economy.js';
import { EXPANSION_TIERS, SPECIAL_ZONES, getAllFlatsForTier } from '../data/flats.js';
import { EXPANSION_TENANTS_POOL, EXPANSION_RELATIONSHIPS } from '../data/expansionTenants.js';
import { CHAPTERS, ENDINGS } from '../data/chapters.js';
import { THREATS_DATA } from '../data/threats.js';
import { DAILY_EVENTS } from '../data/events.js';
import { audio } from './audio.js';
import {
  getRoutineForTenant,
  evaluateMemory,
  recordMemory,
  applyRelationshipRipple,
  observeTenant,
  getPersonalityProfile,
  tickPersonalityComfort,
  discoverRelationshipClue,
  performIntervention,
  simulateOvernightSocial,
  getTimeSlot,
  spawnCluesForSlot,
  collectClue,
  checkClueWithPower,
  buildMorningWatchlist,
} from './social.js';

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}

export function createGameController(store, { onToast, onPowerFX, onBuildingChanged }) {
  function getDiff(state) {
    return CONFIG.DIFFICULTIES[state.difficulty] || CONFIG.DIFFICULTIES.normal;
  }

  function startEvening() {
    audio.unlock();
    audio.playChime('morning');
    store.update((s) => {
      const diff = getDiff(s);
      let rent = 0;
      s.tenants.forEach((t) => {
        if (!t.evicted) {
          const flat = s.flats.find((f) => f.id === t.flatId);
          const mult = flat ? flat.rentMultiplier : 1;
          const repairRentBonus = REPAIRS_DATA.reduce(
            (acc, r) => acc + (s.repairs?.[r.id] ? r.rentBonus : 0),
            0
          );
          const threatRentMult = s.activeThreat?.modifiers?.rentMult ?? 1;
          const lobbyBonus = s.specialZones?.lobby ? 0.1 : 0;
          rent += Math.round(CONFIG.BASE_RENT * mult * (1 + repairRentBonus + lobbyBonus) * diff.rentMult * threatRentMult);
        }
      });
      s.rentBank += rent;
      s.lastRentCollected = rent;
      s.phase = 'evening';
      s.timeLeft = CONFIG.DAY_LENGTH_SECONDS;
      s.lastTimeSlot = 'early';
      const spawned = spawnCluesForSlot(s, 'early');
      spawned.forEach((c) => {
        if (c.soundKind) audio.playClueSound(c.soundKind);
      });
      s.timeScale = 1;
      s.maxEnergy = CONFIG.MAX_ENERGY + s.upgrades.energyCapLevel * 20;
      s.energy = s.maxEnergy;
      ALL_POWER_IDS.forEach((id) => {
        s.cooldowns[id] = 0;
      });
    });
    if (store.getState().tutorial?.active && store.getState().tutorial.step === 0) {
      store.update((st) => {
        st.tutorial.step = 1;
      });
    }
    onToast('Evening begins. Select a flat or object, then trigger a power.');
  }

  function finishEvening() {
    audio.playChime('night');
    store.update(
      (s) => {
        let bonusEnergy = 25;
        s.tenants.forEach((t) => {
          if (t.evicted) return;
          // Evict bad tenant if fear is high enough and comfort is low
          if (t.alignment === 'bad' && t.meters.fear >= 85) {
            t.evicted = true;
            bonusEnergy += 40;
            onToast(`${t.name} packed up and fled Gulmohar Mansion!`);
          }
          // Natural overnight settling
          t.meters.suspicion = clamp(t.meters.suspicion - 8);
          t.meters.fear = clamp(t.meters.fear - 6);
          const repairComfort = REPAIRS_DATA.reduce(
            (acc, r) => acc + (s.repairs?.[r.id] ? r.nightlyComfort : 0),
            0
          );
          const roofComfort = s.specialZones?.roof ? 5 : 0;
          if (repairComfort + roofComfort > 0) {
            t.meters.comfort = clamp(t.meters.comfort + repairComfort + roofComfort);
          }
        });
        // Save missed important clues so they can reappear on a later day
        (s.activeClues || []).forEach((c) => {
          if (c.important && !(s.missedClueIds || []).includes(c.id)) {
            s.missedClueIds.push(c.id);
          }
        });
        s.activeClues = [];
        simulateOvernightSocial(s);
        s.energyBank += bonusEnergy;
        s.lastEnergyEarned = bonusEnergy;
        s.phase = 'night';
        s.timeScale = 0;
      },
      { save: true }
    );
  }

  function moveInNewTenants(st, maxToMove = 4) {
    const occupiedFlats = new Set(st.tenants.filter((t) => !t.evicted).map((t) => t.flatId));
    const vacantFlats = st.flats.filter((f) => !occupiedFlats.has(f.id));
    if (vacantFlats.length === 0) return 0;

    const existingIds = new Set(st.tenants.map((t) => t.id));
    const available = EXPANSION_TENANTS_POOL.filter((t) => !existingIds.has(t.id));
    let moved = 0;

    for (const flat of vacantFlats) {
      if (moved >= maxToMove || st.tenants.filter((t) => !t.evicted).length >= CONFIG.MAX_TENANTS) break;
      const tpl = available.shift();
      if (!tpl) break;
      st.tenants.push({
        ...tpl,
        flatId: flat.id,
        evicted: false,
        mood: 'walk',
        moodTimer: 0,
        activity: tpl.routine?.early?.activity || 'Unpacking boxes',
        alignmentKnown: false,
        knownTraits: [],
        knownPersonalities: [],
        memory: [],
        meters: { ...tpl.startMeters },
      });
      st.socialHistory.push({ day: st.day, text: `${tpl.name} (${tpl.role}) moved into Flat ${flat.id}.` });
      moved += 1;
    }

    // Activate any expansion relationships whose both members now live in the building
    const activeIds = new Set(st.tenants.filter((t) => !t.evicted).map((t) => t.id));
    const relIds = new Set((st.relationships || []).map((r) => r.id));
    EXPANSION_RELATIONSHIPS.forEach((er) => {
      if (!relIds.has(er.id) && activeIds.has(er.a) && activeIds.has(er.b)) {
        st.relationships.push({
          ...er,
          metrics: { ...er.metrics },
          foundClues: [],
          secret: { ...er.secret, clues: [...er.secret.clues] },
        });
      }
    });

    return moved;
  }

  function startNextDay() {
    audio.playUI('click');
    store.update(
      (s) => {
        s.day += 1;
        s.currentEvent = DAILY_EVENTS[(s.day - 1) % DAILY_EVENTS.length];
        s.story.chapter = Math.min(CHAPTERS.length, s.day);
        if (s.day >= 2 && s.day <= 4) {
          s.story.willCluesFound = Math.max(s.story.willCluesFound, s.day - 1);
        }
        s.activeThreat = s.day >= 2 ? THREATS_DATA[(s.day - 2) % THREATS_DATA.length] : null;
        const newcomers = moveInNewTenants(s, 2);
        if (newcomers > 0) onBuildingChanged?.();
        buildMorningWatchlist(s);

        // Evaluate endings at Dawn of Day 6 (unless already in Endless Mode)
        if (s.day >= 6 && !s.story?.endlessMode) {
          const goodTenants = s.tenants.filter((t) => t.alignment === 'good' && !t.evicted);
          const avgGoodComfort =
            goodTenants.length > 0
              ? goodTenants.reduce((acc, t) => acc + t.meters.comfort, 0) / goodTenants.length
              : 0;
          if (avgGoodComfort < 50 || s.rentBank < 15000) {
            s.story.endingId = ENDINGS.wrecking_ball.id;
          } else if (s.story.willChoice === 'reveal') {
            s.story.endingId = ENDINGS.shared_legacy.id;
          } else {
            s.story.endingId = ENDINGS.miras_sanctuary.id;
          }
          s.phase = 'ending';
          s.timeScale = 0;
        } else {
          s.phase = 'morning';
        }
      },
      { save: true }
    );
  }

  function castPower(powerId) {
    audio.unlock();
    const s = store.getState();
    if (s.phase !== 'evening') return;
    const power = POWERS[powerId];
    if (!power) return;

    if (!s.selectedFlatId) {
      audio.playUI('error');
      onToast('Tap a flat first.');
      return;
    }
    if (s.cooldowns[powerId] > 0) {
      audio.playUI('error');
      onToast(`${power.name} is cooling down.`);
      return;
    }
    if (!(s.unlockedPowers || []).includes(powerId)) {
      audio.playUI('error');
      onToast(`Unlock ${power.name} in the Night Summary first.`);
      return;
    }
    const pLevel = (s.powerLevels?.[powerId] || 1);
    const effectiveCost = Math.max(4, Math.round(power.cost * (1 - (pLevel - 1) * 0.12)));
    const effectiveCd = Math.max(2, +(power.cooldown * (1 - (pLevel - 1) * 0.1)).toFixed(1));
    if (s.energy < effectiveCost) {
      audio.playUI('error');
      onToast('Not enough Ghost Energy.');
      return;
    }

    const tenant = s.tenants.find((t) => !t.evicted && t.flatId === s.selectedFlatId);
    const diff = getDiff(s);
    const mods = s.currentEvent?.modifiers || {};

    audio.playPower(powerId);
    onPowerFX(powerId, s.selectedFlatId, s.selectedPropId);

    store.update((st) => {
      st.energy = Math.max(0, st.energy - effectiveCost);
      st.cooldowns[powerId] = effectiveCd;

      if (!tenant) {
        onToast(`You used ${power.name} in vacant Flat ${st.selectedFlatId}.`);
        return;
      }

      const react = tenant.powerReactions?.[powerId] || { comfort: 1, fear: 1, suspicion: 1 };
      const routine = getRoutineForTenant(tenant, st.timeLeft);
      const mem = evaluateMemory(tenant, powerId, st.day);
      const pProf = getPersonalityProfile(tenant);
      let dComfort = power.effects.comfort;
      let dFear = power.effects.fear;
      let dSusp = power.effects.suspicion;

      const lvlMult = 1 + (pLevel - 1) * 0.18;
      // Positive comfort overrides (Creak for cosy good tenants, Ghostly Cat for good tenants)
      if (powerId === 'ghostly_cat' && tenant.alignment === 'good') {
        dComfort = Math.round(14 * lvlMult);
        dFear = -6;
        dSusp = 2;
      } else if (powerId === 'dream_visit' && tenant.mood === 'sleep') {
        dComfort = -10;
        dFear = Math.round(dFear * 1.35 * lvlMult * diff.fearMult);
        dSusp = 2;
      } else if (powerId === 'creak' && react.comfort > 0 && tenant.alignment === 'good') {
        dComfort = Math.round(react.comfort * lvlMult);
        dFear = react.fear;
        dSusp = Math.round(dSusp * (react.suspicion ?? 0.5) * mem.suspMult);
      } else {
        dFear = Math.round(dFear * lvlMult);
        dComfort = Math.round(dComfort * (react.comfort ?? 1));
        const threatFear = st.activeThreat?.modifiers?.fearMult ?? 1;
        dFear = Math.round(
          dFear *
            (react.fear ?? 1) *
            diff.fearMult *
            (mods.fearMult ?? 1) *
            routine.fearMult *
            mem.fearMult *
            pProf.fearMult *
            threatFear
        );
        const creakMod = powerId === 'creak' ? (mods.creakSuspicionMult ?? 1) : 1;
        dSusp = Math.round(
          dSusp *
            (react.suspicion ?? 1) *
            diff.suspicionMult *
            (mods.suspicionMult ?? 1) *
            creakMod *
            routine.suspMult *
            mem.suspMult *
            pProf.suspMult *
            (st.activeThreat?.modifiers?.suspicionMult ?? 1)
        );
      }

      tenant.meters.comfort = clamp(tenant.meters.comfort + dComfort);
      tenant.meters.fear = clamp(tenant.meters.fear + dFear);
      tenant.meters.suspicion = clamp(tenant.meters.suspicion + dSusp);
      tenant.mood = dComfort > 0 ? 'happy' : 'scared';
      tenant.moodTimer = 3.2;

      recordMemory(tenant, powerId, st.day, routine.slot);
      const powerClueNote = checkClueWithPower(st, st.selectedFlatId, powerId);
      if (powerClueNote) {
        audio.playClueSound('chime');
        onToast(`Clue Checked: ${powerClueNote}`);
      }
      const rippleNotes = applyRelationshipRipple(st, tenant, powerId, dFear, dComfort);

      if (st.tutorial?.active && st.tutorial.step === 3) {
        st.tutorial.step = 4;
      }
      onToast(mem.note || react.note || `${power.name} hit Flat ${st.selectedFlatId}.`);
      if (rippleNotes.length > 0) {
        onToast(rippleNotes[0]);
      }

      if (tenant.meters.suspicion >= CONFIG.SUSPICION_LIMIT) {
        st.phase = 'gameover';
        st.timeScale = 0;
        st.gameOverReason = `${tenant.name} caught on to your haunting and called the paranormal press!`;
      }
    });
  }

  function buyRepairTap() {
    const s = store.getState();
    if (s.repairs.corridorTapFixed || s.rentBank < 6000) {
      audio.playUI('error');
      return;
    }
    audio.playUI('click');
    store.update(
      (st) => {
        st.rentBank -= 6000;
        st.repairs.corridorTapFixed = true;
        st.tenants.forEach((t) => {
          if (!t.evicted) t.meters.comfort = clamp(t.meters.comfort + 10);
        });
      },
      { save: true }
    );
    onToast('Corridor tap fixed! Tenants gain +5 Comfort every night.');
  }

  function buyEnergyUpgrade() {
    const s = store.getState();
    const cost = 25 + s.upgrades.energyCapLevel * 20;
    if (s.energyBank < cost) {
      audio.playUI('error');
      return;
    }
    audio.playUI('click');
    store.update(
      (st) => {
        st.energyBank -= cost;
        st.upgrades.energyCapLevel += 1;
        st.maxEnergy = CONFIG.MAX_ENERGY + st.upgrades.energyCapLevel * 20;
      },
      { save: true }
    );
    onToast(`Max Ghost Energy increased to ${store.getState().maxEnergy}!`);
  }

  function tick(dt) {
    const s = store.getState();
    if (s.phase !== 'evening' || s.timeScale === 0 || s.showJournal) return;

    const scaledDt = dt * s.timeScale;
    const diff = getDiff(s);
    const mods = s.currentEvent?.modifiers || {};

    store.update((st) => {
      st.timeLeft = Math.max(0, st.timeLeft - scaledDt);
      const threatRegen = st.activeThreat?.modifiers?.energyRegenMult ?? 1;
      const basementMult = st.specialZones?.basement ? 1.15 : 1;
      const regen =
        CONFIG.ENERGY_REGEN_PER_SEC * diff.energyRegenMult * (mods.energyRegenMult ?? 1) * threatRegen * basementMult;
      st.energy = Math.min(st.maxEnergy, st.energy + regen * scaledDt);

      ALL_POWER_IDS.forEach((id) => {
        if (st.cooldowns[id] > 0) {
          st.cooldowns[id] = Math.max(0, st.cooldowns[id] - scaledDt);
        }
      });

      const curSlot = getTimeSlot(st.timeLeft);
      if (curSlot !== st.lastTimeSlot) {
        st.lastTimeSlot = curSlot;
        const newlySpawned = spawnCluesForSlot(st, curSlot);
        newlySpawned.forEach((c) => {
          if (c.soundKind) audio.playClueSound(c.soundKind);
        });
      }
      tickPersonalityComfort(st, scaledDt);
      st.tenants.forEach((t) => {
        if (t.evicted) return;
        const r = getRoutineForTenant(t, st.timeLeft);
        t.activity = r.activity;
        if (t.moodTimer > 0) {
          t.moodTimer -= scaledDt;
          if (t.moodTimer <= 0) t.mood = r.mood;
        } else {
          t.mood = r.mood;
        }
      });
    });

    if (store.getState().timeLeft <= 0) {
      finishEvening();
    }
  }

  function observeSelected() {
    audio.unlock();
    const s = store.getState();
    const tenant = s.tenants.find((t) => !t.evicted && t.flatId === s.selectedFlatId);
    if (!tenant) {
      audio.playUI('error');
      onToast('Select an occupied flat to observe.');
      return;
    }
    if (s.phase === 'evening' && s.energy < 6) {
      audio.playUI('error');
      onToast('Need 6 Energy to observe closely.');
      return;
    }
    audio.playUI('click');
    let msg = '';
    store.update(
      (st) => {
        if (st.phase === 'evening') st.energy = Math.max(0, st.energy - 6);
        const target = st.tenants.find((t) => t.id === tenant.id);
        if (target) {
          const clueMsg = target.knownPersonalities?.length ? discoverRelationshipClue(st, target) : null;
          msg = clueMsg || observeTenant(target);
        }
      },
      { save: true }
    );
    if (store.getState().tutorial?.active && store.getState().tutorial.step === 2) {
      store.update((st) => {
        st.tutorial.step = 3;
      });
    }
    if (msg) onToast(msg);
  }

  function interveneRelationship(relId, actionId) {
    audio.unlock();
    let res = { ok: false, message: '' };
    store.update(
      (st) => {
        res = performIntervention(st, relId, actionId);
      },
      { save: true }
    );
    audio.playUI(res.ok ? 'click' : 'error');
    if (res.message) onToast(res.message);
  }

  function unlockPower(powerId) {
    const s = store.getState();
    const p = POWERS[powerId];
    if (!p || (s.unlockedPowers || []).includes(powerId) || s.energyBank < p.unlockCost) {
      audio.playUI('error');
      return;
    }
    audio.playUI('click');
    store.update(
      (st) => {
        st.energyBank -= p.unlockCost;
        st.unlockedPowers.push(powerId);
        st.powerLevels[powerId] = 1;
      },
      { save: true }
    );
    onToast(`Unlocked ${p.icon} ${p.name}!`);
  }

  function upgradePower(powerId) {
    const s = store.getState();
    const p = POWERS[powerId];
    const lvl = s.powerLevels?.[powerId] || 1;
    const cost = p ? p.upgradeCost * lvl : 999;
    if (!p || lvl >= 3 || s.energyBank < cost) {
      audio.playUI('error');
      return;
    }
    audio.playUI('click');
    store.update(
      (st) => {
        st.energyBank -= cost;
        st.powerLevels[powerId] = lvl + 1;
      },
      { save: true }
    );
    onToast(`${p.name} upgraded to Lv.${lvl + 1}!`);
  }

  function buyRepair(repairId) {
    const s = store.getState();
    const r = REPAIRS_DATA.find((x) => x.id === repairId);
    if (!r || s.repairs?.[repairId] || s.rentBank < r.costRent) {
      audio.playUI('error');
      return;
    }
    audio.playUI('click');
    store.update(
      (st) => {
        st.rentBank -= r.costRent;
        st.repairs[repairId] = true;
        st.tenants.forEach((t) => {
          if (!t.evicted) t.meters.comfort = clamp(t.meters.comfort + 8);
        });
      },
      { save: true }
    );
    onToast(`${r.name} completed! Tenants feel more at home.`);
  }

  function doSecretHelp(helpId) {
    const s = store.getState();
    const h = SECRET_HELPS_DATA.find((x) => x.id === helpId);
    if (!h || s.energyBank < h.costEnergy) {
      audio.playUI('error');
      return;
    }
    audio.playUI('click');
    store.update(
      (st) => {
        st.energyBank -= h.costEnergy;
        st.completedHelps[helpId] = (st.completedHelps[helpId] || 0) + 1;
        st.tenants.forEach((t) => {
          if (!t.evicted && t.alignment === 'good') {
            t.meters.comfort = clamp(t.meters.comfort + h.comfortBoost);
            t.meters.suspicion = clamp(t.meters.suspicion - h.suspicionDrop);
          }
        });
      },
      { save: true }
    );
    onToast(`Secret Help: ${h.name} boosted Good tenants!`);
  }

  return {
    startEvening,
    finishEvening,
    startNextDay,
    castPower,
    observeSelected,
    interveneRelationship,
    buyRepairTap,
    buyExpansion() {
      const s = store.getState();
      const next = EXPANSION_TIERS.find((t) => t.tier === (s.buildingTier || 0) + 1);
      if (!next || s.rentBank < next.costRent) {
        audio.playUI('error');
        return;
      }
      audio.playUI('click');
      store.update(
        (st) => {
          st.rentBank -= next.costRent;
          st.buildingTier = next.tier;
          st.flats = getAllFlatsForTier(st.buildingTier);
          moveInNewTenants(st, 4);
        },
        { save: true }
      );
      onBuildingChanged?.();
      onToast(`Built ${next.name}!`);
    },
    buySpecialZone(zoneId) {
      const s = store.getState();
      const z = SPECIAL_ZONES.find((x) => x.id === zoneId);
      if (!z || s.specialZones?.[zoneId] || s.rentBank < z.costRent) {
        audio.playUI('error');
        return;
      }
      audio.playUI('click');
      store.update(
        (st) => {
          st.rentBank -= z.costRent;
          st.specialZones[zoneId] = true;
        },
        { save: true }
      );
      onBuildingChanged?.();
      onToast(`Unlocked ${z.icon} ${z.name} (${z.bonusText})!`);
    },
    buyRepair,
    doSecretHelp,
    unlockPower,
    upgradePower,
    buyEnergyUpgrade,
    chooseWill(choice) {
      if (choice !== 'reveal' && choice !== 'hide') return;
      audio.playUI('click');
      store.update(
        (st) => {
          st.story.willChoice = choice;
          const note =
            choice === 'reveal'
              ? 'You decided to reveal the Second Will to Mira.'
              : 'You decided to hide the Second Will to protect Mira’s heart.';
          st.socialHistory.push({ day: st.day, text: note });
        },
        { save: true }
      );
      onToast(choice === 'reveal' ? 'Choice recorded: Reveal the Second Will.' : 'Choice recorded: Hide the Second Will.');
    },
    addRecordNote(text) {
      const clean = String(text || '').trim();
      if (!clean) return;
      audio.playUI('click');
      store.update(
        (st) => {
          st.recordNotes.push({ id: `note_${Date.now()}`, day: st.day, text: clean });
        },
        { save: true }
      );
    },
    togglePin(id) {
      audio.playUI('click');
      store.update(
        (st) => {
          if (st.pinnedIds.includes(id)) {
            st.pinnedIds = st.pinnedIds.filter((x) => x !== id);
          } else {
            st.pinnedIds.push(id);
          }
        },
        { save: true }
      );
    },
    tapClue(clueId) {
      audio.unlock();
      let found = null;
      store.update(
        (st) => {
          found = collectClue(st, clueId);
        },
        { save: true }
      );
      if (found) {
        if (store.getState().tutorial?.active && store.getState().tutorial.step === 5) {
          store.update((st) => {
            st.tutorial.step = 6;
          });
        }
        audio.playClueSound('chime');
        onToast(`Saved to Record Book: ${found.title} (Flat ${found.flatId})`);
      }
    },
    advanceTutorial(expectedStep = null) {
      audio.playUI('click');
      store.update(
        (st) => {
          if (!st.tutorial?.active) return;
          if (expectedStep !== null && st.tutorial.step !== expectedStep) return;
          if (st.tutorial.step >= 7) {
            st.tutorial.active = false;
            st.tutorial.completed = true;
          } else {
            st.tutorial.step += 1;
          }
        },
        { save: true }
      );
    },
    skipTutorial() {
      audio.playUI('click');
      store.update(
        (st) => {
          st.tutorial = { active: false, step: 0, completed: true };
        },
        { save: true }
      );
      onToast('Walkthrough skipped. You can replay it anytime in Settings.');
    },
    replayTutorial() {
      audio.playUI('click');
      store.update(
        (st) => {
          st.showSettings = false;
          st.tutorial = { active: true, step: st.phase === 'evening' ? 1 : 0, completed: false };
        },
        { save: true }
      );
    },
    enterEndlessMode() {
      audio.playUI('click');
      store.update(
        (st) => {
          st.story.endlessMode = true;
          st.phase = 'morning';
          st.socialHistory.push({
            day: st.day,
            text: 'Entered Endless Sandbox Mode — Gulmohar Mansion lives on!',
          });
        },
        { save: true }
      );
      onToast('Endless Mode active! Keep expanding to 16 flats and haunting.');
    },
    openFlatRecord(flatId) {
      audio.playUI('click');
      store.update((st) => {
        st.selectedFlatId = flatId;
        st.journalFlatId = flatId;
        st.journalTab = 'flats';
        st.showJournal = true;
      });
    },
    tick,
  };
}
