import { CONFIG } from '../config.js';
import { POWERS, PHASE1_POWER_IDS } from '../data/powers.js';
import { DAILY_EVENTS } from '../data/events.js';
import { audio } from './audio.js';

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}

export function createGameController(store, { onToast, onPowerFX }) {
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
          rent += Math.round(CONFIG.BASE_RENT * mult * diff.rentMult);
        }
      });
      s.rentBank += rent;
      s.lastRentCollected = rent;
      s.phase = 'evening';
      s.timeLeft = CONFIG.DAY_LENGTH_SECONDS;
      s.timeScale = 1;
      s.maxEnergy = CONFIG.MAX_ENERGY + s.upgrades.energyCapLevel * 20;
      s.energy = s.maxEnergy;
      PHASE1_POWER_IDS.forEach((id) => {
        s.cooldowns[id] = 0;
      });
    });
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
          if (s.repairs.corridorTapFixed) {
            t.meters.comfort = clamp(t.meters.comfort + 5);
          }
        });
        s.energyBank += bonusEnergy;
        s.lastEnergyEarned = bonusEnergy;
        s.phase = 'night';
        s.timeScale = 0;
      },
      { save: true }
    );
  }

  function startNextDay() {
    audio.playUI('click');
    store.update(
      (s) => {
        s.day += 1;
        s.phase = 'morning';
        s.currentEvent = DAILY_EVENTS[(s.day - 1) % DAILY_EVENTS.length];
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
    if (s.energy < power.cost) {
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
      st.energy = Math.max(0, st.energy - power.cost);
      st.cooldowns[powerId] = power.cooldown;

      if (!tenant) {
        onToast(`You used ${power.name} in vacant Flat ${st.selectedFlatId}.`);
        return;
      }

      const react = tenant.powerReactions?.[powerId] || { comfort: 1, fear: 1, suspicion: 1 };
      let dComfort = power.effects.comfort;
      let dFear = power.effects.fear;
      let dSusp = power.effects.suspicion;

      // Positive comfort override (e.g., Meera enjoys Creak)
      if (powerId === 'creak' && react.comfort > 0 && tenant.alignment === 'good') {
        dComfort = react.comfort;
        dFear = react.fear;
        dSusp = Math.round(dSusp * (react.suspicion ?? 0.5));
      } else {
        dComfort = Math.round(dComfort * (react.comfort ?? 1));
        dFear = Math.round(dFear * (react.fear ?? 1) * diff.fearMult * (mods.fearMult ?? 1));
        const creakMod = powerId === 'creak' ? (mods.creakSuspicionMult ?? 1) : 1;
        dSusp = Math.round(
          dSusp * (react.suspicion ?? 1) * diff.suspicionMult * (mods.suspicionMult ?? 1) * creakMod
        );
      }

      tenant.meters.comfort = clamp(tenant.meters.comfort + dComfort);
      tenant.meters.fear = clamp(tenant.meters.fear + dFear);
      tenant.meters.suspicion = clamp(tenant.meters.suspicion + dSusp);
      tenant.mood = dComfort > 0 ? 'happy' : 'scared';
      tenant.moodTimer = 3.2;

      onToast(react.note || `${power.name} hit Flat ${st.selectedFlatId}.`);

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
    if (s.phase !== 'evening' || s.timeScale === 0) return;

    const scaledDt = dt * s.timeScale;
    const diff = getDiff(s);
    const mods = s.currentEvent?.modifiers || {};

    store.update((st) => {
      st.timeLeft = Math.max(0, st.timeLeft - scaledDt);
      const regen =
        CONFIG.ENERGY_REGEN_PER_SEC * diff.energyRegenMult * (mods.energyRegenMult ?? 1);
      st.energy = Math.min(st.maxEnergy, st.energy + regen * scaledDt);

      PHASE1_POWER_IDS.forEach((id) => {
        if (st.cooldowns[id] > 0) {
          st.cooldowns[id] = Math.max(0, st.cooldowns[id] - scaledDt);
        }
      });

      st.tenants.forEach((t) => {
        if (t.evicted) return;
        if (t.moodTimer > 0) {
          t.moodTimer -= scaledDt;
          if (t.moodTimer <= 0) t.mood = 'walk';
        }
      });
    });

    if (store.getState().timeLeft <= 0) {
      finishEvening();
    }
  }

  return {
    startEvening,
    finishEvening,
    startNextDay,
    castPower,
    buyRepairTap,
    buyEnergyUpgrade,
    tick,
  };
}
