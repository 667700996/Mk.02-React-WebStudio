export const REDUCED = '(prefers-reduced-motion: reduce)';

/** A place on the picture as a pointer has it: both from 0 to 1, y up. */
export const placeIn = (stage: HTMLElement, { clientX, clientY }: { clientX: number; clientY: number }) => {
  const box = stage.getBoundingClientRect();
  return [(clientX - box.left) / box.width, 1 - (clientY - box.top) / box.height] as const;
};
