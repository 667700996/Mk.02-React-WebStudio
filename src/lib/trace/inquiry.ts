/**
 * # The inquiry
 *
 * Goes through the edges of one picture, the strongest of each part of it, and tries them in turn. Whoever points at another edge gets
 * that one tried, too. Another picture ends it all.
 */

import type { Moment } from '../shader/fragment.ts';
import { findNear, findPairs, type Edge, type Pair } from './edges.ts';

/** The edges of one moment, as far as they have been tried, and how many are left. */
export type Inquiry = { moment: Moment; edges: Edge[]; left: number; failed: boolean };

/** Someone who tries edges, in the order in which they are handed over. */
export type Court = { try(source: string, moment: Moment, pair: Pair): Promise<Edge>; close(): void };

/** Two trials that end this near to each other, in pixels, were about one edge. */
const SAME = 2;

export function createInquiry(open: () => Court, onChange: (inquiry: Inquiry | null) => void) {
  let court: Court | null = null;
  let source = '';
  let colours: Float32Array = new Float32Array();
  let now: Inquiry | null = null;

  /** Tries one edge of the picture. Null if there was another picture meanwhile. */
  async function settle(pair: Pair): Promise<Edge | null> {
    const mine = now!;
    const edge = await (court ??= open()).try(source, mine.moment, pair);
    return mine.moment === now?.moment ? edge : null;
  }
  const change = (next: Inquiry | null) => onChange((now = next));

  return {
    /** Takes a picture, four numbers a pixel, and looks for one edge in each field of a grid. */
    async start(text: string, moment: Moment, picture: Float32Array, across: number, down: number) {
      [source, colours] = [text, picture];
      const pairs = findPairs(colours, moment.width, moment.height, across, down);
      change({ moment, edges: [], left: pairs.length, failed: false });
      try {
        for (const pair of pairs) {
          const edge = await settle(pair);
          if (!edge) return;
          change({ ...now!, edges: [...now!.edges, edge], left: now!.left - 1 });
        }
      } catch {
        if (now?.moment === moment) change({ ...now, left: 0, failed: true });
      }
    },
    /** Tries the edge nearest to a place, if there is one that near. One that is known already is given back. */
    async probe(x: number, y: number, radius: number): Promise<Edge | null> {
      if (!now) return null;
      const pair = findNear(colours, now.moment.width, now.moment.height, [x, y], radius);
      const edge = pair && (await settle(pair).catch(() => null));
      if (!edge) return null;
      const known = now.edges.find(({ place }) => Math.hypot(place[0] - edge.place[0], place[1] - edge.place[1]) < SAME);
      if (!known) change({ ...now, edges: [...now.edges, edge] });
      return known ?? edge;
    },
    /** Forgets the picture, and whatever is still being tried. */
    stop() {
      if (!now) return;
      if (now.left) {
        court?.close();
        court = null;
      }
      change(null);
    },
    dispose() {
      now = null;
      court?.close();
      court = null;
    },
  };
}

/** A court in a thread of its own. */
export function openCourt(): Court {
  const worker = new Worker(new URL('./edges.worker.ts', import.meta.url), { type: 'module' });
  const waiting: Array<{ resolve: (edge: Edge) => void; reject: (error: unknown) => void }> = [];
  worker.onmessage = ({ data }: MessageEvent<Edge>) => waiting.shift()?.resolve(data);
  worker.onerror = (event) => waiting.splice(0).forEach(({ reject }) => reject(event));
  return {
    try: (source, moment, pair) => new Promise((resolve, reject) => {
      waiting.push({ resolve, reject });
      worker.postMessage({ source, moment, pair });
    }),
    close: () => worker.terminate(),
  };
}
