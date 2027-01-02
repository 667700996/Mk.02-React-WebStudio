/** How much of the window a glide may cross. What is further away is jumped over, since nobody can read what flies by. */
const FAR = 0.3;
/** Two moves that come this close together, in ms, are one motion of the hand, and the page has to be as quick as that. */
const TOGETHER = 220;
/** How fast a glide settles, per second. */
const QUICK = 16;

/**
 * Keeps a row in sight between the top of the page and something at the bottom. While the rows change quickly the page follows at once. A
 * single step glides there like a damped spring, and the next one takes over from wherever that is. Whoever scrolls by hand is left alone.
 */
export function createFollower() {
  let last: { row: HTMLElement | null; at: number } = { row: null, at: -Infinity };
  let isHurried = false;
  let frame = 0;
  const stop = () => cancelAnimationFrame(frame);
  for (const act of ['wheel', 'touchmove'] as const) addEventListener(act, stop, { passive: true });

  function glide(to: number) {
    const room = innerHeight * FAR;
    const from = Math.max(to - room, Math.min(to + room, scrollY));
    const began = performance.now();
    const turn = (now: number) => {
      const time = Math.max(0, now - began) / 1000;
      const left = (from - to) * (1 + QUICK * time) * Math.exp(-QUICK * time);
      const isThere = Math.abs(left) < 0.5;
      scrollTo({ top: isThere ? to : to + left, behavior: 'instant' });
      if (!isThere) frame = requestAnimationFrame(turn);
    };
    turn(began);
  }

  return {
    /** `floor`: where the window ends for the reader. */
    follow(row: HTMLElement, floor: number) {
      // The same row again is no new move: only what is below it has grown.
      if (row !== last.row) {
        const at = performance.now();
        isHurried = at - last.at < TOGETHER;
        last = { row, at };
      }
      const { top, bottom } = row.getBoundingClientRect();
      const ceiling = innerHeight * 0.12;
      if (top > ceiling && bottom < floor - 24) return;
      stop();
      const to = Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, scrollY + (top + bottom) / 2 - (ceiling + floor) / 2));
      if (isHurried || matchMedia('(prefers-reduced-motion: reduce)').matches) scrollTo({ top: to, behavior: 'instant' });
      else glide(to);
    },
    end() {
      stop();
      for (const act of ['wheel', 'touchmove'] as const) removeEventListener(act, stop);
    },
  };
}
