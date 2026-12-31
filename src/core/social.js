// PHASE2_SOCIAL_ENGINE
// Tenant routines, memory habituation, observation, and inter-tenant relationships.

import { CONFIG } from '../config.js';
import { PERSONALITIES } from '../data/personalities.js';
import { RELATIONSHIP_TYPES } from '../data/relationships.js';
import { SOCIAL_INTERVENTIONS, EMERGENT_EVENT_TEMPLATES } from '../data/socialEvents.js';
import { CLUE_CATALOG } from '../data/clues.js';

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}

export function getTimeSlot(timeLeft) {
  const ratio = timeLeft / CONFIG.DAY_LENGTH_SECONDS;
  if (ratio > 0.66) return 'early';
  if (ratio > 0.33) return 'mid';
  return 'late';
}

export function getRoutineForTenant(tenant, timeLeft) {
  const slot = getTimeSlot(timeLeft);
  const entry = tenant.routine?.[slot];
  if (!entry) {
    return { slot, mood: 'walk', activity: 'Pacing around the flat', fearMult: 1, suspMult: 1 };
  }
  return { slot, ...entry };
}

export function evaluateMemory(tenant, powerId, currentDay) {
  const recent = (tenant.memory || []).filter((m) => currentDay - m.day <= 1);
  const samePowerCount = recent.filter((m) => m.powerId === powerId).length;

  if (samePowerCount >= 2) {
    return {
      fearMult: 0.55,
      suspMult: 1.55,
      habituated: true,
      note: `${tenant.name.split(' ')[0]} recognises that exact trick! (+Suspicion)`,
    };
  }
  if (samePowerCount === 1) {
    return {
      fearMult: 0.8,
      suspMult: 1.2,
      habituated: false,
      note: null,
    };
  }
  return { fearMult: 1.0, suspMult: 1.0, habituated: false, note: null };
}

export function recordMemory(tenant, powerId, day, slot) {
  if (!Array.isArray(tenant.memory)) tenant.memory = [];
  tenant.memory.push({ day, powerId, slot });
  if (tenant.memory.length > 8) {
    tenant.memory = tenant.memory.slice(-8);
  }
}

export function getPairRelationships(state, tenantId) {
  return (state.relationships || []).filter((r) => r.a === tenantId || r.b === tenantId);
}

export function discoverRelationshipClue(state, tenant) {
  const pairs = getPairRelationships(state, tenant.id);
  for (const rel of pairs) {
    if (!rel.discovered) {
      rel.discovered = true;
      const otherId = rel.a === tenant.id ? rel.b : rel.a;
      const other = state.tenants.find((t) => t.id === otherId);
      const label = RELATIONSHIP_TYPES[rel.type]?.label || rel.type;
      return `Journal updated: ${tenant.name.split(' ')[0]} & ${other?.name.split(' ')[0] || otherId} — ${label}.`;
    }
    if (rel.secret && rel.secret.cluesFound < rel.secret.clues.length) {
      const clue = rel.secret.clues[rel.secret.cluesFound];
      rel.secret.cluesFound += 1;
      if (!Array.isArray(rel.foundClues)) rel.foundClues = [];
      rel.foundClues.push({ day: state.day, text: clue });
      // Loyalty is never given away for free—updates only as evidence accumulates
      if (rel.type === 'secret_affair' || rel.type === 'cheating' || rel.type === 'betrayal') {
        rel.loyaltyStatus = rel.secret.cluesFound >= 2 ? 'Caught cheating' : 'Suspicious';
      } else if (rel.metrics.trust >= 60) {
        rel.loyaltyStatus = 'Seems loyal';
      } else {
        rel.loyaltyStatus = 'Suspicious';
      }
      return `Clue found (Day ${state.day}): ${clue}`;
    }
  }
  return null;
}

