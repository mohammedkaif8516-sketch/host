// PHASE10_HOTEL_ROOMS
// Scalable 4 -> 8 -> 12 -> 16 Hotel Suites (Room 101-404) + Hotel Amenities.

const HOTEL_PALETTES = [
  { wallColor: 0xdfd0bc, floorColor: 0x4f3224, rugColor: 0x7c1d2e, lampColor: 0xffc875, props: ['bed', 'easel', 'lamp', 'bookshelf'] },
  { wallColor: 0xc5d1d8, floorColor: 0x463024, rugColor: 0x1f4e5f, lampColor: 0xffd488, props: ['sofa', 'speaker', 'table', 'lamp'] },
  { wallColor: 0xd8c7b2, floorColor: 0x563928, rugColor: 0x265c4b, lampColor: 0xffca78, props: ['bed', 'table', 'lamp'] },
  { wallColor: 0xd6c2d4, floorColor: 0x4a3129, rugColor: 0x5e3463, lampColor: 0xffc280, props: ['sofa', 'bookshelf', 'lamp'] },
];

const COL_LETTERS = ['A', 'B', 'C', 'D'];

export const EXPANSION_TIERS = [
  { tier: 1, name: 'East Wing (+4 Suites: 103–204)', costRent: 18000, flatsTotal: 8 },
  { tier: 2, name: '3rd Floor Deluxe (+4 Suites: 301–304)', costRent: 28000, flatsTotal: 12 },
  { tier: 3, name: '4th Floor Penthouses (+4 Suites: 401–404)', costRent: 40000, flatsTotal: 16 },
];

export const SPECIAL_ZONES = [
  { id: 'lobby', name: 'Grand Reception Lobby', icon: '🛎️', costRent: 15000, bonusText: '+10% Room Tariffs' },
  { id: 'basement', name: 'Wine & Boiler Cellar', icon: '🍷', costRent: 16000, bonusText: '+15% Energy Regen' },
  { id: 'roof', name: 'Rooftop Sky Lounge', icon: '🍸', costRent: 22000, bonusText: '+5 Nightly Comfort' },
];

export function getAllFlatsForTier(tier = 0) {
  const cols = tier >= 1 ? 4 : 2;
  const floors = tier >= 3 ? 4 : tier >= 2 ? 3 : 2;
  const list = [];

  for (let floor = 0; floor < floors; floor++) {
    for (let col = 0; col < cols; col++) {
      const id = `${floor + 1}${COL_LETTERS[col]}`;
      const roomNum = (floor + 1) * 100 + (col + 1);
      const label = floor === 3 ? `Penthouse ${roomNum}` : `Room ${roomNum}`;
      const pal = HOTEL_PALETTES[(floor * 4 + col) % HOTEL_PALETTES.length];
      list.push({
        id,
        roomNumber: String(roomNum),
        label,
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
