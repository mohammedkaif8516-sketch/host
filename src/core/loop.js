import { CONFIG } from '../config.js';
import { POWERS, ALL_POWER_IDS } from '../data/powers.js';
import { REPAIRS_DATA, SECRET_HELPS_DATA, ANTIQUE_DECOR_DATA } from '../data/economy.js';
import { EXPANSION_TIERS, SPECIAL_ZONES, getAllFlatsForTier } from '../data/flats.js';
import { EXPANSION_TENANTS_POOL, EXPANSION_RELATIONSHIPS } from '../data/expansionTenants.js';
import { findCombo } from '../data/combos.js';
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
      let issuesAssigned = 0;
      s.tenants.forEach((t, idx) => {
        t.hauntedTonight = false;
        if (typeof t.meters.sadness !== 'number') {
          t.meters.sadness = t.alignment === 'good' ? 18 : 10;
        }
        if (!t.evicted) {
          t.hasTea = false;
          if (!t.roomIssue && issuesAssigned < 2 && (idx + s.day) % 2 === 0) {
            t.roomIssue = (idx + s.day) % 4 === 0 ? 'broken_light' : 'leaking_tap';
            issuesAssigned += 1;
          }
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
      const repMult = 0.9 + ((s.reputation ?? 50) / 100) * 0.25;
      rent = Math.round(rent * repMult);

      const occupiedCount = s.tenants.filter((t) => !t.evicted).length;
      const vacantCount = Math.max(0, s.flats.length - occupiedCount);
      const upkeep = occupiedCount * 1500 + vacantCount * 2500;
      s.rentBank = Math.max(0, s.rentBank + rent - upkeep);
      s.lastRentCollected = rent;
      s.lastUpkeepPaid = upkeep;
      s.phase = 'evening';
      s.timeLeft = CONFIG.DAY_LENGTH_SECONDS;
      s.lastTimeSlot = 'early';
      const pickFlat = s.flats[(s.day - 1) % s.flats.length] || s.flats[0];
      const devFlat = s.specialZones?.lobby ? 'LOBBY' : '1A';
      const miraVisits = s.day === 1 || s.day === 2 || s.day === 4 || s.day === 5 || (s.day > 5 && s.day % 2 === 0);
      s.mira.present = miraVisits;
      s.mira.flatId = s.specialZones?.lobby ? 'LOBBY' : '1A';
      s.mira.mood = 'walk';
      s.mira.moodTimer = 0;

      s.threatState = {
        countered: false,
        targetFlatId: s.activeThreat?.id === 'greedy_developer' ? devFlat : pickFlat?.id || '1A',
        targetFloor: pickFlat?.floor || 0,
      };
      const spawned = spawnCluesForSlot(s, 'early');
      spawned.forEach((c) => {
        if (c.soundKind) audio.playClueSound(c.soundKind);
      });
      s.timeScale = 1;
      const decorMaxBonus = ANTIQUE_DECOR_DATA.reduce(
        (acc, d) => acc + (s.antiqueDecor?.[d.id] ? d.maxEnergyBonus : 0),
        0
      );
      s.maxEnergy = CONFIG.MAX_ENERGY + s.upgrades.energyCapLevel * 20 + decorMaxBonus;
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
          if (t.alignment === 'bad' && t.packingUp) {
            t.evicted = true;
            t.packingUp = false;
            bonusEnergy += 40;
            s.reputation = clamp((s.reputation ?? 50) + 8);
            onToast(`${t.name} finished packing and left Gulmohar Mansion! (+8 Rep)`);
          } else if (t.alignment === 'bad' && t.meters.fear >= 85) {
            t.packingUp = true;
            onToast(`📦 ${t.name} is packing their bags! One final night before they move out.`);
          }
          if (t.meters.suspicion >= 60) {
            s.reputation = clamp((s.reputation ?? 50) - 6);
          } else if (t.alignment === 'good' && t.meters.comfort >= 70) {
            s.reputation = clamp((s.reputation ?? 50) + 2);
          }
          // Calm-night vs. Gossip-floor Suspicion decay
          const tFlat = s.flats.find((f) => f.id === t.flatId);
          const gossipOnFloor =
            tFlat &&
            s.tenants.some((other) => {
              if (other.id === t.id || other.evicted) return false;
              const oFlat = s.flats.find((f) => f.id === other.flatId);
              return oFlat && oFlat.floor === tFlat.floor && (other.personalityIds || []).includes('gossip');
            });

          if (gossipOnFloor) {
            if (t.hauntedTonight) t.meters.suspicion = clamp(t.meters.suspicion + 3);
          } else if (!t.hauntedTonight) {
            t.meters.suspicion = clamp(t.meters.suspicion - 12);
          } else {
            t.meters.suspicion = clamp(t.meters.suspicion - 6);
          }
          t.meters.fear = clamp(t.meters.fear - 6);
          const festBonus = s.currentEvent?.modifiers?.nightlyComfortBonus || 0;
          if (festBonus > 0) {
            t.meters.comfort = clamp(t.meters.comfort + festBonus);
          }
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
          if (avgGoodComfort < 50 || s.rentBank < 15000 || (s.mira?.trust ?? 55) < 35) {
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
    const flickerMod = powerId === 'flicker_lights' ? (s.currentEvent?.modifiers?.flickerCostMult ?? 1) : 1;
    const effectiveCost = Math.max(4, Math.round(power.cost * (1 - (pLevel - 1) * 0.12) * flickerMod));
    const decorCdRed = ANTIQUE_DECOR_DATA.reduce(
      (acc, d) => acc + (s.antiqueDecor?.[d.id] ? d.cooldownReduction : 0),
      0
    );
    const effectiveCd = Math.max(
      2,
      +(power.cooldown * (1 - (pLevel - 1) * 0.1) * (1 - decorCdRed)).toFixed(1)
    );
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

      // Mira 3D presence reactions (gentle vs harsh powers + Day 4 physical Second Will reveal)
      if (st.mira?.present && st.selectedFlatId === st.mira.flatId) {
        if (st.day >= 4 && !st.story?.willChoice && (powerId === 'knock' || powerId === 'move_object')) {
          st.story.willChoice = 'reveal';
          st.mira.trust = clamp(st.mira.trust + 10);
          st.mira.mood = 'happy';
          st.mira.moodTimer = 4.0;
          st.socialHistory.push({
            day: st.day,
            text: 'You nudged the Second Will out of the fuse box right at Mira’s feet!',
          });
          audio.playComboChime();
          onToast('📜 The Second Will slid right to Mira’s feet! Choice set to REVEAL (+10 Mira Trust).');
        } else if (powerId === 'creak' || powerId === 'ghostly_cat') {
          st.mira.trust = clamp(st.mira.trust + 12);
          st.mira.mood = 'happy';
          st.mira.moodTimer = 3.5;
          onToast('💛 Mira pauses and smiles—she feels a warm, familiar presence (+12 Mira Trust).');
        } else if (['cold_spot', 'move_object', 'slam_door', 'whisper'].includes(powerId)) {
          st.mira.trust = clamp(st.mira.trust - 14);
          st.mira.mood = 'scared';
          st.mira.moodTimer = 3.5;
          onToast('😟 Mira shivers and steps back—she worries the building is unsafe (-14 Mira Trust).');
        }
      }

      // Interactive Threat Counterplay check
      if (st.activeThreat && !st.threatState?.countered) {
        const th = st.activeThreat;
        const ts = st.threatState || { targetFlatId: '1A', targetFloor: 0 };
        const castFlat = st.flats.find((f) => f.id === st.selectedFlatId);
        const powerOk = (th.counterPowers || []).includes(powerId);
        let locOk = false;
        if (th.counterMode === 'any_flat') locOk = true;
        else if (th.counterMode === 'target_flat') locOk = st.selectedFlatId === ts.targetFlatId;
        else if (th.counterMode === 'other_floor') locOk = castFlat && castFlat.floor !== ts.targetFloor;

        if (powerOk && locOk) {
          st.threatState.countered = true;
          st.energy = Math.min(st.maxEnergy, st.energy + (th.energyReward || 0));
          audio.playComboChime();
          onToast(th.counterSuccess || `${th.name} countered!`);
        }
      }

      if (st.selectedFlatId === 'ELEVATOR') {
        if (powerId === 'flicker_lights') {
          st.tenants.forEach((t) => {
            if (!t.evicted && t.alignment === 'bad') {
              t.meters.fear = clamp(t.meters.fear + 10);
              t.meters.suspicion = clamp(t.meters.suspicion + 3);
            }
          });
          onToast('🛗 Elevator lights strobed! Bad tenants in the block felt a chill (+10 Fear).');
        } else if (powerId === 'cold_spot' || powerId === 'slam_door' || powerId === 'move_object') {
          st.tenants.forEach((t) => {
            if (!t.evicted && t.alignment === 'bad') {
              t.meters.fear = clamp(t.meters.fear + 14);
              t.meters.suspicion = clamp(t.meters.suspicion + 5);
            }
          });
          onToast('🛗 You stalled the elevator mid-shaft! Rattled bad tenants (+14 Fear).');
        } else {
          st.tenants.forEach((t) => {
            if (t.evicted) return;
            if (t.alignment === 'good') t.meters.comfort = clamp(t.meters.comfort + 4);
            else t.meters.fear = clamp(t.meters.fear + 6);
          });
          onToast(`🛗 Your ${power.name} echoed through the elevator shaft.`);
        }
        return;
      }

      if (!tenant) {
        if (powerId === 'knock' || powerId === 'move_object') {
          const flatObj = st.flats.find((f) => f.id === st.selectedFlatId);
          if (flatObj) {
            st.floorDecoys[flatObj.floor] = 12;
            st.tenants.forEach((other) => {
              if (other.evicted) return;
              const oFlat = st.flats.find((f) => f.id === other.flatId);
              if (oFlat && oFlat.floor === flatObj.floor) {
                other.meters.suspicion = clamp(other.meters.suspicion - 6);
              }
            });
            onToast(`🎭 Empty-Room Decoy on Floor ${flatObj.floor + 1}! Neighbours distracted (-6 Suspicion, -35% Suspicion for 12s).`);
            return;
          }
        }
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
        const threatFear = st.threatState?.countered ? 1 : (st.activeThreat?.modifiers?.fearMult ?? 1);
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
            (st.threatState?.countered ? 1 : (st.activeThreat?.modifiers?.suspicionMult ?? 1))
        );
      }

      // Apply active Floor Decoy suspicion reduction
      const targetFlatObj = st.flats.find((f) => f.id === st.selectedFlatId);
      if (targetFlatObj && (st.floorDecoys?.[targetFlatObj.floor] || 0) > 0) {
        dSusp = Math.round(dSusp * 0.65);
      }

      // Check for 2-power Haunt Combo within 8s window
      const prevWin = st.comboWindows?.[st.selectedFlatId];
      const combo = prevWin && prevWin.timeLeft > 0 ? findCombo(prevWin.powerId, powerId, tenant.alignment) : null;
      if (combo) {
        dFear = Math.round(dFear * combo.fearMult);
        dSusp = Math.round(dSusp * combo.suspMult) + (combo.extraSusp || 0);
        dComfort += combo.extraComfort || 0;
        delete st.comboWindows[st.selectedFlatId];
        audio.playComboChime();
        onToast(combo.note);
      } else {
        st.comboWindows[st.selectedFlatId] = { powerId, timeLeft: 8 };
      }

      tenant.hauntedTonight = true;
      tenant.meters.comfort = clamp(tenant.meters.comfort + dComfort);
      tenant.meters.fear = clamp(tenant.meters.fear + dFear);
      tenant.meters.suspicion = clamp(tenant.meters.suspicion + dSusp);
      tenant.mood = combo?.forceMood || (dComfort > 0 ? 'happy' : 'scared');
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
    if (s.phase !== 'evening' || s.timeScale === 0 || s.showJournal || s.showCodex) return;

    const scaledDt = dt * s.timeScale;
    const diff = getDiff(s);
    const mods = s.currentEvent?.modifiers || {};

    store.update((st) => {
      st.timeLeft = Math.max(0, st.timeLeft - scaledDt);
      const threatRegen = st.threatState?.countered ? 1 : (st.activeThreat?.modifiers?.energyRegenMult ?? 1);
      const basementMult = st.specialZones?.basement ? 1.15 : 1;
      const decorRegenBonus = ANTIQUE_DECOR_DATA.reduce(
        (acc, d) => acc + (st.antiqueDecor?.[d.id] ? d.energyRegenBonus : 0),
        0
      );
      const regen =
        CONFIG.ENERGY_REGEN_PER_SEC *
        diff.energyRegenMult *
        (mods.energyRegenMult ?? 1) *
        threatRegen *
        basementMult *
        (1 + decorRegenBonus);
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
      // Tick combo windows & floor decoys
      Object.keys(st.comboWindows || {}).forEach((fid) => {
        st.comboWindows[fid].timeLeft -= scaledDt;
        if (st.comboWindows[fid].timeLeft <= 0) delete st.comboWindows[fid];
      });
      Object.keys(st.floorDecoys || {}).forEach((fl) => {
        st.floorDecoys[fl] -= scaledDt;
        if (st.floorDecoys[fl] <= 0) delete st.floorDecoys[fl];
      });
      if (st.mira?.present && st.mira.moodTimer > 0) {
        st.mira.moodTimer -= scaledDt;
        if (st.mira.moodTimer <= 0) st.mira.mood = 'walk';
      }
      st.tenants.forEach((t) => {
        if (t.evicted) return;
        if (typeof t.meters.sadness !== 'number') t.meters.sadness = 15;
        if (t.roomIssue) {
          t.meters.sadness = clamp(t.meters.sadness + 0.5 * scaledDt);
          t.meters.comfort = clamp(t.meters.comfort - 0.3 * scaledDt);
        } else if (t.meters.comfort < 45) {
          t.meters.sadness = clamp(t.meters.sadness + 0.25 * scaledDt);
        }
      });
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
    buyAntiqueDecor(decorId) {
      const s = store.getState();
      const d = ANTIQUE_DECOR_DATA.find((x) => x.id === decorId);
      if (!d || s.antiqueDecor?.[decorId] || s.rentBank < d.costRent) {
        audio.playUI('error');
        return;
      }
      audio.playUI('click');
      store.update(
        (st) => {
          st.rentBank -= d.costRent;
          st.antiqueDecor[decorId] = true;
          st.reputation = clamp((st.reputation ?? 50) + (d.reputationBonus || 0));
          const decorMaxBonus = ANTIQUE_DECOR_DATA.reduce(
            (acc, item) => acc + (st.antiqueDecor?.[item.id] ? item.maxEnergyBonus : 0),
            0
          );
          st.maxEnergy = CONFIG.MAX_ENERGY + st.upgrades.energyCapLevel * 20 + decorMaxBonus;
        },
        { save: true }
      );
      onToast(`Placed ${d.icon} ${d.name} (${d.bonusText})!`);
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
    performCareAction(actionId) {
      const s = store.getState();
      if (s.phase !== 'evening') return;
      const tenant = s.tenants.find((t) => !t.evicted && t.flatId === s.selectedFlatId);
      if (!tenant) {
        audio.playUI('error');
        onToast('Select an occupied suite first.');
        return;
      }

      const defs = {
        fix_light: { cost: 8, fx: 'care_light', req: 'broken_light', dC: 14, dSad: -16, dSusp: -5, msg: '💡 You fixed the flickering lamp! Room feels warm again.' },
        fix_tap: { cost: 8, fx: 'care_tap', req: 'leaking_tap', dC: 14, dSad: -14, dSusp: -4, msg: '🚰 You tightened the leaking tap! Quiet and dry.' },
        leave_flowers: { cost: 10, fx: 'care_flowers', req: null, dC: 12, dSad: -28, dSusp: -6, msg: '💐 You left a fresh 3D bouquet of flowers in their suite!' },
        warm_tea: { cost: 6, fx: 'care_tea', req: null, dC: 10, dSad: -14, dSusp: -3, msg: '☕ You left a warm cup of tea on the table.' },
      };

      const act = defs[actionId];
      if (!act) return;
      if (act.req && tenant.roomIssue !== act.req) {
        audio.playUI('error');
        return;
      }
      if (s.energy < act.cost) {
        audio.playUI('error');
        onToast(`Need ${act.cost} Ghost Energy.`);
        return;
      }

      audio.playComboChime();
      store.update(
        (st) => {
          const t = st.tenants.find((x) => x.id === tenant.id);
          if (!t) return;
          st.energy = Math.max(0, st.energy - act.cost);
          if (act.req) t.roomIssue = null;
          if (actionId === 'leave_flowers') t.hasFlowers = true;
          if (actionId === 'warm_tea') t.hasTea = true;
          t.meters.comfort = clamp(t.meters.comfort + act.dC);
          t.meters.sadness = clamp((t.meters.sadness ?? 15) + act.dSad);
          t.meters.suspicion = clamp(t.meters.suspicion + act.dSusp);
          t.mood = 'happy';
          t.moodTimer = 3.5;
        },
        { save: true }
      );
      onPowerFX?.(act.fx, s.selectedFlatId, null);
      onToast(act.msg);
    },
    toggleRideElevator() {
      audio.playUI('click');
      store.update((st) => {
        st.ridingElevator = !st.ridingElevator;
        if (st.ridingElevator) {
          st.cameraMode = 'pov';
        }
      });
      if (store.getState().ridingElevator) {
        onToast('🛗 Riding the elevator! Move with WASD/pad or click Exit to step out.');
      }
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
