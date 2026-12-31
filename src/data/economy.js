// PHASE3_ECONOMY_DATA
// Building repairs (paid in Rent ₹) and secret good-tenant helps (paid in Ghost Energy).

export const REPAIRS_DATA = [
  {
    id: 'corridorTapFixed',
    name: 'Fix Corridor Tap',
    costRent: 6000,
    nightlyComfort: 5,
    rentBonus: 0,
    description: 'Stops the midnight drip. +5 Comfort to all tenants every night.',
  },
  {
    id: 'windowSeals',
    name: 'Seal Drafty Windows',
    costRent: 10000,
    nightlyComfort: 4,
    rentBonus: 0.08,
    description: 'Keeps monsoon drafts out. +4 Comfort nightly and +8% rent value.',
  },
  {
    id: 'hallwayLamps',
    name: 'Warm Hallway Lamps',
    costRent: 14000,
    nightlyComfort: 5,
    rentBonus: 0.1,
    description: 'Cosy amber bulbs in the stairwell. +5 Comfort nightly and +10% rent.',
  },
  {
    id: 'roofWaterproofing',
    name: 'Roof Waterproofing',
    costRent: 20000,
    nightlyComfort: 6,
    rentBonus: 0.14,
    description: 'Protects the top floor. +6 Comfort nightly and +14% rent.',
  },
];

export const SECRET_HELPS_DATA = [
  {
    id: 'find_lost_keys',
    name: 'Return Lost Keys',
    icon: '🔑',
    costEnergy: 18,
    comfortBoost: 14,
    suspicionDrop: 8,
    description: 'Quietly slide misplaced keys onto the table for all Good tenants (+14 Comfort, -8 Suspicion).',
  },
  {
    id: 'tighten_leaking_tap',
    name: 'Tighten Leaking Tap',
    icon: '🚰',
    costEnergy: 15,
    comfortBoost: 10,
    suspicionDrop: 5,
    description: 'Nudge a stubborn kitchen valve shut overnight (+10 Comfort, -5 Suspicion to Good tenants).',
  },
];

export const ANTIQUE_DECOR_DATA = [
  {
    id: 'grandfather_clock',
    name: 'Grandfather Clock',
    icon: '🕰️',
    costRent: 12000,
    energyRegenBonus: 0.18,
    cooldownReduction: 0,
    maxEnergyBonus: 0,
    reputationBonus: 5,
    bonusText: '+18% Energy Regen',
  },
  {
    id: 'brass_chandelier',
    name: 'Brass Chandelier',
    icon: '🕯️',
    costRent: 16000,
    energyRegenBonus: 0,
    cooldownReduction: 0.15,
    maxEnergyBonus: 0,
    reputationBonus: 6,
    bonusText: '-15% Power Cooldowns',
  },
  {
    id: 'gilded_mirror',
    name: 'Gilded Hallway Mirror',
    icon: '🪞',
    costRent: 20000,
    energyRegenBonus: 0,
    cooldownReduction: 0,
    maxEnergyBonus: 25,
    reputationBonus: 8,
    bonusText: '+25 Max Energy & +8 Rep',
  },
];
