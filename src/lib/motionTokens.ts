import { solveSpring, springEasing, springs, type SpringName } from '@/lib/spring';

/**
 * Compiles the named springs into custom properties at build time:
 *
 *     --spring-gentle: linear(0, 0.0065 1.18%, …, 1);
 *     --spring-gentle-duration: 763ms;
 *
 * The page receives finished CSS — the physics never ships to the browser.
 */
export const compiledSprings = Object.fromEntries(
  (Object.keys(springs) as SpringName[]).map((name) => [name, springEasing(springs[name])]),
) as Record<SpringName, ReturnType<typeof springEasing>>;

/**
 * Guarded by `@supports`, so engines without `linear()` keep the cubic fallbacks from the token
 * sheet; doubled `:root` outranks that sheet regardless of the order the two arrive in.
 */
export const motionTokenCss = `@supports (transition-timing-function: linear(0, 1)){:root:root{${Object.entries(compiledSprings)
  .map(([name, { easing, duration }]) => `--spring-${name}:${easing};--spring-${name}-duration:${duration}ms;`)
  .join('')}}}`;

/** Everything the colophon needs to draw a spring: the true motion, and what it compiled to. */
export function describeSprings() {
  return (Object.keys(springs) as SpringName[]).map((name) => {
    const config = springs[name];
    const { easing, duration, points } = compiledSprings[name];
    const solution = solveSpring(config);
    const seconds = duration / 1000;
    const truth = Array.from({ length: 241 }, (_, i) => [i / 240, solution.position((i / 240) * seconds)] as const);
    return {
      name,
      config,
      dampingRatio: solution.dampingRatio,
      duration,
      easing,
      stops: points.length,
      points,
      truth,
      peak: Math.max(...truth.map(([, y]) => y)),
    };
  });
}

export type DescribedSpring = ReturnType<typeof describeSprings>[number];
