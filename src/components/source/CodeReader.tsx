'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { many } from '@/ground/plural';
import type { NameOnPage } from '@/lib/sourceAtlas';
import { watching } from './watching';

/** How long the pointer has to rest on a name, in ms. Who only crosses the code wants no answers. */
const REST = 140;
/** The widest that the answer gets, and its distance from the name. */
const WIDTH = 420;
const AWAY = 6;

type Held = { name: HTMLElement; number: number; x: number; y: number; isAbove: boolean; /** What it has come to, if a test is being watched. */ now: string | null };

const nameAt = (target: EventTarget | null) => (target as HTMLElement | null)?.closest<HTMLElement>('[data-n]') ?? null;

/**
 * Makes the names in the code around it tell what they are. The code is plain HTML, and there are thousands of names, so one listener for
 * all of them is enough. With the keyboard each piece of code is one stop, and the arrow keys go from name to name.
 */
export default function CodeReader({ slug, children }: { slug: string; children: ReactNode }) {
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const asked = useRef<Promise<NameOnPage[]> | null>(null);
  const [names, setNames] = useState<NameOnPage[] | null>(null);
  const [held, setHeld] = useState<Held | null>(null);

  const number = held?.number;
  useEffect(() => {
    if (number === undefined) return;
    const same = root.current!.querySelectorAll(`[data-n="${number}"]`);
    same.forEach((each) => each.classList.add('is-held'));
    return () => same.forEach((each) => each.classList.remove('is-held'));
  }, [number]);
  useEffect(() => () => clearTimeout(timer.current), []);

  // A line that the address names is marked here, because the browser does so only when it loads a page itself.
  useEffect(() => {
    let sought: Element | null = null;
    const seek = () => {
      sought?.classList.remove('is-sought');
      sought = root.current!.querySelector(`[id="${CSS.escape(location.hash.slice(1))}"]`);
      sought?.classList.add('is-sought');
    };
    seek();
    addEventListener('hashchange', seek);
    return () => removeEventListener('hashchange', seek);
  }, []);

  const isHeld = held !== null;
  useEffect(() => {
    if (!isHeld) return;
    const onEscape = (event: globalThis.KeyboardEvent) => event.key === 'Escape' && setHeld(null);
    addEventListener('keydown', onEscape);
    return () => removeEventListener('keydown', onEscape);
  }, [isHeld]);

  function ask(): Promise<NameOnPage[]> {
    asked.current ??= fetch(`/source/${slug}/names.json`).then((answer) => answer.json());
    return asked.current;
  }

  /** To the definition, which may stand further up or down on this page. */
  function follow(name: HTMLElement) {
    const href = name.getAttribute('href');
    if (href) router.push(href);
    else if (!name.classList.contains('d')) ask().then((all) => (location.hash = `L${all[Number(name.dataset.n)].line}`), () => {});
  }

  /** Asks the run beside the code, if there is one, about this name. */
  function valueOf(name: HTMLElement): Promise<string | null> {
    const row = name.closest('.line');
    if (!row || !watching.ask) return Promise.resolve(null);
    const before = document.createRange();
    before.setStart(row, 0);
    before.setEndAfter(name);
    const to = before.toString().length;
    return watching.ask(Number(row.id.slice(1)), to - name.textContent!.length, to);
  }

  function hold(name: HTMLElement) {
    void valueOf(name).then((now) => now && setHeld((old) => (old?.name === name ? { ...old, now } : old)));
    ask().then(setNames, () => (asked.current = null));
    const box = name.getBoundingClientRect();
    const around = root.current!.getBoundingClientRect();
    const isAbove = box.bottom > innerHeight * 0.62;
    setHeld({
      name,
      number: Number(name.dataset.n),
      x: Math.max(0, Math.min(box.left - around.left, around.width - Math.min(WIDTH, around.width))),
      y: (isAbove ? box.top - AWAY : box.bottom + AWAY) - around.top,
      isAbove,
      now: null,
    });
  }

  const later = (run: () => void, after: number) => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(run, after);
  };

  const onPointerOver = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    const name = nameAt(event.target);
    if (name) later(() => hold(name), held ? REST / 2 : REST);
    else if ((event.target as HTMLElement).closest('.name-card')) clearTimeout(timer.current);
    // The way from a name to what is told about it leads over other things.
    else if (held) later(() => setHeld(null), 2 * REST);
  };

  const onClick = (event: MouseEvent) => {
    const name = nameAt(event.target);
    if (!name) {
      if (!(event.target as HTMLElement).closest('.name-card')) setHeld(null);
      return;
    }
    if (name.matches('[href]') && (event.metaKey || event.ctrlKey || event.shiftKey)) return;
    event.preventDefault();
    hold(name);
    // A finger cannot point without pressing, so what it gets is the card, and the way is in there.
    if (matchMedia('(hover: hover)').matches || event.detail === 0) follow(name);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const block = (event.target as HTMLElement).closest('.literate__section');
    if (!block) return;
    if (event.key === 'Enter' && nameAt(event.target)?.matches(':not([href])')) return follow(event.target as HTMLElement);
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step || event.metaKey || event.altKey || event.ctrlKey) return;
    event.preventDefault();
    const all = [...block.querySelectorAll<HTMLElement>('[data-n]')];
    const at = all.indexOf(event.target as HTMLElement);
    const next = all[at < 0 ? (step > 0 ? 0 : all.length - 1) : at + step];
    if (!next) return;
    next.tabIndex = -1;
    next.focus();
    hold(next);
  };

  const told = held && names?.[held.number];
  return (
    <div ref={root} className="code-reader" onPointerOver={onPointerOver} onPointerLeave={(event) => event.pointerType === 'mouse' && later(() => setHeld(null), REST)} onClick={onClick} onKeyDown={onKeyDown}>
      {children}
      <div aria-live="polite">
        {held && told && (
          <div className={`name-card${held.isAbove ? ' is-above' : ''}`} style={{ left: held.x, top: held.y, '--widest': `${WIDTH}px` } as CSSProperties}>
            {told.text && <code className="name-card__text">{told.text}</code>}
            {held.now && <p className="name-card__now"><samp>{held.now}</samp> at this moment</p>}
            {told.words && <p>{told.words}</p>}
            <p className="t-meta">
              {told.from ? <a href={told.from.href}>{told.from.title}{told.line > 1 && `, line ${told.line}`}</a> : <a href={`#L${told.line}`}>Line {told.line}</a>}
              <br />
              {told.uses ? `Used ${many(told.uses, 'time')}` : 'Used nowhere else'}
              {told.places.length > 0 && ', also in:'}
            </p>
            {told.places.length > 0 && (
              <ul className="t-meta">
                {told.places.map(({ title, href, lines }) => <li key={href}><a href={href}>{title}</a> {lines.length > 3 ? many(lines.length, 'line') : lines.join(', ')}</li>)}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
