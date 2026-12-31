import { CONFIG } from '../config.js';
import { FLATS_DATA, getAllFlatsForTier } from '../data/flats.js';
import { TENANTS_DATA } from '../data/tenants.js';
import { EXPANSION_TENANTS_POOL, EXPANSION_RELATIONSHIPS } from '../data/expansionTenants.js';
import { DAILY_EVENTS } from '../data/events.js';
import { INITIAL_RELATIONSHIPS } from '../data/relationships.js';
import { THREATS_DATA } from '../data/threats.js';
import { ALL_POWER_IDS, PHASE1_POWER_IDS } from '../data/powers.js';
import { loadSave, writeSave, clearSave } from './save.js';

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}

function buildInitialTenants() {
  return Object.values(TENANTS_DATA).map((t) => ({
    ...t,
    evicted: false,
    packingUp: false,
    roomIssue: null,
    hasFlowers: false,
    hasTea: false,
    hauntedTonight: false,
    mood: 'idle', // idle | walk | sit | sleep | scared | happy
    moodTimer: 0,
    activity: t.routine?.early?.activity || 'Settling in',
    alignmentKnown: false,
    knownTraits: [],
    knownPersonalities: [],
    memory: [],
    meters: { ...t.startMeters },
  }));
}

export function createInitialState() {
  const cooldowns = {};
  ALL_POWER_IDS.forEach((id) => {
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
    unlockedPowers: [...PHASE1_POWER_IDS],
    powerLevels: {},
    upgrades: {
      energyCapLevel: 0,
    },
    buildingTier: 0,
    specialZones: { lobby: false, basement: false, roof: false },
    repairs: {
      corridorTapFixed: false,
    },
    completedHelps: {},
    antiqueDecor: {},
    reputation: 50,
    lastUpkeepPaid: 0,
    flats: FLATS_DATA.map((f) => ({ ...f })),
    tenants: buildInitialTenants(),
    currentEvent: DAILY_EVENTS[0],
    relationships: INITIAL_RELATIONSHIPS.map((r) => ({
      ...r,
      loyaltyStatus: 'Unknown',
      foundClues: [],
      metrics: { ...r.metrics },
      secret: { ...r.secret, clues: [...r.secret.clues] },
    })),
    socialHistory: [],
    pendingConsequences: [],
    log: [],
    showSettings: false,
    showJournal: false,
    showCodex: false,
    cameraMode: 'pov',
    ridingElevator: false,
    codexTab: 'basics',
    journalTab: 'flats', // flats | relationships | history | story
    journalFlatId: '1A',
    recordNotes: [],
    pinnedIds: [],
    story: {
      chapter: 1,
      willCluesFound: 0,
      willChoice: null, // null | 'reveal' | 'hide'
      endingId: null,
      endlessMode: false,
    },
    activeThreat: null,
    activeClues: [],
    discoveredClues: [],
    missedClueIds: [],
    morningWatchlist: [],
    lastTimeSlot: null,
    comboWindows: {},
    floorDecoys: {},
    threatState: { countered: false, targetFlatId: '1A', targetFloor: 0 },
    mira: { present: false, flatId: '1A', trust: 55, mood: 'walk', moodTimer: 0 },
    tutorial: {
      active: true,
      step: 0,
      completed: false,
    },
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
    if (Array.isArray(saved.unlockedPowers) && saved.unlockedPowers.length) {
      state.unlockedPowers = [...new Set([...PHASE1_POWER_IDS, ...saved.unlockedPowers])];
    }
    state.powerLevels = { ...(saved.powerLevels || {}) };
    state.upgrades = { ...state.upgrades, ...(saved.upgrades || {}) };
    state.buildingTier = Number(saved.buildingTier) || 0;
    state.specialZones = { ...state.specialZones, ...(saved.specialZones || {}) };
    state.flats = getAllFlatsForTier(state.buildingTier);
    state.repairs = { ...state.repairs, ...(saved.repairs || {}) };
    state.completedHelps = { ...(saved.completedHelps || {}) };
    state.antiqueDecor = { ...(saved.antiqueDecor || {}) };
    if (typeof saved.reputation === 'number') state.reputation = clamp(saved.reputation);
    state.maxEnergy = CONFIG.MAX_ENERGY + state.upgrades.energyCapLevel * 20;
    state.energy = state.maxEnergy;
    if (Array.isArray(saved.tenants)) {
      saved.tenants.forEach((st) => {
        let match = state.tenants.find((t) => t.id === st.id);
        if (!match) {
          const tpl = EXPANSION_TENANTS_POOL.find((x) => x.id === st.id);
          if (tpl) {
            match = {
              ...tpl,
              evicted: false,
              mood: 'idle',
              moodTimer: 0,
              activity: tpl.routine?.early?.activity || 'Settling in',
              alignmentKnown: false,
              knownTraits: [],
              knownPersonalities: [],
              memory: [],
              meters: { ...tpl.startMeters },
            };
            state.tenants.push(match);
          }
        }
        if (match) {
          match.evicted = Boolean(st.evicted);
          match.packingUp = Boolean(st.packingUp);
          match.roomIssue = st.roomIssue || null;
          match.hasFlowers = Boolean(st.hasFlowers);
          match.hasTea = Boolean(st.hasTea);
          if (typeof match.meters.sadness !== 'number') {
            match.meters.sadness = match.alignment === 'good' ? 18 : 10;
          }
          match.flatId = st.flatId || match.flatId;
          match.alignmentKnown = Boolean(st.alignmentKnown);
          match.knownTraits = Array.isArray(st.knownTraits) ? [...st.knownTraits] : [];
          match.knownPersonalities = Array.isArray(st.knownPersonalities) ? [...st.knownPersonalities] : [];
          match.memory = Array.isArray(st.memory) ? [...st.memory] : [];
          match.meters = {
            comfort: clamp(st.meters?.comfort ?? match.meters.comfort),
            fear: clamp(st.meters?.fear ?? match.meters.fear),
            suspicion: clamp(st.meters?.suspicion ?? match.meters.suspicion),
          };
        }
      });
    }
    if (Array.isArray(saved.relationships)) {
      saved.relationships.forEach((sr) => {
        let match = state.relationships.find((r) => r.id === sr.id);
        if (!match) {
          const tpl = EXPANSION_RELATIONSHIPS.find((x) => x.id === sr.id);
          if (tpl) {
            match = {
              ...tpl,
              metrics: { ...tpl.metrics },
              foundClues: [],
              secret: { ...tpl.secret, clues: [...tpl.secret.clues] },
            };
            state.relationships.push(match);
          }
        }
        if (match) {
          match.type = sr.type || match.type;
          match.discovered = Boolean(sr.discovered);
          match.secretExposed = Boolean(sr.secretExposed);
          if (sr.metrics) {
            match.metrics = {
              trust: clamp(sr.metrics.trust ?? match.metrics.trust),
              affection: clamp(sr.metrics.affection ?? match.metrics.affection),
              jealousy: clamp(sr.metrics.jealousy ?? match.metrics.jealousy),
              suspicion: clamp(sr.metrics.suspicion ?? match.metrics.suspicion),
            };
          }
          if (typeof sr.cluesFound === 'number') {
            match.secret.cluesFound = Math.min(match.secret.clues.length, Math.max(0, sr.cluesFound));
          }
          if (sr.loyaltyStatus) match.loyaltyStatus = sr.loyaltyStatus;
          if (Array.isArray(sr.foundClues)) match.foundClues = [...sr.foundClues];
        }
      });
    }
    if (Array.isArray(saved.socialHistory)) {
      state.socialHistory = saved.socialHistory.slice(-12);
    }
    if (Array.isArray(saved.pendingConsequences)) {
      state.pendingConsequences = saved.pendingConsequences.slice(-5);
    }
    if (Array.isArray(saved.recordNotes)) state.recordNotes = [...saved.recordNotes];
    if (Array.isArray(saved.pinnedIds)) state.pinnedIds = [...saved.pinnedIds];
    if (saved.story && typeof saved.story === 'object') {
      state.story = { ...state.story, ...saved.story };
    }
    if (typeof saved.miraTrust === 'number') {
      state.mira.trust = clamp(saved.miraTrust);
    }
    if (Array.isArray(saved.discoveredClues)) state.discoveredClues = [...saved.discoveredClues];
    if (Array.isArray(saved.missedClueIds)) state.missedClueIds = [...saved.missedClueIds];
    if (saved.tutorial && typeof saved.tutorial === 'object') {
      state.tutorial = { ...state.tutorial, ...saved.tutorial };
    } else {
      state.tutorial = { active: false, step: 0, completed: true };
    }
    if (state.day >= 2) {
      state.activeThreat = THREATS_DATA[(state.day - 2) % THREATS_DATA.length];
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
