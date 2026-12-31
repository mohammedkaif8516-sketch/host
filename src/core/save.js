// MURDER_MYSTERY_SAVE_V2
import { CONFIG } from '../config.js';

export function loadSave() {
  try {
    const raw = localStorage.getItem(CONFIG.STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 2) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeSave(state) {
  try {
    const snapshot = {
      version: 2,
      savedAt: Date.now(),
      phase: state.phase,
      graphics: state.graphics,
      muted: state.muted,
      prologue: state.prologue,
      mystery: state.mystery,
      tenants: state.tenants.map((t) => ({
        id: t.id,
        flatId: t.flatId,
        rented: Boolean(t.rented),
        evicted: Boolean(t.evicted),
        alibiKnown: Boolean(t.alibiKnown),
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
  } catch {}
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
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 2) {
      return { ok: false, error: 'Invalid Murder Mystery save file.' };
    }
    localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(parsed));
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not parse JSON file.' };
  }
}
