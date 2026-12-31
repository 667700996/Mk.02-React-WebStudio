import { useEffect, useRef } from 'react';
import { seenOf, type Row, type Sight } from '@/components/trace/useLimits';
import { formatValue } from '@/lib/trace/annotate';

/** The room for one component, and its size on the page. */
const [WIDTH, HEIGHT, GAP] = [112, 16, 2];

const text = (value: number, scalar: Row['scalar']) => formatValue([value], { scalar: scalar === 'f32' || Math.abs(value) >= 1e6 ? 'f32' : scalar });

/** Limits that are this much wider than what is seen are drawn on a scale of powers. */
const FAR = 30;

/** `−0.3347 … 0.8347`: what holds for all components of a value together. */
export function describe({ ranges, scalar }: Row): string {
  const low = Math.min(...ranges.map((range) => range.low));
  const high = Math.max(...ranges.map((range) => range.high));
  if (ranges.every((range) => range.low === range.high)) return `always ${formatValue(ranges.map((range) => range.low), { scalar })}`;
  if (scalar === 'bool') return 'true or false';
  if (!Number.isFinite(low)) return 'anything';
  return `${text(low, scalar)} … ${text(high, scalar)}`;
}

type StripProps = { row: Row; at: number; sight: Sight; chosen: boolean; line: number; onChoose: (row: number) => void };

/**
 * The limits of one statement as a strip from the lowest possible value to the highest, a lane for
 * each component. Darker: where particles have been. Ticks: where some of them are, the followed one
 * in the accent colour. Where the limits are far away, the strip is drawn on a scale of powers, and
 * lines mark them.
 */
export default function Strip({ row, at, sight, chosen, line, onChoose }: StripProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fixed = row.ranges.every(({ low, high }) => low === high);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const draw = () => {
      const scale = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== WIDTH * scale) [canvas.width, canvas.height] = [WIDTH * scale, HEIGHT * scale];
      const style = getComputedStyle(canvas);
      const colour = (name: string) => style.getPropertyValue(name);
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.clearRect(0, 0, WIDTH, HEIGHT);
      const lane = (HEIGHT - GAP * (row.ranges.length - 1)) / row.ranges.length;
      row.ranges.forEach(({ low, high }, k) => {
        const top = k * (lane + GAP);
        const open = !Number.isFinite(low) || !Number.isFinite(high);
        context.fillStyle = colour('--strip');
        context.fillRect(0, top, WIDTH, lane);
        const been = seenOf(sight, at, k);
        if (!been || open || !sight.seen) return;
        const far = Math.max(-low, high);
        const near = Math.max(-been[0], been[1], far * 2 ** -20);
        const scaled = (value: number) => (far > near * FAR ? Math.sign(value) * Math.log1p((Math.abs(value) / near) * 8) : value);
        const place = (value: number) => (high > low ? ((scaled(value) - scaled(low)) / (scaled(high) - scaled(low))) * WIDTH : WIDTH / 2);
        if (far > near * FAR) {
          context.fillStyle = colour('--strip-seen');
          for (let power = near; power < far; power *= 10) for (const at of [-power, power]) if (at > low && at < high) context.fillRect(Math.round(place(at)), top + lane - 1, 1, 1);
        }
        const [from, to] = been.map(place);
        context.fillStyle = colour('--strip-seen');
        context.fillRect(Math.min(from, WIDTH - 1), top, Math.max(1, to - from), lane);
        const { last, particles } = sight.seen;
        // The followed one last, on top of the others.
        for (let n = particles - 1; n >= 0; n--) {
          const value = last[(at * 4 + k) * particles + n];
          if (Number.isNaN(value)) continue;
          context.fillStyle = colour(n ? '--fg' : '--accent');
          context.globalAlpha = n ? 0.55 : 1;
          context.fillRect(Math.min(WIDTH - (n ? 1 : 2), place(value)), top, n ? 1 : 2, lane);
        }
        context.globalAlpha = 1;
      });
    };
    draw();
    const unfollow = sight.listen(draw);
    const watch = new MutationObserver(draw);
    watch.observe(document.documentElement, { attributeFilter: ['data-theme'] });
    return () => {
      unfollow();
      watch.disconnect();
    };
  }, [row, at, sight]);

  return (
    <button type="button" tabIndex={-1} className="strip" aria-pressed={chosen} aria-label={`Line ${line}: ${describe(row)}`} onClick={() => onChoose(at)}>
      <span>{describe(row)}</span>
      {!fixed && <canvas ref={canvasRef} style={{ width: WIDTH, height: HEIGHT }} aria-hidden="true" />}
    </button>
  );
}
