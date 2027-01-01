/**
 * # Thoughts as light
 *
 * The web of a question on the stage. While the search goes on, a dot is as bright as its variable is certain, a chain of consequences
 * runs along it as a wave, and what was part of a lesson glows and cools down again. When the proof is found, everything it does not need
 * goes dark, and the rest is as bright as the proof leans on it.
 */

import type { News } from '@/decide/decide.worker';
import type { Dots, Links, Stage } from '@/ground/stage/stage';

type Light = {
  /** Takes in what has happened, as of a second of the clock. */
  take(news: News, now: number): void;
  /** Lets dots move towards their places and what glows cool down. True while anything still changes. */
  step(seconds: number): boolean;
  /** Everything where it belongs, at once. */
  settle(): void;
  readonly dots: Dots;
  readonly links: Links;
  readonly places: Float32Array;
};

/** How bright a dot is when nothing is known of it, while it is held to be true or false, and at the end. */
const RESTING = 0.16;
const HELD = 0.45;
const TRUE = 0.7;
const UNNEEDED = 0.04;
/** The same for a link, which has a hundred others across it. */
const FAINT = 0.05;
const LIT = 0.55;
/** Links that can glow at once without hiding each other. Where there are more, each has a smaller share of the light. */
const ROOM = 1200;
/** Seconds in which a glow falls to a third, and in which a dot comes two thirds of its way. */
const COOLING = 0.9;
const MOVING = 0.22;
/** Seconds that a wave takes through a chain of consequences, however long. */
const WAVE = 0.45;

