// MURDER_MYSTERY_STATE_V2
import { CONFIG } from '../config.js';
import { FLATS_DATA } from '../data/flats.js';
import { TENANTS_DATA } from '../data/tenants.js';
import { ALL_POWER_IDS } from '../data/powers.js';
import { loadSave, writeSave, clearSave } from './save.js';

const APPLICANT_OFFERS = {
  meera: {
    offer: 16500,
    pitch: 'I paint portraits and need a quiet room with good light. I can pay ₹16,500/month.',
    motive: 'Discovered the landlord was planning to auction her late mother’s estate paintings.',
    alibi: 'Claims she was painting in Flat 1A with the door locked all evening.',
  },
  vikram: {
    offer: 21000,
    pitch: 'I host late-night music sessions and pay on time—₹21,000/month, cash upfront.',
    motive: 'Owed massive back-rent and was threatened with eviction and police action.',
    alibi: 'Claims he was testing speakers in Flat 1B and never went near the lobby.',
  },
  arjun: {
    offer: 15000,
    pitch: 'I work night shifts and mostly sleep during the day. I can offer ₹15,000/month.',
    motive: 'Had a heated argument with the landlord over a forged lease agreement.',
    alibi: 'Claims he took herbal tea and slept in Flat 2A from 8 PM onward.',
  },
  kavya: {
    offer: 19500,
    pitch: 'I’m a lifestyle vlogger! Your mansion is aesthetic—I’ll pay ₹19,500/month.',
    motive: 'The landlord caught her filming private documents in his study and seized her camera.',
    alibi: 'Claims she was editing a vlog in Flat 2B all night.',
  },
};

function buildInitialTenants() {
  return Object.values(TENANTS_DATA).map((t) => {
    const extra = APPLICANT_OFFERS[t.id] || { offer: 16000, pitch: 'I would like to rent a room.', motive: 'Unknown', alibi: 'Unknown' };
    return {
      ...t,
      rented: false,
      evicted: false,
      alibiKnown: false,
      offer: extra.offer,
      pitch: extra.pitch,
      motive: extra.motive,
      alibi: extra.alibi,
      mood: 'walk',
      moodTimer: 0,
      meters: { comfort: 65, fear: 10, suspicion: 5, sadness: 12 },
    };
  });
}

export function createInitialState() {
  const cooldowns = {};
  ALL_POWER_IDS.forEach((id) => (cooldowns[id] = 0));

  // DYNAMIC_TENANT_QUEUE_FIX: Build queue & killer pool from actual TENANTS_DATA IDs
  const tenants = buildInitialTenants();
  const queueIds = tenants.slice(0, 4).map((t) => t.id);
  const killerId = queueIds[Math.floor(Math.random() * queueIds.length)];

  return {
    phase: 'prologue', // prologue | transition | mystery | solved | failed | gameover
    gameOverReason: null,
    timeScale: 1,
    energy: CONFIG.MAX_ENERGY,
    maxEnergy: CONFIG.MAX_ENERGY,
    graphics: 'medium',
    muted: false,
    selectedFlatId: '1A',
    selectedPropId: null,
    cooldowns,
    unlockedPowers: ['creak', 'cold_spot', 'move_object', 'flicker_lights', 'knock', 'whisper'],
    powerLevels: {},
    flats: FLATS_DATA.map((f) => ({ ...f })),
    tenants,
    prologue: {
      queue: [...queueIds],
      currentApplicantId: queueIds[0] || null,
      applicantZ: 16.2,
      applicantState: 'walking', // walking | waiting
      acceptedCount: 0,
      transitionTimer: 0,
    },
    mystery: {
      killerId,
      cluesFound: [], // { id, flatId, source, text, isKillerClue }
      accusedId: null,
      caseBoardTab: 'suspects', // suspects | evidence | accuse
    },
    showSettings: false,
    showJournal: false, // used as Case Board
    showCodex: false,
    cameraMode: 'third',
    specialZones: { lobby: true, basement: false, roof: false },
  };
}

export function createStore() {
  let state = createInitialState();
  const listeners = new Set();

  const saved = loadSave();
  if (saved) {
    state.phase = saved.phase || 'prologue';
    state.graphics = saved.graphics || 'medium';
    state.muted = Boolean(saved.muted);
    if (saved.prologue) state.prologue = { ...state.prologue, ...saved.prologue };
    // Auto-heal stuck prologue queue from older save
    if (state.phase === 'prologue') {
      const unrented = state.tenants.filter((t) => !t.rented).map((t) => t.id);
      const validCurrent = state.tenants.some((t) => t.id === state.prologue.currentApplicantId && !t.rented);
      if (!validCurrent) {
        state.prologue.queue = [...unrented];
        state.prologue.currentApplicantId = unrented[0] || null;
        state.prologue.applicantZ = 15.8;
        state.prologue.applicantState = 'walking';
      }
    }
    if (saved.mystery) state.mystery = { ...state.mystery, ...saved.mystery };
    if (Array.isArray(saved.tenants)) {
      saved.tenants.forEach((st) => {
        const m = state.tenants.find((t) => t.id === st.id);
        if (m) {
          m.rented = Boolean(st.rented);
          m.evicted = Boolean(st.evicted);
          m.alibiKnown = Boolean(st.alibiKnown);
          if (st.flatId) m.flatId = st.flatId;
          if (st.meters) m.meters = { ...m.meters, ...st.meters };
        }
      });
    }
  }

  function notify() {
    listeners.forEach((fn) => fn(state));
  }

  return {
    getState: () => state,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    update: (mutator, { save = false } = {}) => {
      mutator(state);
      if (save) writeSave(state);
      notify();
    },
    resetAll: () => {
      clearSave();
      state = createInitialState();
      notify();
    },
    saveNow: () => writeSave(state),
  };
}
