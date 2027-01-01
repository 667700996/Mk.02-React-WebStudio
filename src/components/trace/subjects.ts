/** What is being asked: about one particle, one pixel, one number everywhere, the flow itself, or all that could ever be. */
export const SUBJECTS = [['particle', 'Particle'], ['pixel', 'Pixel'], ['map', 'Map'], ['folds', 'Folds'], ['limits', 'Limits']] as const;
export type Subject = (typeof SUBJECTS)[number][0];

/** What the third button brings, what is marked on the picture, and what the listing is good for. */
export const WORDS: Record<Subject, { next: [seen: string, meant: string]; marks: 'path' | 'place' | 'none'; hint: string }> = {
  particle: { next: ['Another', ' particle'], marks: 'path', hint: 'Select any number to see what it was computed from.' },
  pixel: { next: ['Another', ' pixel'], marks: 'path', hint: 'Select any number to see what it was computed from.' },
  // One orange line at a time: in these two it means something else.
  map: { next: ['Another', ' particle'], marks: 'place', hint: 'Select any number to see it everywhere at once, as if your particle stood at each place in turn.' },
  limits: { next: ['Another', ' particle'], marks: 'place', hint: 'Each strip runs from the lowest value that is possible to the highest, with a lane for each component. Grey: where particles have been. Ticks: where some of them are, yours in orange. Dots, where the limits are far away: tenfold steps.' },
  folds: { next: ['Drop a ring', ''], marks: 'none', hint: 'Nobody wrote this shader. For each function it holds a second one, which says how the result moves when the particle does.' },
};