export function createThoughts(stage: Stage, { variables, pairs }: Extract<News, { kind: 'web' }>, still: boolean): Light {
  const count = variables.length;
  const ties = pairs.length / 2;
  const dots = stage.dots(count);
  const links = stage.links(ties, dots);
  const dotOf = new Map(Array.from(variables, (v, dot) => [v, dot]));
  const degree = new Float32Array(count);
  for (const dot of pairs) degree[dot] += 1;
  /** As a share of the room that each dot has for itself. */
  const share = degree.map((d) => 0.1 + 0.016 * Math.sqrt(Math.min(d, 100)));

  const goal = new Float32Array(3 * count);
  const heat = new Float32Array(count);
  const held = new Float32Array(count).fill(RESTING);
  const chosen = new Uint8Array(count);
  let leaning: Float32Array | null = null;
  let yes: Uint8Array | null = null;
  let placed = false;
  let moving = false;
  const crowd = Math.min(1, Math.sqrt(ROOM / ties));
  /** What is as hot as the most does not stand out, so only what is hotter glows. */
  let usual = 0;
  let peak = 1;
  const hot = () => peak > 0.01;

  dots.fade = 0.5;
  links.fade = 0.5;
  links.join(0, ties, pairs.filter((_, i) => i % 2 === 0), pairs.filter((_, i) => i % 2 === 1));
  links.style(0, ties, FAINT * crowd, 0, 0.8, 0);

  const glowOf = (dot: number) => Math.max(0, Math.min(1, (heat[dot] - usual) / (peak - usual)));
  function paint() {
    const [looks, tints] = [dots.look, links.look];
    for (let dot = 0, at = 0; dot < count; dot++, at += 4) {
      const glow = glowOf(dot);
      looks[at] = Math.max(held[dot], glow);
      looks[at + 1] = yes ? yes[dot] : Math.max(chosen[dot], glow);
    }
    for (let link = 0, at = 0; link < ties; link++, at += 4) {
      const [a, b] = [pairs[2 * link], pairs[2 * link + 1]];
      if (leaning) {
        // Raised, so that what carries the proof stands out from what it only touches.
        const lean = leaning[link] ** 4;
        tints[at] = lean ? 0.04 + 0.7 * crowd * lean : (FAINT * crowd) / 5;
        tints[at + 1] = lean ? 1 : 0;
      } else if (yes) {
        tints[at] = 0.16 * crowd;
        tints[at + 1] = yes[a] && yes[b] ? 1 : 0;
      } else {
        const glow = Math.min(glowOf(a), glowOf(b));
        tints[at] = crowd * (FAINT + LIT * glow);
        tints[at + 1] = Math.min(1, 1.5 * glow);
      }
    }
    dots.touch(0, count);
    links.touch(0, ties);
  }

  function think({ glimpse: { trail, fresh, lesson, heat: more } }: Extract<News, { kind: 'thought' }>, now: number) {
    held.fill(RESTING);
    chosen.fill(0);
    if (still) heat.fill(0);
    const pause = WAVE / Math.max(8, trail.length - fresh);
    trail.forEach((entry, i) => {
      const dot = dotOf.get(entry >> 2);
      if (dot === undefined) return;
      held[dot] = HELD;
      chosen[dot] = entry & 1;
      if (i >= fresh && !still) dots.flare(dot, now + (i - fresh) * pause, entry & 1 ? 1.1 : 0.35);
    });
    for (let dot = 0; dot < count; dot++) heat[dot] += more[variables[dot]];
    if (!still) for (const l of lesson) dots.flare(dotOf.get(l >> 1)!, now + WAVE, 1.4);
    const order = heat.slice().sort();
    usual = 0.9 * order[count >> 1];
    peak = Math.max(1, usual + 1e-6, order[count - 1] * 0.8);
  }

  return {
    dots,
    links,
    places: goal,
    take(news, now) {
      if (news.kind === 'places') {
        goal.set(news.places);
        const room = roomIn(goal);
        dots.style(0, count, share.map((part) => part * room), RESTING, 0);
        paint();
        if (!placed) dots.move(0, count, column(goal, 0), column(goal, 1), column(goal, 2));
        placed = moving = true;
        dots.count = count;
        links.count = ties;
        return;
      }
      if (news.kind === 'thought') think(news, now);
      else if (news.kind === 'conclusion') {
        heat.fill(0);
        chosen.fill(0);
        const { conclusion } = news;
        if (conclusion.verdict === 'possible') {
          yes = Uint8Array.from(variables, (v) => conclusion.model[v]);
          held.set(Array.from(yes, (value) => (value ? TRUE : 0.3)));
        } else {
          leaning = news.leaning;
          held.fill(UNNEEDED);
          leaning.forEach((lean, link) => {
            for (const dot of [pairs[2 * link], pairs[2 * link + 1]]) held[dot] = Math.max(held[dot], lean && 0.1 + 0.8 * lean ** 6);
          });
        }
      } else return;
      paint();
    },
    step(seconds) {
      if (moving) {
        const share = 1 - Math.exp(-seconds / MOVING);
        const { shape } = dots;
        let farthest = 0;
        for (let dot = 0; dot < count; dot++) {
          for (let axis = 0; axis < 3; axis++) {
            const way = goal[3 * dot + axis] - shape[4 * dot + axis];
            shape[4 * dot + axis] += way * share;
            farthest = Math.max(farthest, Math.abs(way));
          }
        }
        dots.touch(0, count);
        moving = farthest > 0.002;
      }
      if (!leaning && !yes && hot()) {
        const kept = Math.exp(-seconds / COOLING);
        let most = 0;
        for (let dot = 0; dot < count; dot++) most = Math.max(most, (heat[dot] *= kept));
        if (most < 0.01) heat.fill(0);
        paint();
      }
      return moving;
    },
    settle() {
      dots.move(0, count, column(goal, 0), column(goal, 1), column(goal, 2));
      moving = false;
    },
  };
}

/** How far apart dots are if they fill a ball evenly that is as wide as they are. */
function roomIn(places: Float32Array): number {
  const count = places.length / 3;
  const far = Math.sqrt(places.reduce((sum, at) => sum + at * at, 0) / count);
  return (2 * far) / Math.cbrt(count);
}

/** Every third number, from one of the first three on. */
const column = (values: Float32Array, axis: number) => Float32Array.from({ length: values.length / 3 }, (_, i) => values[3 * i + axis]);
