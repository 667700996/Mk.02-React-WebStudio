'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { many } from '@/ground/plural';
import Icon from '@/components/Icon';
import { fuzzyMatch } from '@/lib/fuzzy';
import type { FoundName, SourceMapData } from '@/lib/sourceAtlas';

/** Free space around the outermost dots, for the largest of them and for the ring of the one that is chosen. */
const MARGIN = 12;
const radiusOf = (lines: number) => 1.4 + Math.sqrt(lines) / 5.2;
/** So many modules and names are shown for what was typed. */
const LISTED = 6;

type Dot = SourceMapData['modules'][number];

/** A line leaves a module downwards and arrives from above. One that runs back, because two types need each other, makes a turn. */
function lineFrom(a: Dot, b: Dot): string {
  const bend = Math.round(Math.max(b.y - a.y, 24) / 2);
  return `M${a.x} ${a.y}C${a.x} ${a.y + bend} ${b.x} ${b.y - bend} ${b.x} ${b.y}`;
}

/** The nearest dot in the direction of an arrow key. What lies aside counts as further away. */
function nextDot(dots: readonly Dot[], from: number, [dx, dy]: readonly [number, number]): number {
  let [best, least] = [from, Infinity];
  dots.forEach((dot, i) => {
    const [x, y] = [dot.x - dots[from].x, dot.y - dots[from].y];
    const along = x * dx + y * dy;
    const cost = along + 3 * Math.abs(x * dy + y * dx);
    if (along > 0 && cost < least) [best, least] = [i, cost];
  });
  return best;
}

