// PHASE8_STAGE5_WEATHER_EVENTS
// Weather & Festival Nights with visible 3D atmosphere and tactical modifiers.

export const DAILY_EVENTS = [
  {
    id: 'monsoon_storm',
    title: '🌧️ Monsoon Storm',
    atmosphere: 'monsoon',
    description: 'Heavy rain drums on the windows. Creaks blend into the storm (-30% Suspicion from Creak).',
    goalText: 'Use Creak or combos to rattle bad tenants while keeping good ones cosy.',
    modifiers: { creakSuspicionMult: 0.7 },
  },
  {
    id: 'load_shedding',
    title: '⚡ Load Shedding Evening',
    atmosphere: 'load_shedding',
    description: 'Backup bulbs glow dim. Ghost Energy regenerates 20% faster and Flicker Lights costs 40% less.',
    goalText: 'Chain Flicker Lights + Cold Spot for a Chilling Blackout combo.',
    modifiers: { energyRegenMult: 1.2, flickerCostMult: 0.6 },
  },
  {
    id: 'diwali_evening',
    title: '🪔 Festival of Lights',
    atmosphere: 'festival',
    description: 'Warm festive lamps brighten every flat (+6 Comfort overnight, tenants are 15% harder to scare).',
    goalText: 'Focus on observing clues, comforting good tenants, and building Mira’s Trust.',
    modifiers: { fearMult: 0.85, nightlyComfortBonus: 6 },
  },
  {
    id: 'full_moon',
    title: '🌕 Bright Full Moon',
    atmosphere: 'full_moon',
    description: 'Silver moonlight keeps everyone alert and jumpy (+15% Fear, +15% Suspicion).',
    goalText: 'Use Empty-Room Decoys to keep Suspicion under control while pushing Fear.',
    modifiers: { fearMult: 1.15, suspicionMult: 1.15 },
  },
];
