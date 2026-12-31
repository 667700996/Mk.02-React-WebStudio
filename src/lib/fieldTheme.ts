import { parseColor } from '@/lib/color';
import type { FieldTheme } from '@/lib/field/protocol';

/** The two colours that everything drawn on a canvas uses, from the tokens of the page. */
export function readTheme(): FieldTheme {
  const style = getComputedStyle(document.documentElement);
  return {
    ink: parseColor(style.getPropertyValue('--fg')) ?? [0.07, 0.07, 0.07],
    accent: parseColor(style.getPropertyValue('--accent')) ?? [1, 0.31, 0],
  };
}

/** Calls back with the colours now, and again whenever the visitor or their system changes them. Returns the way to stop. */
export function followTheme(apply: (theme: FieldTheme) => void): () => void {
  const paint = () => apply(readTheme());
  const chosen = new MutationObserver(paint);
  chosen.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const dark = matchMedia('(prefers-color-scheme: dark)');
  dark.addEventListener('change', paint);
  paint();
  return () => {
    chosen.disconnect();
    dark.removeEventListener('change', paint);
  };
}