const ARROWS: Record<string, readonly [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/** Whether a click came from a finger, which cannot point without pressing. So a tap only points, and the card has the link. */
const isFinger = (detail: number) => detail > 0 && matchMedia('(hover: none)').matches;

/** Best first. What has the letters only here and there is left out as soon as something has them in one piece. */
function search<T>(query: string, all: readonly T[], textOf: (one: T) => string, limit = Infinity): T[] {
  const found = all.flatMap((one) => {
    const match = fuzzyMatch(query, textOf(one));
    // Scattered letters fit nearly everything that is long enough.
    return match && match.score > query.length * 4 ? [{ one, score: match.score - textOf(one).length / 50 }] : [];
  });
  const whole = found.filter(({ one }) => textOf(one).toLowerCase().includes(query.toLowerCase()));
  return (whole.length ? whole : found).sort((a, b) => b.score - a.score).slice(0, limit).map(({ one }) => one);
}

/** All modules of the site as dots, and a field that finds one of them or a name inside. */
export default function SourceMap({ map }: { map: SourceMapData }) {
  const { modules, arcs, systems } = map;
  const router = useRouter();
  const [pointed, setPointed] = useState<number | null>(null);
  /** The one dot that the Tab key reaches. */
  const [stop, setStop] = useState(0);
  const [query, setQuery] = useState('');
  const [names, setNames] = useState<FoundName[] | null>(null);
  /** Whether what is said about a dot would cover it, and so has to stand on the other side. */
  const [isAside, setAside] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const dots = useRef(new Map<number, HTMLAnchorElement>());
  /** Where a finger came down on the map. */
  const finger = useRef({ x: 0, y: 0 });

  const all = useMemo(() => {
    let text = '';
    for (let i = 0; i < arcs.length; i += 2) text += lineFrom(modules[arcs[i]], modules[arcs[i + 1]]);
    return text;
  }, [modules, arcs]);

  const near = useMemo(() => {
    if (pointed === null) return null;
    const [needs, needed] = [new Set<number>(), new Set<number>()];
    for (let i = 0; i < arcs.length; i += 2) {
      if (arcs[i + 1] === pointed) needs.add(arcs[i]);
      if (arcs[i] === pointed) needed.add(arcs[i + 1]);
    }
    const lines = (set: Set<number>, down: boolean) => [...set].map((i) => (down ? lineFrom(modules[pointed], modules[i]) : lineFrom(modules[i], modules[pointed]))).join('');
    return { needs, needed, up: lines(needs, false), down: lines(needed, true) };
  }, [pointed, modules, arcs]);

  const asked = query.trim();
  const found = useMemo(() => {
    if (!asked) return null;
    return {
      modules: [...new Set([
        ...search(asked, modules.map((_, i) => i), (i) => `${modules[i].title} ${modules[i].path}`),
        // What a file says of itself comes after what it is called.
        ...modules.flatMap(({ summary }, i) => (summary.toLowerCase().includes(asked.toLowerCase()) ? [i] : [])),
      ])],
      names: search(asked, names ?? [], ([name]) => name, LISTED),
    };
  }, [asked, modules, names]);
  const pathOf = useMemo(() => new Map(modules.map(({ slug, path }) => [slug, path.replace('src/', '')])), [modules]);
  const first = found?.modules.length ? `/source/${modules[found.modules[0]].slug}` : found?.names.length ? `/source/${found.names[0][1]}#L${found.names[0][2]}` : null;
  const isFound = useMemo(() => found && new Set(found.modules), [found]);

  /** The names are some tens of kilobytes, so they come when somebody begins to search. */
  const wantNames = () => {
    if (!names) fetch('/source/names.json').then((answer) => answer.json()).then(setNames, () => {});
  };
  useEffect(() => {
    if (pointed !== null) setStop(pointed);
  }, [pointed]);
  useLayoutEffect(() => {
    if (pointed === null) return setAside(false);
    const [dot, room] = [dots.current.get(pointed)!, card.current!].map((each) => each.getBoundingClientRect());
    const isLeft = dot.x < room.right + MARGIN && dot.x > room.left - MARGIN;
    if (isLeft && dot.bottom > room.top - MARGIN && dot.y < room.bottom + MARGIN) setAside((is) => !is);
  }, [pointed]);

  // Who comes back from a page finds what was asked before.
  useEffect(() => {
    const before = new URLSearchParams(location.search).get('find');
    if (!before) return;
    wantNames();
    setQuery(before);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page is opened
  }, []);
  const keepQuery = () => history.replaceState(history.state, '', `${location.pathname}${asked ? `?find=${encodeURIComponent(asked)}` : ''}`);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') return setPointed(null);
    let arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    // On a narrow screen the map lies on its side.
    const svg = event.currentTarget.getBoundingClientRect();
    if (svg.height > svg.width) arrow = [arrow[1], arrow[0]];
    dots.current.get(nextDot(modules, pointed ?? stop, arrow))?.focus();
  };

  /** The dots are smaller than a finger, so it gets the nearest one. */
  const pointNear = (x: number, y: number) => {
    let [best, least] = [0, Infinity];
    for (const [i, dot] of dots.current) {
      const box = dot.getBoundingClientRect();
      const away = Math.hypot(x - box.x - box.width / 2, y - box.y - box.height / 2);
      if (away < least) [best, least] = [i, away];
    }
    setPointed(best);
  };
  const onPointerMove = ({ pointerType, clientX: x, clientY: y }: PointerEvent) => {
    if (pointerType === 'touch' && Math.abs(x - finger.current.x) > Math.abs(y - finger.current.y) + 4) pointNear(x, y);
  };

  const shown = pointed === null ? null : modules[pointed];
  const size = { width: map.width + 2 * MARGIN, height: map.height + 2 * MARGIN };

  return (
    <div className="source-map" style={{ '--across': size.width, '--down': size.height } as React.CSSProperties}>
      <div className="source-search">
        <label className="visually-hidden" htmlFor="source-search">Find a module or a name</label>
        <Icon name="search" />
        <input
          id="source-search" type="search" value={query} placeholder="Find a module, or a name that it exports" autoComplete="off" spellCheck={false}
          onFocus={() => { wantNames(); setPointed(null); }} onChange={(event) => { wantNames(); setPointed(null); setQuery(event.target.value); }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setQuery('');
            if (event.key !== 'Enter' || !first) return;
            keepQuery();
            router.push(first);
          }}
        />
        {found && (
          <div className="source-search__found">
            <Results title={found.modules.length > LISTED ? `Modules, ${LISTED} of ${found.modules.length}` : 'Modules'}>
              {found.modules.slice(0, LISTED).map((i) => <Link key={i} href={`/source/${modules[i].slug}`} prefetch={false} onClick={keepQuery}>{modules[i].title} <code className="t-meta">{modules[i].path.replace('src/', '')}</code></Link>)}
            </Results>
            <Results title="Names in the code">
              {found.names.map(([name, slug, line]) => <Link key={`${slug} ${line} ${name}`} href={`/source/${slug}#L${line}`} prefetch={false} onClick={keepQuery}><code>{name}</code> <code className="t-meta">{pathOf.get(slug)}:{line}</code></Link>)}
            </Results>
          </div>
        )}
        <p className="visually-hidden" role="status">{found && `${many(found.modules.length, 'module')} and ${many(found.names.length, 'name')} found`}</p>
      </div>

      <div className="source-map__plan">
        <div className="source-map__systems t-meta" aria-hidden="true">
          {systems.map(({ name, at }) => <span key={name} style={{ '--at': (at + MARGIN) / size.width } as React.CSSProperties}>{name}</span>)}
        </div>
        <div className="source-map__frame">
          <svg
            viewBox={`${-MARGIN} ${-MARGIN} ${size.width} ${size.height}`} role="group" aria-label={`${modules.length} modules, each after everything it needs. The arrow keys go from one to the next.`}
            className={shown ? 'is-pointed' : isFound ? 'is-searched' : undefined} onKeyDown={onKeyDown}
            onPointerLeave={({ pointerType }) => pointerType === 'mouse' && setPointed(null)}
            onPointerDown={({ clientX: x, clientY: y }) => (finger.current = { x, y })} onPointerMove={onPointerMove}
            onClick={({ clientX, clientY, detail }) => isFinger(detail) && pointNear(clientX, clientY)}
          >
            <path className="source-map__all" d={all} />
            {near && <path className="source-map__needed" d={near.down} />}
            {near && <path className="source-map__needs" d={near.up} />}
            {modules.map((each, i) => (
              <a
                key={each.slug} ref={(node) => void (node ? dots.current.set(i, node) : dots.current.delete(i))} href={`/source/${each.slug}`} tabIndex={i === stop ? 0 : -1} aria-label={each.title}
                className={i === pointed ? 'is-chosen' : near?.needs.has(i) ? 'is-needed' : near?.needed.has(i) ? 'is-needing' : isFound?.has(i) ? 'is-found' : undefined}
                onPointerEnter={(event) => event.pointerType === 'mouse' && setPointed(i)} onFocus={() => setPointed(i)}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                  event.preventDefault();
                  if (!isFinger(event.detail)) router.push(`/source/${each.slug}`);
                }}
              >
                <circle className="source-map__reach" cx={each.x} cy={each.y} r="6.5" />
                <circle cx={each.x} cy={each.y} r={radiusOf(each.lines).toFixed(1)} />
              </a>
            ))}
          </svg>
        </div>
        {shown && near && (
          <div className="source-map__card">
            <div ref={card} className={isAside ? 'is-aside' : undefined}>
              <p>
                <a href={`/source/${shown.slug}`} className="t-h3">{shown.title}</a> <code className="t-meta">{shown.path}</code>
                {shown.summary && <span>{shown.summary}</span>}
              </p>
              <p className="t-meta">{many(shown.lines, 'line')}<br /><i className="is-needed" /> Needs {near.needs.size}<br /><i className="is-needing" /> Needed by {near.needed.size}</p>
            </div>
          </div>
        )}
      </div>

      <p className={`source-map__told${shown ? ' is-covered' : ''}`}>
        Every dot is a file, and every line an import. What a file needs comes before it, unless two need each other. So the first ones stand on
        nothing, and whoever reads in this order meets nothing unknown.
      </p>
    </div>
  );
}

function Results({ title, children }: { title: string; children: React.ReactNode[] }) {
  return (
    <div>
      <p className="t-meta">{title}</p>
      {children.length ? <ul>{children.map((each, i) => <li key={i}>{each}</li>)}</ul> : <p className="t-mute">None.</p>}
    </div>
  );
}
