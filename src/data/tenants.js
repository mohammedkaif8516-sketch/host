// Phase 1 starter tenants (1 good, 1 bad) with distinct reactions, routines, and visuals.

export const TENANTS_DATA = {
  meera: {
    id: 'meera',
    name: 'Meera Nair',
    role: 'Illustrator',
    alignment: 'good', // Keep happy; do not drive out
    flatId: '1A',
    traits: ['Quiet', 'Old-house lover', 'Hates drafts'],
    secret: 'Paints tiny glowing murals inside the wardrobe.',
    bravery: 55,
    patience: 75,
    startMeters: {
      comfort: 74,
      fear: 10,
      suspicion: 5,
    },
    // Multipliers per power: negative fear/positive comfort means the power actually comforts her
    powerReactions: {
      creak: { comfort: +8, fear: -4, suspicion: 0.4, note: 'Meera smiles at the familiar old wood.' },
      cold_spot: { comfort: 1.3, fear: 1.1, suspicion: 1.0, note: 'Meera shivers and wraps her shawl.' },
      move_object: { comfort: 1.2, fear: 1.3, suspicion: 1.3, note: 'Meera gasps as her room shifts!' },
    },
    complaints: [
      'The corridor tap drips at night, but I love the warm light here.',
      'My tea cooled strangely fast yesterday—hope the window seal holds.',
    ],
    appearance: {
      skin: 0xc6865c,
      hair: 0x1e1820,
      shirt: 0xd96b43,
      pants: 0x2c3e55,
      accent: 0xf4c95d,
    },
  },
  vicky: {
    id: 'vicky',
    name: 'Vikram "Vicky" Rao',
    role: 'Late-Night DJ',
    alignment: 'bad', // Scare out without letting suspicion hit 100
    flatId: '1B',
    traits: ['Loud bass', 'Superstitious', 'Leaves rubbish'],
    secret: 'Sublets the balcony to his cousin on weekends.',
    bravery: 35,
    patience: 40,
    startMeters: {
      comfort: 68,
      fear: 18,
      suspicion: 10,
    },
    powerReactions: {
      creak: { comfort: 1.0, fear: 1.15, suspicion: 0.9, note: 'Vicky pauses his music and eyes the floor.' },
      cold_spot: { comfort: 1.35, fear: 1.3, suspicion: 1.0, note: 'Vicky yelps—his breath turned to mist!' },
      move_object: { comfort: 1.2, fear: 1.45, suspicion: 1.25, note: 'Vicky leaps back as furniture slides!' },
    },
    complaints: [
      'Neighbours keep banging on the ceiling when I test my speakers at 2 AM.',
      'This flat feels chilly—fix the wiring or I am paying rent late.',
    ],
    appearance: {
      skin: 0xb87a52,
      hair: 0x18181f,
      shirt: 0x3b8ea5,
      pants: 0x262936,
      accent: 0xff5e7e,
    },
  },
};
