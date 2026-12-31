// PHASE13_MANSION_ROOMS
// Scalable 4 -> 8 -> 12 -> 16 Heritage Mansion Chambers + Estate Zones.

const MANSION_PALETTES = [
  { wallColor: 0xdccbb5, floorColor: 0x4a2e20, rugColor: 0x6e1f2b, lampColor: 0xffc670, props: ['bed', 'easel', 'lamp', 'bookshelf'] },
  { wallColor: 0xc2ccd4, floorColor: 0x3f2a1f, rugColor: 0x204754, lampColor: 0xffd082, props: ['sofa', 'speaker', 'table', 'lamp'] },
  { wallColor: 0xd4c5ae, floorColor: 0x4f3423, rugColor: 0x245242, lampColor: 0xffc876, props: ['bed', 'table', 'lamp'] },
  { wallColor: 0xd0bfd2, floorColor: 0x442d26, rugColor: 0x542e59, lampColor: 0xffbe7a, props: ['sofa', 'bookshelf', 'lamp'] },
];

const ROOM_NAMES = [
  ['Drawing Room', 'Grand Parlour', 'Conservatory', 'Tea Salon'],
  ['West Study', 'Oak Library', 'Music Room', 'Reading Chamber'],
  ['Master Suite', 'Portrait Gallery', 'Velvet Chamber', 'East Guestroom'],
  ['North Attic', 'Clocktower Study', 'Observatory Loft', 'Penthouse Chamber'],
];

const COL_LETTERS = ['A', 'B', 'C', 'D'];

export const EXPANSION_TIERS = [
  { tier: 1, name: 'East Wing (+4 Chambers)', costRent: 18000, flatsTotal: 8 },
  { tier: 2, name: '3rd Floor Gallery (+4 Chambers)', costRent: 28000, flatsTotal: 12 },
  { tier: 3, name: '4th Floor Attic Wing (+4 Chambers)', costRent: 40000, flatsTotal: 16 },
];

export const SPECIAL_ZONES = [
  { id: 'lobby', name: 'Grand Foyer', icon: '🏛️', costRent: 15000, bonusText: '+10% Estate Rent' },
  { id: 'basement', name: 'Wine & Boiler Cellar', icon: '🍷', costRent: 16000, bonusText: '+15% Energy Regen' },
  { id: 'roof', name: 'Rooftop Conservatory', icon: '🌿', costRent: 22000, bonusText: '+5 Nightly Comfort' },
];

export function getAllFlatsForTier(tier = 0) {
  const cols = tier >= 1 ? 4 : 2;
  const floors = tier >= 3 ? 4 : tier >= 2 ? 3 : 2;
  const list = [];

  for (let floor = 0; floor < floors; floor++) {
    for (let col = 0; col < cols; col++) {
      const id = `${floor + 1}${COL_LETTERS[col]}`;
      const name = ROOM_NAMES[floor]?.[col] || `Chamber ${id}`;
      const pal = MANSION_PALETTES[(floor * 4 + col) % MANSION_PALETTES.length];
      list.push({
        id,
        label: `${name} (${id})`,
        floor,
        col,
        rentMultiplier: +(1.0 + floor * 0.12).toFixed(2),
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
