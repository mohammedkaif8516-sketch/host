import { CONFIG } from '../config.js';

export function loadSave() {
  try {
    const raw = localStorage.getItem(CONFIG.STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeSave(state) {
  try {
    const snapshot = {
      version: 1,
      savedAt: Date.now(),
      day: state.day,
      phase: state.phase === 'evening' ? 'morning' : state.phase,
      rentBank: state.rentBank,
      energyBank: state.energyBank,
      difficulty: state.difficulty,
      graphics: state.graphics,
      muted: state.muted,
      unlockedPowers: [...(state.unlockedPowers || [])],
      powerLevels: { ...(state.powerLevels || {}) },
      upgrades: { ...state.upgrades },
      buildingTier: state.buildingTier || 0,
      specialZones: { ...(state.specialZones || {}) },
      repairs: { ...state.repairs },
      completedHelps: { ...(state.completedHelps || {}) },
      antiqueDecor: { ...(state.antiqueDecor || {}) },
      reputation: state.reputation ?? 50,
      relationships: (state.relationships || []).map((r) => ({
        id: r.id,
        type: r.type,
        discovered: r.discovered,
        secretExposed: r.secretExposed,
        metrics: { ...r.metrics },
        cluesFound: r.secret?.cluesFound || 0,
        loyaltyStatus: r.loyaltyStatus || 'Unknown',
        foundClues: [...(r.foundClues || [])],
      })),
      socialHistory: (state.socialHistory || []).slice(-12),
      pendingConsequences: (state.pendingConsequences || []).slice(-5),
      recordNotes: [...(state.recordNotes || [])],
      pinnedIds: [...(state.pinnedIds || [])],
      story: { ...(state.story || {}) },
      miraTrust: state.mira?.trust ?? 55,
      discoveredClues: [...(state.discoveredClues || [])],
      missedClueIds: [...(state.missedClueIds || [])],
      tutorial: { ...(state.tutorial || {}) },
      tenants: state.tenants.map((t) => ({
        id: t.id,
        flatId: t.flatId,
        evicted: t.evicted,
        packingUp: Boolean(t.packingUp),
        roomIssue: t.roomIssue || null,
        hasFlowers: Boolean(t.hasFlowers),
        hasTea: Boolean(t.hasTea),
        alignmentKnown: t.alignmentKnown,
        knownTraits: [...(t.knownTraits || [])],
        knownPersonalities: [...(t.knownPersonalities || [])],
        memory: [...(t.memory || [])],
        meters: { ...t.meters },
      })),
    };
    localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(snapshot));
    return true;
  } catch {
    return false;
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(CONFIG.STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function exportSaveJSON(state) {
  writeSave(state);
  try {
    return localStorage.getItem(CONFIG.STORAGE_KEY);
  } catch {
    return null;
  }
}

export function importSaveJSON(rawText) {
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 1 || typeof parsed.day !== 'number') {
      return { ok: false, error: 'Invalid Ghost Landlord save file.' };
    }
    localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(parsed));
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not parse JSON file.' };
  }
}