export function applyRelationshipRipple(state, targetTenant, powerId, dFear, dComfort) {
  const notes = [];
  const pairs = getPairRelationships(state, targetTenant.id);

  pairs.forEach((rel) => {
    const otherId = rel.a === targetTenant.id ? rel.b : rel.a;
    const other = state.tenants.find((t) => t.id === otherId && !t.evicted);
    if (!other) return;

    const tone = RELATIONSHIP_TYPES[rel.type]?.tone || 'neutral';

    if (tone === 'tense' && dFear > 10) {
      other.meters.comfort = clamp(other.meters.comfort + 6);
      rel.metrics.trust = clamp(rel.metrics.trust - 3);
      notes.push(`${other.name.split(' ')[0]} enjoys the sudden quiet next door (+6 Comfort).`);
    } else if (tone === 'warm' && dFear > 12) {
      other.meters.suspicion = clamp(other.meters.suspicion + 6);
      rel.metrics.suspicion = clamp(rel.metrics.suspicion + 4);
      notes.push(`${other.name.split(' ')[0]} heard a commotion in ${targetTenant.flatId} (+6 Suspicion).`);
    } else if (tone === 'secret' && dFear > 12) {
      other.meters.fear = clamp(other.meters.fear + 5);
      rel.metrics.suspicion = clamp(rel.metrics.suspicion + 6);
      rel.metrics.jealousy = clamp(rel.metrics.jealousy + 4);
      notes.push(`${other.name.split(' ')[0]} nervously checks their phone after hearing ${targetTenant.name.split(' ')[0]}.`);
    } else if (tone === 'warm' && dComfort > 0) {
      other.meters.comfort = clamp(other.meters.comfort + 3);
      rel.metrics.affection = clamp(rel.metrics.affection + 3);
    }
  });

  return notes;
}

function pushSocialLog(state, text) {
  if (!Array.isArray(state.socialHistory)) state.socialHistory = [];
  state.socialHistory.push({ day: state.day, text });
  if (state.socialHistory.length > 12) {
    state.socialHistory = state.socialHistory.slice(-12);
  }
}

export function performIntervention(state, relId, actionId) {
  const action = SOCIAL_INTERVENTIONS[actionId];
  const rel = (state.relationships || []).find((r) => r.id === relId);
  if (!action || !rel || !rel.discovered) {
    return { ok: false, message: 'Discover this relationship first.' };
  }
  if (state.phase === 'evening' && state.energy < action.cost) {
    return { ok: false, message: `Need ${action.cost} Energy for ${action.label}.` };
  }

  const ta = state.tenants.find((t) => t.id === rel.a);
  const tb = state.tenants.find((t) => t.id === rel.b);
  if (!ta || !tb || ta.evicted || tb.evicted) {
    return { ok: false, message: 'Both tenants must still live here.' };
  }

  if (state.phase === 'evening') {
    state.energy = Math.max(0, state.energy - action.cost);
  }

  const nameA = ta.name.split(' ')[0];
  const nameB = tb.name.split(' ')[0];
  let summary = '';

  if (actionId === 'expose_secret') {
    rel.secretExposed = true;
    rel.metrics.trust = clamp(rel.metrics.trust - 28);
    rel.metrics.jealousy = clamp(rel.metrics.jealousy + 24);
    rel.metrics.suspicion = clamp(rel.metrics.suspicion + 18);
    rel.type = rel.type === 'secret_affair' ? 'betrayal' : 'arguments';
    // Mixed consequence: one feels relieved/validated, the other devastated
    ta.meters.comfort = clamp(ta.meters.comfort + 6);
    tb.meters.comfort = clamp(tb.meters.comfort - 18);
    tb.meters.fear = clamp(tb.meters.fear + 14);
    summary = `You exposed "${rel.secret?.title || 'their secret'}". ${nameA} feels freed, while ${nameB} is shaken.`;
  } else if (actionId === 'protect_secret') {
    rel.metrics.trust = clamp(rel.metrics.trust + 16);
    rel.metrics.suspicion = clamp(rel.metrics.suspicion - 12);
    ta.meters.comfort = clamp(ta.meters.comfort + 6);
    tb.meters.comfort = clamp(tb.meters.comfort + 6);
    summary = `A timely creak protected ${nameA} & ${nameB}'s secret (+Trust, -Suspicion).`;
  } else if (actionId === 'calm_fight') {
    rel.metrics.trust = clamp(rel.metrics.trust + 14);
    rel.metrics.jealousy = clamp(rel.metrics.jealousy - 12);
    ta.meters.comfort = clamp(ta.meters.comfort + 8);
    tb.meters.comfort = clamp(tb.meters.comfort + 8);
    if (rel.metrics.trust >= 45) rel.type = 'forgiveness';
    summary = `You hushed the tension between ${nameA} and ${nameB}. Voices lowered.`;
  } else if (actionId === 'bring_together') {
    rel.metrics.affection = clamp(rel.metrics.affection + 16);
    rel.metrics.trust = clamp(rel.metrics.trust + 10);
    ta.meters.comfort = clamp(ta.meters.comfort + 7);
    tb.meters.comfort = clamp(tb.meters.comfort + 7);
    summary = `A gentle nudge brought ${nameA} and ${nameB} together in the stairwell (+Affection).`;
  }

  pushSocialLog(state, summary);
  return { ok: true, message: summary };
}

