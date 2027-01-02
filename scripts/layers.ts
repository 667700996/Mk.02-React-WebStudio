/**
 * The order in which the systems of this site stand on each other. A file may import from its own
 * system and from any that stands lower, never from one above or beside it: so the ground can be
 * read without the machine that stands on it, and nothing can depend on itself by a detour.
 */

type Layer = { name: string; at: string; level: number; /** Runs without a browser, a page or React. */ pure: boolean };

const engine = (name: string, level: number, at = `src/${name}/`): Layer => ({ name, at, level, pure: true });
const surface = (name: string, level: number, at: string): Layer => ({ name, at, level, pure: false });

/** The first that fits a file's path is its layer. */
export const LAYERS: readonly Layer[] = [
  engine('ground', 0),
  engine('decide', 1),
  engine('silicon', 2),
  engine('compile', 2),
  engine('exact', 1),
  engine('mirror', 1),
  engine('atlas', 2),
  engine('shader', 3, 'src/lib/shader/'),
  surface('field', 4, 'src/lib/field/'),
  surface('trace', 5, 'src/lib/trace/'),
  surface('site', 6, 'src/lib/'),
  surface('site', 6, 'src/hooks/'),
  surface('components', 7, 'src/components/'),
  surface('app', 8, 'src/app/'),
];

/** Small helpers of the site that hold no knowledge of any system, and that any layer may use. */
const COMMON = new Set(['src/lib/property.ts', 'src/lib/color.ts', 'src/lib/format.ts', 'src/lib/fuzzy.ts']);

export const layerOf = (file: string) => LAYERS.find(({ at }) => file.startsWith(at)) ?? null;

/** Every import that goes the wrong way, as a sentence. */
export function violations(graph: Map<string, string[]>): string[] {
  const found: string[] = [];
  for (const [file, imports] of graph) {
    const from = layerOf(file);
    if (!from) continue;
    for (const to of imports) {
      const target = layerOf(to);
      if (!target || COMMON.has(to) || target.name === from.name || target.level < from.level) continue;
      found.push(`${file} (${from.name}) must not import ${to} (${target.name})`);
    }
  }
  return found;
}

/** Ways to a page or to React that an engine must not take. */
export const IMPURE = /from '(react|next)[/']|\b(document|window|localStorage)\.|\buse(State|Effect|Ref)\(/;
