import { springEasing, springs, type SpringName } from './spring.ts';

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

export const motionTokenCss = `:root{${Object.entries(compiledSprings)
  .map(([name, { easing, duration }]) => `--spring-${name}:${easing};--spring-${name}-duration:${duration}ms;`)
  .join('')}}`;