export function computePairStatus(rel, discoveredClues) {
  const realClues = (discoveredClues || []).filter((c) => c.relId === rel.id && !c.isFalse);
  const count = realClues.length + (rel.foundClues?.length || 0);
  if (count === 0) return 'Unknown';
  if (count === 1) return "Something's off";
  if (count === 2) return 'Likely';
  return 'Proven';
}

export function buildMorningWatchlist(state) {
  const items = [];
  const maxStories = state.day <= 2 && state.difficulty !== 'hard' ? 2 : 3;
  const discoveredIds = new Set((state.discoveredClues || []).map((c) => c.id));
  const pending = CLUE_CATALOG.filter(
    (c) => c.minDay <= state.day && !discoveredIds.has(c.id)
  );
  const seenRel = new Set();
  for (const c of pending) {
    if (items.length >= maxStories) break;
    if (seenRel.has(c.relId) && items.length >= 1) continue;
    seenRel.add(c.relId);
    items.push(`Watch Flat ${c.flatId} (${c.slot} evening) — ${c.category.replace('_', ' ')} clue possible.`);
  }
  if (items.length === 0) {
    items.push('Keep an eye on tenant comfort and check the Record Book for new patterns.');
  }
  state.morningWatchlist = items.slice(0, 3);
}

export function spawnCluesForSlot(state, slot) {
  const discoveredIds = new Set((state.discoveredClues || []).map((c) => c.id));
  const maxStories = state.day <= 2 && state.difficulty !== 'hard' ? 2 : 4;
  const activeRelSet = new Set((state.activeClues || []).map((c) => c.relId));

  // Prioritize previously missed important clues so nothing is permanently lost
  const candidates = CLUE_CATALOG.filter((c) => {
    if (discoveredIds.has(c.id)) return false;
    if (c.minDay > state.day) return false;
    const isMissed = (state.missedClueIds || []).includes(c.id);
    if (!isMissed && c.slot !== slot) return false;
    const tenant = state.tenants.find((t) => t.id === c.tenantId && !t.evicted);
    return Boolean(tenant);
  });

  const nextActive = [];
  for (const c of candidates) {
    if (nextActive.length >= 2) break;
    if (activeRelSet.size >= maxStories && !activeRelSet.has(c.relId)) continue;
    activeRelSet.add(c.relId);
    nextActive.push({ ...c, spawnedSlot: slot });
  }
  state.activeClues = nextActive;
  return nextActive;
}

