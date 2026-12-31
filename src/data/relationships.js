// PHASE2C_RELATIONSHIPS_DATA
// Adult-only relationship types, pairwise bonds, and tasteful clue-based secrets.

export const RELATIONSHIP_TYPES = {
  happy_couple: { id: 'happy_couple', label: 'Happy Couple', color: '#68d89b', tone: 'warm' },
  loyal_lovers: { id: 'loyal_lovers', label: 'Loyal Lovers', color: '#5ce1b8', tone: 'warm' },
  new_romance: { id: 'new_romance', label: 'New Romance', color: '#ff9ec4', tone: 'warm' },
  long_distance: { id: 'long_distance', label: 'Long-Distance Partners', color: '#7cc6fe', tone: 'bittersweet' },
  unhappy_marriage: { id: 'unhappy_marriage', label: 'Unhappy Marriage', color: '#e08e5a', tone: 'tense' },
  jealousy: { id: 'jealousy', label: 'Jealousy', color: '#d978ff', tone: 'tense' },
  secret_affair: { id: 'secret_affair', label: 'Secret Affair', color: '#ff6b9d', tone: 'secret' },
  cheating: { id: 'cheating', label: 'Cheating', color: '#ff5964', tone: 'tense' },
  betrayal: { id: 'betrayal', label: 'Betrayal', color: '#e63946', tone: 'tense' },
  arguments: { id: 'arguments', label: 'Arguments', color: '#f4a261', tone: 'tense' },
  forgiveness: { id: 'forgiveness', label: 'Forgiveness', color: '#90e0ef', tone: 'warm' },
  breakup: { id: 'breakup', label: 'Breakup', color: '#9d8189', tone: 'cold' },
  divorce: { id: 'divorce', label: 'Divorce', color: '#8d99ae', tone: 'cold' },
  roommates: { id: 'roommates', label: 'Roommates', color: '#a8dadc', tone: 'neutral' },
  friends: { id: 'friends', label: 'Friends', color: '#6ff2e3', tone: 'warm' },
  rivals: { id: 'rivals', label: 'Rivals', color: '#ff7b54', tone: 'tense' },
  family: { id: 'family', label: 'Family', color: '#f6bd60', tone: 'warm' },
};

// Initial pairwise relationships for the 4 starter adult tenants.
// Everything starts undiscovered; clues are uncovered via Observe or haunting events.
export const INITIAL_RELATIONSHIPS = [
  {
    id: 'meera_arjun',
    a: 'meera',
    b: 'arjun',
    type: 'new_romance',
    metrics: { trust: 68, affection: 64, jealousy: 12, suspicion: 10 },
    discovered: false,
    secretExposed: false,
    secret: {
      title: 'Balcony Coffee Notes',
      summary: 'Meera and Arjun leave shy handwritten notes on the stairwell planter late at night.',
      clues: [
        'Overheard talk: Meera laughing softly outside Flat 2A after midnight.',
        'Gift clue: A fresh sketch of a fountain pen tucked under Arjun’s door.',
      ],
      cluesFound: 0,
    },
  },
  {
    id: 'vicky_kavya',
    a: 'vicky',
    b: 'kavya',
    type: 'secret_affair',
    metrics: { trust: 42, affection: 58, jealousy: 54, suspicion: 36 },
    discovered: false,
    secretExposed: false,
    secret: {
      title: 'Late-Night Stairwell Calls',
      summary: 'Vicky and Kavya are seeing each other in secret while Kavya tells her long-distance partner she is filming solo.',
      clues: [
        'Late night: Vicky slips upstairs to 2B long after his music stops.',
        'Phone call: Kavya hushes a distant caller whenever Vicky knocks.',
        'Gift clue: Two matching backstage passes hidden behind a plant pot.',
      ],
      cluesFound: 0,
    },
  },
  {
    id: 'meera_vicky',
    a: 'meera',
    b: 'vicky',
    type: 'rivals',
    metrics: { trust: 22, affection: 18, jealousy: 15, suspicion: 45 },
    discovered: false,
    secretExposed: false,
    secret: {
      title: 'Noise Complaint Standoff',
      summary: 'Meera has been logging Vicky’s 2 AM bass sessions to send to the housing society.',
      clues: [
        'Overheard talk: Meera muttering while timing Vicky’s speaker bass.',
      ],
      cluesFound: 0,
    },
  },
  {
    id: 'arjun_kavya',
    a: 'arjun',
    b: 'kavya',
    type: 'arguments',
    metrics: { trust: 28, affection: 20, jealousy: 10, suspicion: 40 },
    discovered: false,
    secretExposed: false,
    secret: {
      title: 'Shared Wall Feud',
      summary: 'Kavya’s late-night studio nails keep waking Arjun, sparking sharp hallway arguments.',
      clues: [
        'Overheard talk: A slammed door and a tense exchange outside 2A and 2B.',
      ],
      cluesFound: 0,
    },
  },
];
