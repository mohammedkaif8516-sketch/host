// PHASE4_THREATS_DATA
// Active threats that visit Gulmohar Mansion on later days.

export const THREATS_DATA = [
  {
    id: 'greedy_developer',
    name: 'Rohan Sethi (Greedy Developer)',
    icon: '🏗️',
    description: 'Pressuring Mira to sell the block. Rent feels tighter (-10% rent today) until you prove the building is thriving.',
    modifiers: { rentMult: 0.9 },
  },
  {
    id: 'seeing_cat',
    name: 'Milo (The Cat That Sees You)',
    icon: '🐱',
    description: 'A stray tabby stares straight at your spectral glow. Tenants notice (+15% Suspicion gain tonight).',
    modifiers: { suspicionMult: 1.15 },
  },
  {
    id: 'curious_child',
    name: 'Aarav (Visiting Curious Child)',
    icon: '🔎',
    description: 'A visitor’s kid keeps asking why the stairwell is cold (+12% Suspicion, -10% Fear).',
    modifiers: { suspicionMult: 1.12, fearMult: 0.9 },
  },
  {
    id: 'ghost_hunter',
    name: 'Dr. Sen (Ghost Hunter)',
    icon: '📡',
    description: 'Sweeping the corridor with an EMF meter! Suspicion rises 25% faster—keep powers subtle.',
    modifiers: { suspicionMult: 1.25 },
  },
  {
    id: 'rival_ghost',
    name: 'Old Watchman (Rival Ghost)',
    icon: '👤',
    description: 'A territorial spirit siphons the building’s chill (-15% Energy regen tonight).',
    modifiers: { energyRegenMult: 0.85 },
  },
];