export function collectClue(state, clueId, viaPowerNote = null) {
  const idx = (state.activeClues || []).findIndex((c) => c.id === clueId);
  if (idx === -1) return null;
  const clue = state.activeClues[idx];
  state.activeClues.splice(idx, 1);
  state.missedClueIds = (state.missedClueIds || []).filter((id) => id !== clue.id);

  const already = (state.discoveredClues || []).some((c) => c.id === clue.id);
  if (!already) {
    const slotLabel = clue.spawnedSlot || 'evening';
    state.discoveredClues.push({
      id: clue.id,
      relId: clue.relId,
      tenantId: clue.tenantId,
      flatId: clue.flatId,
      day: state.day,
      timeSlot: slotLabel,
      title: clue.title,
      detail: viaPowerNote || clue.detail,
      category: clue.category,
      isFalse: Boolean(clue.isFalse),
      explained: Boolean(clue.isFalse && viaPowerNote),
      loyalSign: Boolean(clue.loyalSign),
    });
  }

  const rel = (state.relationships || []).find((r) => r.id === clue.relId);
  if (rel) {
    rel.discovered = true;
    const status = computePairStatus(rel, state.discoveredClues);
    if (clue.loyalSign && status !== 'Proven') {
      rel.loyaltyStatus = 'Seems loyal';
    } else if (status === 'Proven' && (rel.type === 'secret_affair' || rel.type === 'cheating')) {
      rel.loyaltyStatus = 'Caught cheating';
    } else if (status === "Something's off" || status === 'Likely') {
      rel.loyaltyStatus = 'Suspicious';
    }
  }

  return clue;
}

export function checkClueWithPower(state, flatId, powerId) {
  const match = (state.activeClues || []).find(
    (c) => c.flatId === flatId && (!c.checkPower || c.checkPower === powerId)
  );
  if (!match) return null;
  const note = match.checkResult || match.falseExplanation || match.detail;
  collectClue(state, match.id, note);
  return note;
}

export function simulateOvernightSocial(state) {
  const headlines = [];
  const activeTenants = state.tenants.filter((t) => !t.evicted);
  const gossiper = activeTenants.find((t) => (t.personalityIds || []).includes('gossip'));

  (state.relationships || []).forEach((rel) => {
    const ta = activeTenants.find((t) => t.id === rel.a);
    const tb = activeTenants.find((t) => t.id === rel.b);
    if (!ta || !tb) return;

    const nameA = ta.name.split(' ')[0];
    const nameB = tb.name.split(' ')[0];
    const hasHothead =
      (ta.personalityIds || []).includes('hothead') || (tb.personalityIds || []).includes('hothead');

    // 1. Affair / betrayal fallout -> breakup
    if (rel.secretExposed && (rel.type === 'betrayal' || rel.type === 'secret_affair')) {
      rel.type = 'breakup';
      tb.meters.fear = clamp(tb.meters.fear + 12);
      const line = EMERGENT_EVENT_TEMPLATES.affair_fallout.summary(nameA, nameB);
      headlines.push(line);
      pushSocialLog(state, line);

      if (gossiper && gossiper.id !== ta.id && gossiper.id !== tb.id) {
        activeTenants.forEach((other) => {
          if (other.id !== gossiper.id) other.meters.suspicion = clamp(other.meters.suspicion + 6);
        });
        const gLine = EMERGENT_EVENT_TEMPLATES.gossip_wave.summary(
          gossiper.name.split(' ')[0],
          nameA,
          nameB
        );
        headlines.push(gLine);
        pushSocialLog(state, gLine);
      }
      return;
    }

    // 2. New romance blooming into Happy Couple
    if (rel.type === 'new_romance' && rel.metrics.affection >= 78 && rel.metrics.trust >= 72) {
      rel.type = 'happy_couple';
      ta.meters.comfort = clamp(ta.meters.comfort + 8);
      tb.meters.comfort = clamp(tb.meters.comfort + 8);
      const line = EMERGENT_EVENT_TEMPLATES.new_couple_bloom.summary(nameA, nameB);
      headlines.push(line);
      pushSocialLog(state, line);
      return;
    }

    // 3. Hothead shouting & slammed doors
    if (hasHothead && rel.metrics.trust <= 30 && (rel.type === 'rivals' || rel.type === 'arguments')) {
      activeTenants.forEach((other) => {
        if (other.id !== ta.id && other.id !== tb.id) {
          other.meters.comfort = clamp(other.meters.comfort - 5);
        }
      });
      const line = EMERGENT_EVENT_TEMPLATES.hallway_shouting.summary(nameA, nameB);
      headlines.push(line);
      pushSocialLog(state, line);
      return;
    }

    // 4. Reconciliation
    if ((rel.type === 'arguments' || rel.type === 'rivals') && rel.metrics.trust >= 50) {
      rel.type = 'forgiveness';
      ta.meters.comfort = clamp(ta.meters.comfort + 8);
      tb.meters.comfort = clamp(tb.meters.comfort + 8);
      const line = EMERGENT_EVENT_TEMPLATES.reconciliation.summary(nameA, nameB);
      headlines.push(line);
      pushSocialLog(state, line);
    }
  });

  state.pendingConsequences = headlines.slice(0, 3);
  return headlines;
}

