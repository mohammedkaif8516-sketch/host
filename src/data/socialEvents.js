// PHASE2D_SOCIAL_EVENTS_DATA
// Data-driven haunting interventions and emergent overnight social events.

export const SOCIAL_INTERVENTIONS = {
  expose_secret: {
    id: 'expose_secret',
    label: 'Expose Secret',
    icon: '💡',
    cost: 18,
    tones: ['secret', 'tense'],
    description: 'Nudge a hidden clue into plain sight. Frees one person, devastates another, and fuels gossip.',
  },
  protect_secret: {
    id: 'protect_secret',
    label: 'Protect Secret',
    icon: '🛡️',
    cost: 14,
    tones: ['secret', 'warm'],
    description: 'Give a subtle warning creak so their secret stays hidden. Raises trust between them.',
  },
  calm_fight: {
    id: 'calm_fight',
    label: 'Calm Fight',
    icon: '🕊️',
    cost: 15,
    tones: ['tense'],
    description: 'Cool a heated hallway argument with a gentle hush. Nudges rivals toward forgiveness.',
  },
  bring_together: {
    id: 'bring_together',
    label: 'Bring Together',
    icon: '✨',
    cost: 16,
    tones: ['warm', 'neutral', 'bittersweet'],
    description: 'Create a quiet stairwell moment that deepens affection and trust.',
  },
};

export const EMERGENT_EVENT_TEMPLATES = {
  hallway_shouting: {
    id: 'hallway_shouting',
    title: 'Slammed Doors & Shouting',
    summary: (a, b) =>
      `${a} and ${b} had a loud hallway argument with slammed doors. Neighbours filed noise complaints (-5 Comfort).`,
  },
  gossip_wave: {
    id: 'gossip_wave',
    title: 'Stairwell Gossip',
    summary: (gossiper, a, b) =>
      `${gossiper} spread word about ${a} & ${b} across the block. Everyone is eyeing their neighbours (+6 Suspicion).`,
  },
  new_couple_bloom: {
    id: 'new_couple_bloom',
    title: 'New Couple in the Block',
    summary: (a, b) =>
      `${a} and ${b} are officially a Happy Couple! Their warm mood lifts the whole floor (+8 Comfort).`,
  },
  affair_fallout: {
    id: 'affair_fallout',
    title: 'Breakup Fallout',
    summary: (a, b) =>
      `After the secret came out, ${a} and ${b} broke up. One is relieved; the other is packing boxes.`,
  },
  reconciliation: {
    id: 'reconciliation',
    title: 'Quiet Forgiveness',
    summary: (a, b) =>
      `${a} and ${b} shared tea in the corridor and called a truce (+8 Comfort each).`,
  },
};
