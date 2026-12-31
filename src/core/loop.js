// MURDER_MYSTERY_LOOP_V2
import { CONFIG } from '../config.js';
import { POWERS, ALL_POWER_IDS } from '../data/powers.js';
import { audio } from './audio.js';

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}

const KILLER_CLUES = {
  meera: {
    drawer: 'A stained velvet glove hidden under paintbrushes—matching the poison residue in the Lobby.',
    phone: 'Deleted message: "If he auctions those paintings tonight, I’ll stop him myself."',
    cupboard: 'An empty glass vial of bitter almond oil tucked behind the teacups.',
    tap: 'Dark paint and bitter-smelling residue freshly rinsed down the sink.',
    diary: 'Diary entry: "Tonight I take back my mother’s paintings—by any means necessary."',
    note: 'Hidden balcony note: "Drop the empty vial over the east garden wall after midnight."',
  },
  vikram: {
    drawer: 'A torn eviction notice with "HE WON’T LIVE TO FILE THIS" scrawled on the back.',
    phone: 'Sent at 11:42 PM: "Turned the bass up to drown out the noise in the Lobby."',
    cupboard: 'A heavy brass candlestick with a fresh dent hidden behind spare cables.',
    tap: 'Muddy footprints and red wax washed hurriedly into the drain.',
    diary: 'Diary entry: "He threatened to call the police by morning. I can’t let that happen."',
    note: 'Hidden balcony note: "Lobby chandelier switch is right beside the reception desk."',
  },
  arjun: {
    drawer: 'A forged lease copy with the landlord’s red-ink rejection stamp.',
    phone: 'Voice memo: "I wasn’t asleep—I met him in the Lobby at midnight to settle this."',
    cupboard: 'A spare master key to the Landlord’s Study hidden inside the tea tin.',
    tap: 'Freshly scrubbed leather gloves drying right beside the tap.',
    diary: 'Diary entry: "Got a duplicate of the master study key made today."',
    note: 'Hidden balcony note: "Tell everyone I took sleeping tea at 8 PM."',
  },
  kavya: {
    drawer: 'The landlord’s stolen study key and a torn page from his private diary.',
    phone: 'Unlisted video clip: Shows her sneaking out of the Lobby at 11:55 PM!',
    cupboard: 'A shattered camera lens matching glass shards found near the Lobby desk.',
    tap: 'Ink-stained tissues hastily rinsed down the sink.',
    diary: 'Diary entry: "He locked my memory card in his desk. I’m getting it back tonight."',
    note: 'Hidden balcony note: "Delete the 11:55 PM lobby footage before anyone sees it."',
  },
};

