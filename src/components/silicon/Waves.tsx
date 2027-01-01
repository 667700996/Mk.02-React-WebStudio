import { Fragment, useEffect, useRef, useState } from 'react';
import { rowOf, spell, type Asked } from '@/components/silicon/chipState';
import type { Row, Run } from '@/silicon/logic/run';

type WavesProps = {
  rows: readonly Row[];
  run: Run;
  tick: number;
  asked: Asked | null;
  story: ReadonlyArray<ReadonlySet<number>> | null;
  onTick: (tick: number) => void;
  onAsk: (asked: Asked) => void;
};

/** Pixels that a row and the line above them all are high, as in the style sheet. */
const HIGH = 32;
const TOP = 28;
/** So many rows and ticks are drawn: a memory can have thousands of rows and a run a thousand ticks, and only what is near is needed. */
const READY = 24;
const AHEAD = 64;
const LEAP = 10;
/** Where a key goes from a row and a tick. */
const WAYS: Record<string, (row: number, at: number) => [row: number, at: number]> = {
  ArrowDown: (row, at) => [row + 1, at],
  ArrowUp: (row, at) => [row - 1, at],
  ArrowRight: (row, at) => [row, at + 1],
  ArrowLeft: (row, at) => [row, at - 1],
  PageDown: (row, at) => [row + LEAP, at],
  PageUp: (row, at) => [row - LEAP, at],
  Home: (row) => [row, 0],
  End: (row) => [row, Infinity],
};
/** So many places from one on, and another one that is there even when it is out of sight. */
const near = (from: number, many: number, end: number, other: number) =>
  [...new Set([...Array.from({ length: Math.min(many, end - from) }, (_, i) => from + i), ...(other < 0 ? [] : [other])])].sort((a, b) => a - b);
const within = (value: number, end: number) => Math.max(0, Math.min(end - 1, value));

/** How wide a tick has to be, in pixels, for a wave alone and around a number, and the letters that the names have room for. */
const NARROW = 34;
const BESIDE = 14;
const LETTERS = 14;

/** How wide the names are, and each tick beside them. */
function sizesOf(grid: HTMLElement, ticks: number) {
  const side = grid.querySelector<HTMLElement>('[role="columnheader"]')!.offsetWidth;
  return { side, wide: (grid.scrollWidth - side) / ticks };
}

