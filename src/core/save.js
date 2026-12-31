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
      upgrades: { ...state.upgrades },
      repairs: { ...state.repairs },
      tenants: state.tenants.map((t) => ({
        id: t.id,
        flatId: t.flatId,
        evicted: t.evicted,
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
