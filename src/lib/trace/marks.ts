/**
 * # Marks on the field
 *
 * What is drawn over the particles: the followed one with its way ahead, a tick for every second of it, and the ring where it is expected.
 * If a lookout runs, a square for everyone for whom its condition holds. If a pixel is asked about, only a frame around that pixel. All of
 * it goes on a canvas of its own, so the picture underneath stays what the shaders made it.
 */

import type { FieldTheme } from '../field/protocol.ts';
import { formatPixels } from './annotate.ts';
import { sayFrames, type Place, type Present } from './clock.ts';
import type { Pin } from './forecast.ts';
import type { Path } from './twin.ts';
import { HORIZON, type Lookout } from './watch.ts';

/** The followed particle with its path ahead, only its place, or nothing. */
export type Shown = 'path' | 'place' | 'none';

type Scene = { shown: Shown; paths: readonly Path[]; pin: Pin | null; lookout: Lookout | null; /** The pixel asked about. */ asked: Place | null };

/** So many frames before its end a path shows from where the particle comes. */
const LATELY = 20;

const css = ([r, g, b]: FieldTheme['ink'], alpha: number) => `rgb(${r * 255} ${g * 255} ${b * 255} / ${alpha})`;

export function createMarks(overlay: HTMLCanvasElement, now: Readonly<Present>) {
  const context = overlay.getContext('2d')!;
  let dpr = 1;
  let theme: FieldTheme = { ink: [0, 0, 0], accent: [1, 0.31, 0] };
  let label = { font: '12px monospace', paper: [1, 1, 1] as FieldTheme['ink'] };

  const place = (points: ArrayLike<number>, at: number) => [points[at] * now.width, (1 - points[at + 1]) * now.height] as const;

  /** The pinned forecast: an open ring where the particle should come, filled in once it has. */
  function drawPin({ x, y, missed }: Pick<Pin, 'x' | 'y' | 'missed'>, text: string, trail?: Path) {
    const { width, height } = now;
    // What leaves the picture does so just beyond its edge.
    const within = (value: number, size: number) => Math.max(10, Math.min(size - 10, value));
    const at = [within(x * width, width), within((1 - y) * height, height)] as const;
    context.strokeStyle = css(theme.ink, 1);
    context.lineWidth = 1.5;
    context.setLineDash(missed === null ? [3, 3] : []);
    context.beginPath();
    context.arc(...at, 9, 0, 7);
    context.stroke();
    context.setLineDash([]);

    // The words stand on the side from which the particle does not come, if there is room.
    const comes = trail && trail.length > LATELY ? place(trail.points, 2 * (trail.length - LATELY))[0] - at[0] : 0;
    const right = at[0] < width * (comes > 0 ? 0.3 : comes < 0 ? 0.8 : 0.6);
    context.font = label.font;
    context.textAlign = right ? 'left' : 'right';
    context.textBaseline = 'middle';
    const from = [at[0] + (right ? 26 : -26), Math.min(height - 12, Math.max(12, at[1]))] as const;
    // The outline in the page's own colour keeps the words legible over any number of particles.
    context.strokeStyle = css(label.paper, 0.9);
    context.lineWidth = 5;
    context.strokeText(text, ...from);
    context.fillStyle = css(missed === null ? theme.ink : theme.accent, 1);
    context.fillText(text, ...from);
  }

  function drawPath({ index, points, length: known }: Path, shown: Shown) {
    const chosen = index === now.picked;
    if (shown === 'place' && !chosen) return;
    const length = shown === 'place' ? 1 : known;
    context.beginPath();
    for (let step = 0; step < length; step++) context.lineTo(...place(points, step * 2));
    // The three neighbours came for free, one lane each; they stay in the background.
    context.strokeStyle = chosen ? css(theme.accent, 1) : css(theme.ink, 0.28);
    context.lineWidth = chosen ? 2 : 1;
    context.stroke();
    context.fillStyle = context.strokeStyle;
    // A mark for every second ahead, down to the last.
    for (let step = 60; step < length && chosen; step += 60) {
      context.beginPath();
      context.arc(...place(points, step * 2), 2.5, 0, 7);
      context.fill();
    }
    const [x, y] = place(points, 0);
    context.beginPath();
    context.arc(x, y, chosen ? 5 : 2, 0, 7);
    context.fill();
    if (!chosen) return;
    context.beginPath();
    context.arc(x, y, 12, 0, 7);
    context.lineWidth = 1;
    context.stroke();
  }

  return {
    resize(nextDpr: number) {
      dpr = nextDpr;
      overlay.width = Math.round(now.width * dpr);
      overlay.height = Math.round(now.height * dpr);
    },

    /** `nextLabel`: the font of the text and the colour it stands on. */
    dress(nextTheme: FieldTheme, nextLabel: typeof label) {
      [theme, label] = [nextTheme, nextLabel];
    },

    draw({ shown, paths, pin, lookout, asked }: Scene) {
      const { twin, before, frame } = now;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, now.width, now.height);
      context.lineCap = 'round';
      context.lineJoin = 'round';
      if (asked) {
        const [x, y] = place([asked.x, asked.y], 0);
        context.strokeStyle = css(theme.accent, 1);
        context.lineWidth = 2;
        context.strokeRect(x - 9, y - 9, 18, 18);
        return;
      }
      if (shown === 'none') return;
      const holds = lookout?.at(frame);
      if (holds) {
        context.fillStyle = css(theme.accent, 1);
        context.beginPath();
        for (let i = 0; i < holds.length; i++) {
          if (!holds[i]) continue;
          // One that was reborn in this very frame is marked where it held, not where it is now.
          const [x, y] = place(twin.state[i * 4 + 2] ? twin.state : before, i * 4);
          context.rect(x - 1.5, y - 1.5, 3, 3);
        }
        context.fill();
      }
      for (const path of paths) drawPath(path, shown);
      const next = lookout?.next;
      if (next && next.frame - frame <= HORIZON) {
        drawPin({ ...next, missed: null }, next.frame > frame ? `here in ${sayFrames(next.frame - frame)}` : 'here, now');
      } else if (pin && shown === 'path') {
        drawPin(pin, pin.missed === null ? `here in ${Math.max(0, pin.frame - frame)} frames` : `missed by ${formatPixels(pin.missed)}`, paths.find(({ index }) => index === now.picked));
      }
    },
  };
}