export function createGameController(store, { onToast, onPowerFX }) {
  function decideApplicant(accept) {
    audio.unlock();
    const s = store.getState();
    if (s.phase !== 'prologue' || !s.prologue.currentApplicantId) return;

    const appId = s.prologue.currentApplicantId;
    const flatSlots = ['1A', '1B', '2A', '2B'];

    audio.playUI('click');
    store.update(
      (st) => {
        const tenant = st.tenants.find((t) => t.id === appId);
        if (accept && tenant) {
          const assignedFlat = flatSlots[st.prologue.acceptedCount] || tenant.flatId;
          tenant.rented = true;
          tenant.flatId = assignedFlat;
          st.prologue.acceptedCount += 1;
          onToast(`✅ Rented Flat ${assignedFlat} to ${tenant.name} (₹${tenant.offer.toLocaleString('en-IN')}/mo).`);
        } else if (tenant) {
          // Declined: push them to the back of the queue with a higher offer in case we need them
          tenant.offer += 1500;
          st.prologue.queue.push(appId);
          onToast(`❌ Declined ${tenant.name}. Next applicant approaching...`);
        }

        // Remove current from front of queue
        st.prologue.queue = st.prologue.queue.filter((id, idx) => !(idx === 0 && id === appId));

        // NEXT_UNRENTED_FALLBACK: Never stall if queue has an invalid ID
        const targetCount = Math.min(4, st.tenants.length);
        const remaining = st.tenants.filter((t) => !t.rented).map((t) => t.id);
        st.prologue.queue = st.prologue.queue.filter((id) => remaining.includes(id));
        if (st.prologue.queue.length === 0 && remaining.length > 0) {
          st.prologue.queue = [...remaining];
        }

        if (st.prologue.acceptedCount >= targetCount || remaining.length === 0) {
          st.phase = 'transition';
          st.prologue.currentApplicantId = null;
          st.prologue.transitionTimer = 4.6;
          audio.playChime('night');
        } else {
          st.prologue.currentApplicantId = st.prologue.queue[0] || remaining[0] || null;
          st.prologue.applicantZ = 16.2;
          st.prologue.applicantState = 'walking';
        }
      },
      { save: true }
    );
  }

  function discoverObjectClue(obj) {
    const s = store.getState();
    if (s.phase !== 'mystery' || !obj) return;

    const tenant = s.tenants.find((t) => t.rented && t.flatId === obj.flatId);
    if (!tenant) return;

    const isKiller = tenant.id === s.mystery.killerId;
    // EXTRA_CLUE_TYPES_DIARY_NOTE
    const kindKey =
      obj.kind === 'tap' ? 'tap' :
      obj.kind === 'cupboard' ? 'cupboard' :
      obj.kind === 'phone' ? 'phone' :
      obj.kind === 'drawer' ? 'drawer' :
      obj.kind === 'diary' ? 'diary' :
      obj.kind === 'note' ? 'note' : null;
    if (!kindKey) return;

    const clueId = `${obj.flatId}_${kindKey}`;
    if (s.mystery.cluesFound.some((c) => c.id === clueId)) return;

    const text = isKiller
      ? KILLER_CLUES[tenant.id]?.[kindKey] || obj.clueText || 'Suspicious physical evidence.'
      : obj.clueText || `Nothing incriminating found in ${obj.label}—alibi seems consistent.`;

    audio.playClueSound('chime');
    store.update(
      (st) => {
        st.mystery.cluesFound.push({
          id: clueId,
          flatId: obj.flatId,
          suspectName: tenant.name.split(' ')[0],
          source: obj.label,
          text,
          isKillerClue: isKiller,
        });
      },
      { save: true }
    );
    onToast(`🔍 Evidence Logged (${obj.label}): ${text}`);
  }

  function observeSelected() {
    audio.unlock();
    const s = store.getState();
    if (s.phase !== 'mystery') return;
    const tenant = s.tenants.find((t) => t.rented && t.flatId === s.selectedFlatId);
    if (!tenant) {
      audio.playUI('error');
      onToast('Select an occupied flat to observe its resident.');
      return;
    }
    audio.playUI('click');
    store.update(
      (st) => {
        const t = st.tenants.find((x) => x.id === tenant.id);
        if (t) t.alibiKnown = true;
      },
      { save: true }
    );
    onToast(`👁️ ${tenant.name.split(' ')[0]}’s Alibi & Motive logged to Case Board.`);
  }

  function castPower(powerId) {
    audio.unlock();
    const s = store.getState();
    if (s.phase !== 'mystery') {
      onToast('You are still alive! Wait until the mystery begins.');
      return;
    }
    const power = POWERS[powerId];
    if (!power) return;
    if (s.cooldowns[powerId] > 0) {
      audio.playUI('error');
      return;
    }
    if (s.energy < power.cost) {
      audio.playUI('error');
      onToast('Not enough Ghost Energy.');
      return;
    }

    const tenant = s.tenants.find((t) => t.rented && t.flatId === s.selectedFlatId);
    audio.playPower(powerId);
    onPowerFX?.(powerId, s.selectedFlatId, s.selectedPropId);

    store.update((st) => {
      st.energy = Math.max(0, st.energy - power.cost);
      st.cooldowns[powerId] = power.cooldown;
      if (!tenant) return;
      const isKiller = tenant.id === st.mystery.killerId;
      tenant.meters.fear = clamp(tenant.meters.fear + (isKiller ? 16 : 9));
      tenant.meters.suspicion = clamp(tenant.meters.suspicion + (power.effects.suspicion || 6));
      tenant.mood = 'scared';
      tenant.moodTimer = 3.2;

      if (isKiller) {
        onToast(`⚡ ${tenant.name.split(' ')[0]} flinched violently and glanced nervously toward their hiding spot!`);
      } else {
        onToast(`${tenant.name.split(' ')[0]} was startled by ${power.name}, but showed no guilty panic.`);
      }

      if (tenant.meters.suspicion >= CONFIG.SUSPICION_LIMIT) {
        st.phase = 'gameover';
        st.gameOverReason = `${tenant.name} realized a ghost was hunting them and fled before you could prove who killed you.`;
      }
    });
  }

  function accuseSuspect(suspectId) {
    audio.unlock();
    const s = store.getState();
    if (s.phase !== 'mystery') return;
    if ((s.mystery.cluesFound || []).length < 3) {
      audio.playUI('error');
      onToast('Find at least 3 physical clues before making an accusation.');
      return;
    }
    audio.playComboChime();
    store.update(
      (st) => {
        st.mystery.accusedId = suspectId;
        st.showJournal = false;
        st.phase = suspectId === st.mystery.killerId ? 'solved' : 'failed';
      },
      { save: true }
    );
  }

  function tick(dt) {
    const s = store.getState();
    if (s.showJournal || s.showCodex || s.showSettings) return;

    if (s.phase === 'prologue' && s.prologue.currentApplicantId) {
      if (s.prologue.applicantState === 'walking') {
        store.update((st) => {
          st.prologue.applicantZ = Math.max(4.8, st.prologue.applicantZ - dt * 3.4);
          if (st.prologue.applicantZ <= 4.85) {
            st.prologue.applicantState = 'waiting';
          }
        });
      }
      return;
    }

    if (s.phase === 'transition') {
      store.update((st) => {
        st.prologue.transitionTimer -= dt;
        if (st.prologue.transitionTimer <= 0) {
          st.phase = 'mystery';
          st.cameraMode = 'third';
        }
      });
      if (store.getState().phase === 'mystery') {
        store.saveNow();
        onToast('👻 You are now a ghost. Explore all 4 flats, inspect objects, and find your killer!');
      }
      return;
    }

    if (s.phase === 'mystery') {
      store.update((st) => {
        st.energy = Math.min(st.maxEnergy, st.energy + CONFIG.ENERGY_REGEN_PER_SEC * 1.4 * dt);
        ALL_POWER_IDS.forEach((id) => {
          if (st.cooldowns[id] > 0) st.cooldowns[id] = Math.max(0, st.cooldowns[id] - dt);
        });
        st.tenants.forEach((t) => {
          if (t.moodTimer > 0) {
            t.moodTimer -= dt;
            if (t.moodTimer <= 0) t.mood = 'walk';
          }
        });
      });
    }
  }

  return {
    decideApplicant,
    discoverObjectClue,
    observeSelected,
    castPower,
    accuseSuspect,
    tick,
    tapClue: () => {},
    openFlatRecord: () => {
      store.update((st) => {
        st.showJournal = true;
      });
    },
  };
}
