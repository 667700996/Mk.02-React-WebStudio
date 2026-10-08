import type { CSSProperties } from 'react';

/** Opt an element into the scroll reveal, staggered by `index` steps. */
export const reveal = (index = 0) => ({
  'data-reveal': '',
  style: { '--reveal-i': index } as CSSProperties,
});
