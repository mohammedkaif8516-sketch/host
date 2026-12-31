// Daily events that vary goals and atmosphere so days do not repeat.

export const DAILY_EVENTS = [
  {
    id: 'quiet_inspection',
    title: 'Drizzly Monsoon Evening',
    description: 'Rain taps the windows. Creaks blend into the weather (30% less suspicion from Creak).',
    goalText: 'Rattle Vicky past 50 Fear while keeping Meera above 60 Comfort.',
    modifiers: { creakSuspicionMult: 0.7 },
  },
  {
    id: 'power_surge',
    title: 'Voltage Fluctuation',
    description: 'The old wiring hums. Ghost Energy regenerates 20% faster tonight.',
    goalText: 'Use Cold Spot or Move Object without letting any tenant cross 60 Suspicion.',
    modifiers: { energyRegenMult: 1.2 },
  },
  {
    id: 'full_moon',
    title: 'Bright Full Moon',
    description: 'Tenants are alert and jumpy. Fear gains +15%, Suspicion gains +15%.',
    goalText: 'Push a bad tenant closer to packing their bags before sunrise.',
    modifiers: { fearMult: 1.15, suspicionMult: 1.15 },
  },
];
