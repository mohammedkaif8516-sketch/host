// PHASE8_STAGE1_COMBOS_DATA
// Two-power haunting combos triggered within 8 seconds in the same flat.

export const HAUNT_COMBOS = [
  {
    id: 'chilling_blackout',
    first: 'flicker_lights',
    second: 'cold_spot',
    name: 'Chilling Blackout',
    fearMult: 1.3,
    suspMult: 0.5,
    extraComfort: -6,
    extraSusp: 0,
    note: '⚡ COMBO: Chilling Blackout! Blamed on stormy wiring (+30% Fear, half Suspicion).',
  },
  {
    id: 'someone_at_door',
    first: 'knock',
    second: 'whisper',
    name: 'Someone at the Door',
    fearMult: 1.35,
    suspMult: 0.85,
    extraComfort: -4,
    extraSusp: 0,
    forceMood: 'walk',
    note: '⚡ COMBO: Someone at the Door! They rush to check the latch (+35% Fear).',
  },
  {
    id: 'cosy_night',
    first: 'creak',
    second: 'ghostly_cat',
    name: 'Cosy Night',
    fearMult: 0.5,
    suspMult: 0.3,
    extraComfort: +12,
    extraSusp: -10,
    goodOnly: true,
    note: '✨ COMBO: Cosy Night! Warm old-house comfort (+12 Comfort, -10 Suspicion).',
  },
  {
    id: 'poltergeist_chill',
    first: 'cold_spot',
    second: 'move_object',
    name: 'Poltergeist Chill',
    fearMult: 1.25,
    suspMult: 1.0,
    extraComfort: -10,
    extraSusp: 0,
    note: '⚡ COMBO: Poltergeist Chill! Frosty air + sliding furniture (+25% Fear).',
  },
  {
    id: 'lucid_nightmare',
    first: 'whisper',
    second: 'dream_visit',
    name: 'Lucid Nightmare',
    fearMult: 1.4,
    suspMult: 0.4,
    extraComfort: -8,
    extraSusp: -4,
    note: '⚡ COMBO: Lucid Nightmare! A vivid dream scare (+40% Fear, low Suspicion).',
  },
];

export function findCombo(firstPowerId, secondPowerId, tenantAlignment) {
  return (
    HAUNT_COMBOS.find(
      (c) =>
        c.first === firstPowerId &&
        c.second === secondPowerId &&
        (!c.goodOnly || tenantAlignment === 'good')
    ) || null
  );
}