export function getPersonalityProfile(tenant) {
  const ids = tenant.personalityIds || [];
  const profile = {
    fearMult: 1,
    suspMult: 1,
    quietComfortPerMin: 0,
    aloneComfortPerMin: 0,
    gossipSpeed: 1,
    labels: [],
  };
  ids.forEach((id) => {
    const p = PERSONALITIES[id];
    if (!p) return;
    profile.fearMult *= p.fearMult;
    profile.suspMult *= p.suspMult;
    profile.quietComfortPerMin += p.quietComfortPerMin;
    profile.aloneComfortPerMin += p.aloneComfortPerMin;
    profile.gossipSpeed *= p.gossipSpeed;
    profile.labels.push(p.label);
  });
  return profile;
}

export function tickPersonalityComfort(state, scaledDt) {
  const activeCount = state.tenants.filter((t) => !t.evicted).length;
  state.tenants.forEach((t) => {
    if (t.evicted) return;
    const profile = getPersonalityProfile(t);
    const isQuiet = t.mood !== 'scared' && (t.mood === 'sleep' || t.mood === 'sit');
    const isAlone = activeCount <= 2 || t.mood === 'sit' || t.mood === 'walk';
    let deltaPerMin = 0;
    if (isQuiet) deltaPerMin += profile.quietComfortPerMin;
    if (isAlone) deltaPerMin += profile.aloneComfortPerMin * 0.5;
    if (deltaPerMin !== 0) {
      t.meters.comfort = clamp(t.meters.comfort + (deltaPerMin / 60) * scaledDt);
    }
  });
}

export function observeTenant(tenant) {
  if (!Array.isArray(tenant.knownPersonalities)) tenant.knownPersonalities = [];
  if (!Array.isArray(tenant.knownTraits)) tenant.knownTraits = [];

  const nextPId = (tenant.personalityIds || []).find((id) => !tenant.knownPersonalities.includes(id));
  if (nextPId && PERSONALITIES[nextPId]) {
    tenant.knownPersonalities.push(nextPId);
    return `Observed ${tenant.name.split(' ')[0]}: personality "${PERSONALITIES[nextPId].label}".`;
  }

  const nextTrait = (tenant.traits || []).find((tr) => !tenant.knownTraits.includes(tr));
  if (nextTrait) {
    tenant.knownTraits.push(nextTrait);
    return `Observed ${tenant.name.split(' ')[0]}: discovered habit "${nextTrait}".`;
  }
  if (!tenant.alignmentKnown) {
    tenant.alignmentKnown = true;
    const verdict = tenant.alignment === 'good' ? 'Good Tenant (Protect)' : 'Bad Tenant (Drive Out)';
    return `True nature uncovered: ${tenant.name} is a ${verdict}!`;
  }
  return `You already know everything about ${tenant.name.split(' ')[0]}.`;
}