/** What every register, input and output was at every tick. Any of it can be asked for its reasons. */
export default function Waves({ rows, run, tick, asked, story, onTick, onAsk }: WavesProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [from, setFrom] = useState(0);
  const [early, setEarly] = useState(0);
  /** Whether the keyboard has chosen a cell that is yet to be drawn. */
  const comingRef = useRef(false);
  const length = run.history.length;
  const widest = Math.max(3, ...[...new Set(rows.map(({ bits }) => bits.length))].map((width) => spell((1n << BigInt(width)) - 1n, width).length));
  const chosen = asked ? rowOf(rows, asked) : -1;
  const first = Math.min(from, Math.max(0, rows.length - READY));
  // The chosen row is there even when it is out of sight, or the keyboard would lose its place.
  const drawn = near(first, READY, rows.length, chosen);
  const start = Math.min(early, Math.max(0, length - AHEAD));
  const ticks = near(start, AHEAD, length, asked?.tick ?? -1);

  // As many whole ticks as there is room for, so that none is cut through the middle of a number.
  useEffect(() => {
    const grid = gridRef.current!;
    const measure = new ResizeObserver(() => {
      const names = grid.querySelector<HTMLElement>('[role="columnheader"]')!.offsetWidth;
      const room = grid.clientWidth - names;
      const least = Math.max(NARROW, (widest * names) / LETTERS + BESIDE);
      grid.style.setProperty('--cell', `${room / Math.max(1, Math.floor(room / least))}px`);
    });
    measure.observe(grid);
    return () => measure.disconnect();
  }, [widest]);
  // What is looked at stays in sight, whatever the size of the page.
  useEffect(() => {
    const grid = gridRef.current!;
    const { side, wide } = sizesOf(grid, length);
    grid.scrollLeft = Math.max(side + (tick + 1) * wide - grid.clientWidth, Math.min(tick * wide, grid.scrollLeft));
  }, [tick, length]);
  useEffect(() => {
    const grid = gridRef.current!;
    if (chosen >= 0) grid.scrollTop = Math.max(TOP + (chosen + 1) * HIGH - grid.clientHeight, Math.min(chosen * HIGH, grid.scrollTop));
    if (comingRef.current) grid.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
    comingRef.current = false;
  }, [chosen, asked]);

  const move = (event: React.KeyboardEvent, row: number, at: number) => {
    if (!WAYS[event.key]) return;
    event.preventDefault();
    const way = WAYS[event.key](row, at);
    const { name, bits } = rows[within(way[0], rows.length)];
    comingRef.current = true;
    onAsk({ name, tick: within(way[1], length), wires: bits });
  };

  return (
    <div
      className="waves"
      role="grid"
      aria-label="Every tick, from left to right"
      aria-rowcount={rows.length + 1}
      aria-colcount={length + 1}
      ref={gridRef}
      // In steps, so that a scroll does not draw anew with every row and tick.
      onScroll={({ currentTarget }) => {
        currentTarget.toggleAttribute('data-scrolled', currentTarget.scrollLeft > 0);
        setFrom(Math.max(0, 2 * Math.floor(currentTarget.scrollTop / HIGH / 2) - 4));
        setEarly(Math.max(0, 8 * Math.floor(currentTarget.scrollLeft / sizesOf(currentTarget, length).wide / 8) - 16));
      }}
      style={{ '--ticks': length } as React.CSSProperties}
    >
      <div role="row" className="waves__row waves__row--ticks">
        <span role="columnheader">Tick</span>
        {ticks.map((at) => (
          <span role="columnheader" key={at} aria-colindex={at + 2} style={{ gridColumn: at + 2 }} data-out={at >= run.kept || undefined}>
            <button type="button" tabIndex={-1} aria-current={at === tick || undefined} onClick={() => onTick(at)}>{at + 1}</button>
          </span>
        ))}
      </div>
      {drawn.map((row, place) => {
        const { name, kind, bits } = rows[row];
        return (
          <Fragment key={row}>
            <div style={{ height: (row - (drawn[place - 1] ?? -1) - 1) * HIGH }} />
            <div role="row" aria-rowindex={row + 2} className={`waves__row is-${kind}`}>
              <span role="rowheader" title={`${name}, ${kind}`}>{name}</span>
              {ticks.map((at) => {
                const value = run.number(at, bits);
                const single = bits.length === 1;
                const lit = bits.some((bit) => story?.[at]?.has(bit >> 1));
                const here = chosen === row && asked!.tick === at;
                return (
                  <button
                    type="button"
                    role="gridcell"
                    key={at}
                    aria-colindex={at + 2}
                    style={{ gridColumn: at + 2 }}
                    tabIndex={here || (chosen < 0 && place === 0 && at === 0) ? 0 : -1}
                    aria-selected={here}
                    aria-label={`${name} at tick ${at + 1}: ${spell(value, bits.length)}${lit && !here ? ', one of the reasons' : ''}${at >= run.kept ? ', against what is assumed' : ''}`}
                    className={single ? `is-bit ${value ? 'is-high' : 'is-low'}` : 'is-word'}
                    data-changed={(at > 0 && value !== run.number(at - 1, bits)) || undefined}
                    data-lit={lit || undefined}
                    data-now={at === tick || undefined}
                    data-out={at >= run.kept || undefined}
                    onClick={() => onAsk({ name, tick: at, wires: bits })}
                    onKeyDown={(event) => move(event, row, at)}
                  >
                    {!single && spell(value, bits.length)}
                  </button>
                );
              })}
            </div>
          </Fragment>
        );
      })}
      <div style={{ height: (rows.length - (drawn.at(-1) ?? -1) - 1) * HIGH }} />
    </div>
  );
}
