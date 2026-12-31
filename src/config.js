// ============================================================================
// Ghost Landlord — Editable Game Configuration
// Tune these values freely; all systems read directly from CONFIG.
// ============================================================================

export const CONFIG = {
  // Maximum ghost energy pool available during an evening haunt
  MAX_ENERGY: 100,

  // Passive ghost energy regenerated per real-time second during the evening
  ENERGY_REGEN_PER_SEC: 4.5,

  // Duration of one live evening haunting phase in seconds (at 1x speed)
  DAY_LENGTH_SECONDS: 75,

  // Base rent paid per occupied flat each morning (in ₹)
  BASE_RENT: 12000,

  // Maximum tenants the building can hold in the current build (grows up to 16 later)
  MAX_TENANTS: 16,

  // Global/tenant suspicion ceiling; reaching this exposes you and ends the run
  SUSPICION_LIMIT: 100,

  // localStorage key for persistent saves
  STORAGE_KEY: 'ghost_landlord_save_v1',

  // Difficulty multipliers applied to suspicion gain, energy regen, and rent
  DIFFICULTIES: {
    easy: {
      label: 'Easy',
      suspicionMult: 0.72,
      energyRegenMult: 1.25,
      rentMult: 1.15,
      fearMult: 1.15,
    },
    normal: {
      label: 'Normal',
      suspicionMult: 1.0,
      energyRegenMult: 1.0,
      rentMult: 1.0,
      fearMult: 1.0,
    },
    hard: {
      label: 'Hard',
      suspicionMult: 1.35,
      energyRegenMult: 0.82,
      rentMult: 0.9,
      fearMult: 0.88,
    },
  },

  // Graphics quality presets changeable in-game
  GRAPHICS_PRESETS: {
    low: {
      label: 'Low',
      maxPixelRatio: 1.0,
      shadows: false,
      shadowMapSize: 512,
      particleScale: 0.45,
      starsCount: 70,
    },
    medium: {
      label: 'Medium',
      maxPixelRatio: 1.5,
      shadows: true,
      shadowMapSize: 1024,
      particleScale: 0.8,
      starsCount: 140,
    },
    high: {
      label: 'High',
      maxPixelRatio: 2.0,
      shadows: true,
      shadowMapSize: 2048,
      particleScale: 1.0,
      starsCount: 240,
    },
  },
};
