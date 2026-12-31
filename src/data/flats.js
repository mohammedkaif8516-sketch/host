// PHASE7_EXPANSION_FLATS
// Scalable 4 -> 8 -> 12 -> 16 flat layout plus Lobby, Basement, and Roof Terrace.

const PALETTES = [
  { wallColor: 0xe6c79c, floorColor: 0x6f4a32, rugColor: 0x8f3f4a, lampColor: 0xffc67a, props: ['bed', 'easel', 'lamp', 'bookshelf'] },
  { wallColor: 0xc9d4dc, floorColor: 0x5c4636, rugColor: 0x355c7d, lampColor: 0xffd28a, props: ['sofa', 'speaker', 'table', 'lamp'] },
  { wallColor: 0xd9cbb8, floorColor: 0x735238, rugColor: 0x4b775c, lampColor: 0xffca80, props: ['bed', 'table', 'lamp'] },
  { wallColor: 0xd8c6d8, floorColor: 0x60473a, rugColor: 0x7c5a8a, lampColor: 0xffc288, props: ['sofa', 'bookshelf', 'lamp'] },
];

const COL_LETTERS = ['A', 'B', 'C', 'D'];

export const EXPANSION_TIERS = [
  { tier: 1, name: 'East Wing (+4 Flats: 1C–2D)', costRent: 18000, flatsTotal: 8 },
  { tier: 2, name: '3rd Floor (+4 Flats: 3A–3D)', costRent: 28000, flatsTotal: 12 },
  { tier: 3, name: '4th Floor Penthouse (+4 Flats: 4A–4D)', costRent: 40000, flatsTotal: 16 },
];

export const SPECIAL_ZONES = [
  { id: 'lobby', name: 'Grand Lobby', icon: '🏛️', costRent: 15000, bonusText: '+10% Rent' },
  { id: 'basement', name: 'Boiler Basement', icon: '⚙️', costRent: 16000, bonusText: '+15% Energy Regen' },
  { id: 'roof', name: 'Roof Terrace', icon: '🌿', costRent: 22000, bonusText: '+5 Nightly Comfort' },
];

export function getAllFlatsForTier(tier = 0) {
  const cols = tier >= 1 ? 4 : 2;
  const floors = tier >= 3 ? 4 : tier >= 2 ? 3 : 2;
  const list = [];

  for (let floor = 0; floor < floors; floor++) {
    for (let col = 0; col < cols; col++) {
      const id = `${floor + 1}${COL_LETTERS[col]}`;
      const pal = PALETTES[(floor * 4 + col) % PALETTES.length];
      list.push({
        id,
        label: `Flat ${id}`,
        floor,
        col,
        rentMultiplier: +(1.0 + floor * 0.1).toFixed(2),
        wallColor: pal.wallColor,
        floorColor: pal.floorColor,
        rugColor: pal.rugColor,
        lampColor: pal.lampColor,
        props: [...pal.props],
      });
    }
  }
  return list;
}

export const FLATS_DATA = getAllFlatsForTier(0);
