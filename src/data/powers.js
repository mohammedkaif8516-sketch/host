// Haunting powers data (Phase 1 enables 3 core powers; Phases 3+ unlock the rest)

export const POWERS = {
  creak: {
    id: 'creak',
    name: 'Creak',
    icon: '🪵',
    hotkey: '1',
    cost: 12,
    cooldown: 4,
    range: 'room',
    description: 'Groan a floorboard. Mild fright, low suspicion—some bookish tenants find it cosy.',
    effects: {
      comfort: -5,
      fear: 12,
      suspicion: 4,
    },
    needsProp: false,
  },
  cold_spot: {
    id: 'cold_spot',
    name: 'Cold Spot',
    icon: '❄️',
    hotkey: '2',
    cost: 24,
    cooldown: 7,
    range: 'room',
    description: 'Drop the room temperature with spectral frost. Drains comfort and spikes fear.',
    effects: {
      comfort: -18,
      fear: 22,
      suspicion: 10,
    },
    needsProp: false,
  },
  move_object: {
    id: 'move_object',
    name: 'Move Object',
    icon: '🪑',
    hotkey: '3',
    cost: 34,
    cooldown: 10,
    range: 'prop',
    description: 'Nudge or levitate furniture. Heavy fright, higher suspicion if a tenant is watching.',
    effects: {
      comfort: -12,
      fear: 34,
      suspicion: 18,
    },
    needsProp: true,
  },
};

export const PHASE1_POWER_IDS = ['creak', 'cold_spot', 'move_object'];
