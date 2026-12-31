// PHASE4_STORY_CHAPTERS
// Story chapters: Mira's inheritance, developer pressure, the Second Will, and 3 endings.

export const CHAPTERS = [
  {
    id: 1,
    day: 1,
    title: 'Chapter 1: The Cold Key',
    summary:
      'You were the owner of Gulmohar Mansion. After your sudden death, your estranged daughter Mira inherits the building—she cannot see you, and the brass keys slip through your fingers.',
    willClue: null,
  },
  {
    id: 2,
    day: 2,
    title: 'Chapter 2: The Developer’s Offer',
    summary:
      'Developer Rohan Sethi corners Mira in the lobby with a demolition contract. If the flats fall into chaos or rent dries up, she will sign.',
    willClue: 'Clue 1: A torn lawyer’s envelope behind the lobby mailbox mentions a "codicil signed in October."',
  },
  {
    id: 3,
    day: 3,
    title: 'Chapter 3: Footsteps in the Study',
    summary:
      'You remember the night you collapsed on the stairs—not foul play, just a stubborn heart while hiding a fresh folder in the cupboard.',
    willClue: 'Clue 2: Your own handwriting in the margin: "If Mira refuses the block, Flat 1A’s Meera Nair kept this house alive."',
  },
  {
    id: 4,
    day: 4,
    title: 'Chapter 4: The Second Will',
    summary:
      'The second will is real: it leaves half the building to tenant Meera Nair so the block can never be demolished. Mira has no idea it exists.',
    willClue: 'Clue 3: The sealed second will sits inside the stairwell fuse box. You can Reveal it to Mira or Hide it forever.',
  },
  {
    id: 5,
    day: 5,
    title: 'Chapter 5: Closing Time',
    summary:
      'Rohan Sethi arrives at sunrise for Mira’s final answer. Your choice on the second will—and the state of your tenants—will decide Gulmohar Mansion’s fate.',
    willClue: null,
  },
];

export const ENDINGS = {
  shared_legacy: {
    id: 'shared_legacy',
    title: 'Ending I: The Shared Legacy',
    summary:
      'You nudged the second will into Mira’s hands. Stunned at first, she reads your letter, teams up with Meera Nair to reject the developer, and restores Gulmohar Mansion together. You finally rest in warm lamp light.',
  },
  miras_sanctuary: {
    id: 'miras_sanctuary',
    title: 'Ending II: Mira’s Sanctuary',
    summary:
      'You hid the second will so Mira would never doubt your love. Seeing the thriving flats and happy tenants you quietly protected, she tears up Rohan Sethi’s contract and decides to stay as landlord herself.',
  },
  wrecking_ball: {
    id: 'wrecking_ball',
    title: 'Ending III: Sold to the Wrecking Ball',
    summary:
      'Between the unruly tenants, low comfort, and relentless developer pressure, Mira signs the sale deed at dawn. Gulmohar Mansion empties out—and your spirit drifts into the blue city night.',
  },
};
