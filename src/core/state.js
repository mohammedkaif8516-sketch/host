import { CONFIG } from '../config.js';
import { FLATS_DATA } from '../data/flats.js';
import { TENANTS_DATA } from '../data/tenants.js';
import { DAILY_EVENTS } from '../data/events.js';
import { PHASE1_POWER_IDS } from '../data/powers.js';
import { loadSave, writeSave, clearSave } from './save.js';

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}

function buildInitialTenants() {
  return Object.values(TENANTS_DATA).map((t) => ({
    ...t,
    evicted: false,
    mood: 'idle', // idle | walk | sit | sleep | scared | happy
    moodTimer: 0,
    meters: { ...t.startMeters },
  }));
}

export function createInitialState() {
  const cooldowns = {};
  PHASE1_POWER_IDS.forEach((id) => {
    cooldowns[id] = 0;
  });

  return {
    day: 1,
    phase: 'morning', // morning | evening | night | gameover
    gameOverReason: null,
    timeLeft: CONFIG.DAY_LENGTH_SECONDS,
    timeScale: 1, // 0, 0.5, 1, 2
    energy: CONFIG.MAX_ENERGY,
    maxEnergy: CONFIG.MAX_ENERGY,
    rentBank: 0,
    energyBank: 30,
    lastRentCollected: 0,
    lastEnergyEarned: 0,
    difficulty: 'normal',
    graphics: 'medium',
    muted: false,
    selectedFlatId: '1A',
    selectedPropId: null,
    cooldowns,
    upgrades: {
      energyCapLevel: 0,
    },
    repairs: {
      corridorTapFixed: false,
    },
    flats: FLATS_DATA.map((f) => ({ ...f })),
    tenants: buildInitialTenants(),
    currentEvent: DAILY_EVENTS[0],
    log: [],
    showSettings: false,
  };
}

export function createStore() {
  let state = createInitialState();
  const listeners = new Set();

  const saved = loadSave();
  if (saved) {
    state.day = saved.day ?? 1;
    state.phase = saved.phase ?? 'morning';
    state.rentBank = saved.rentBank ?? 0;
    state.energyBank = saved.energyBank ?? 30;
    state.difficulty = saved.difficulty ?? 'normal';
    state.graphics = saved.graphics ?? 'medium';
    state.muted = Boolean(saved.muted);
    state.upgrades = { ...state.upgrades, ...(saved.upgrades || {}) };
    state.repairs = { ...state.repairs, ...(saved.repairs || {}) };
    state.maxEnergy = CONFIG.MAX_ENERGY + state.upgrades.energyCapLevel * 20;
    state.energy = state.maxEnergy;
    if (Array.isArray(saved.tenants)) {
      saved.tenants.forEach((st) => {
        const match = state.tenants.find((t) => t.id === st.id);
        if (match) {
          match.evicted = Boolean(st.evicted);
          match.flatId = st.flatId || match.flatId;
          match.meters = {
            comfort: clamp(st.meters?.comfort ?? match.meters.comfort),
            fear: clamp(st.meters?.fear ?? match.meters.fear),
            suspicion: clamp(st.meters?.suspicion ?? match.meters.suspicion),
          };
        }
      });
    }
    state.currentEvent = DAILY_EVENTS[(state.day - 1) % DAILY_EVENTS.length];
  }

  function notify() {
    listeners.forEach((fn) => fn(state));
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function getState() {
    return state;
  }

  function update(mutator, { save = false } = {}) {
    mutator(state);
    if (save) writeSave(state);
    notify();
  }

  function resetAll() {
    clearSave();
    state = createInitialState();
    notify();
  }

  return { getState, subscribe, update, resetAll, saveNow: () => writeSave(state) };
}
