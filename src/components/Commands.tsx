'use client';

import { useRouter } from 'next/navigation';
import { Fragment, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { CommandMenuProps } from '@/components/CommandMenu';
import Icon, { type IconName } from '@/components/Icon';
import { toast } from '@/components/Toaster';
import { fuzzyMatch } from '@/lib/fuzzy';
import { motionPaused, useMotionPaused } from '@/lib/motion';
import { toggleOverlay } from '@/lib/overlays';
import { portfolioProjects } from '@/lib/portfolioProjects';
import { singleKeysOff, useSingleKeysOff } from '@/lib/shortcuts';
import { siteConfig } from '@/lib/siteConfig';
import { sourceModules } from '@/lib/sourceIndex';
import { setTheme } from '@/lib/theme';

type Command = {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: IconName;
  keywords?: string;
  run: () => void;
};

/** A page comes before the source files that share its words. */
const PAGE_FIRST = 20;

function Highlight({ text, indices }: { text: string; indices: number[] }) {
  if (!indices.length) return <>{text}</>;
  const set = new Set(indices);
  return (
    <>
      {Array.from(text).map((char, index) =>
        set.has(index) ? <mark key={index}>{char}</mark> : <Fragment key={index}>{char}</Fragment>,
      )}
    </>
  );
}

type Props = CommandMenuProps & {
  listId: string;
  query: string;
  /** The search field keeps the focus, so its keys come in here, and the chosen line's id goes back. */
  keys: React.RefObject<((event: KeyboardEvent<HTMLInputElement>) => void) | null>;
  /** Enter was pressed before the list was there. */
  eager: React.RefObject<boolean>;
  onFound: (found: { active?: string; count: number }) => void;
  onDone: () => void;
};

/** What the command menu finds. It names every module of the source, so it is fetched when the menu first opens. */
export default function Commands({ posts, listId, query, keys, eager, onFound, onDone }: Props) {
  const router = useRouter();
  const listRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const paused = useMotionPaused();
  const keysOff = useSingleKeysOff();

  const commands = useMemo<Command[]>(() => {
    const go = (href: string) => () => router.push(href);

    return [
      { id: 'home', group: 'Navigate', label: 'Index', icon: 'arrow-right', hint: '/', run: go('/') },
      { id: 'work', group: 'Navigate', label: 'Selected work', icon: 'arrow-right', run: go('/#work') },
      { id: 'practice', group: 'Navigate', label: 'Practice', icon: 'arrow-right', run: go('/#practice') },
      { id: 'system', group: 'Navigate', label: 'Engineering standard', icon: 'arrow-right', run: go('/#system') },
      { id: 'about', group: 'Navigate', label: 'About', icon: 'arrow-right', hint: '/about', run: go('/about') },
      ...(posts.length ? [{ id: 'blog', group: 'Navigate', label: 'Insights', icon: 'arrow-right', hint: '/blog', run: go('/blog') } satisfies Command] : []),
      { id: 'contact', group: 'Navigate', label: 'Contact', icon: 'arrow-right', hint: '/contact', run: go('/contact') },
      { id: 'trace', group: 'Navigate', label: 'Trace — debug the shader', icon: 'arrow-right', hint: '/trace', keywords: 'gpu webgpu webgl wgsl glsl debugger particle field wasm', run: go('/trace') },
      { id: 'shader', group: 'Navigate', label: 'Debug a shader — bring your own', icon: 'arrow-right', hint: '/shader', keywords: 'glsl shadertoy fragment debugger pixel loop webgl paste own code', run: go('/shader') },
      { id: 'colophon', group: 'Navigate', label: 'Colophon — how this site is built', icon: 'arrow-right', hint: '/colophon', keywords: 'design system tokens stack', run: go('/colophon') },
      ...portfolioProjects.map<Command>((project) => ({
        id: `work-${project.slug}`,
        group: 'Case studies',
        label: project.title,
        hint: project.type,
        icon: 'arrow-up-right',
        keywords: project.tags.join(' '),
        run: go(`/work/${project.slug}`),
      })),
      { id: 'source', group: 'Navigate', label: 'Source — read the code', icon: 'arrow-right', hint: '/source', keywords: 'code literate essay modules', run: go('/source') },
      ...sourceModules.map<Command>((entry) => ({
        id: `source-${entry.slug}`,
        group: 'Source',
        label: entry.title,
        hint: entry.path,
        icon: 'document',
        keywords: entry.topics.join(' '),
        run: go(`/source/${entry.slug}`),
      })),
      ...posts.map<Command>((post) => ({
        id: `post-${post.id}`,
        group: 'Insights',
        label: post.title,
        hint: post.category,
        icon: 'document',
        run: go(`/blog/${post.id}`),
      })),
      {
        id: 'copy-email',
        group: 'Actions',
        label: 'Copy email address',
        hint: siteConfig.email,
        icon: 'copy',
        run: () => {
          navigator.clipboard
            .writeText(siteConfig.email)
            .then(() => toast('Email copied'))
            .catch(() => toast('Copy unavailable — use the contact page'));
        },
      },
      { id: 'grid', group: 'Actions', label: 'Toggle layout grid', hint: 'G', icon: 'grid', keywords: 'overlay columns design', run: () => toggleOverlay('grid') },
      { id: 'hud', group: 'Actions', label: 'Toggle performance monitor', hint: 'P', icon: 'pulse', keywords: 'fps vitals lcp cls inp hud', run: () => toggleOverlay('hud') },
      {
        id: 'motion',
        group: 'Actions',
        label: paused ? 'Play motion' : 'Pause motion',
        icon: paused ? 'play' : 'pause',
        keywords: 'animation stop accessibility field',
        run: () => motionPaused.set(!paused),
      },
      {
        id: 'single-keys',
        group: 'Actions',
        label: keysOff ? 'Turn on single-key shortcuts' : 'Turn off single-key shortcuts',
        hint: '/ P G',
        icon: 'enter',
        keywords: 'keyboard accessibility speech',
        run: () => {
          singleKeysOff.set(!keysOff);
          toast(keysOff ? 'Single-key shortcuts on' : 'Single-key shortcuts off');
        },
      },
      { id: 'theme-light', group: 'Actions', label: 'Theme: Light', icon: 'sun', keywords: 'appearance mode', run: () => setTheme('light') },
      { id: 'theme-dark', group: 'Actions', label: 'Theme: Dark', icon: 'moon', keywords: 'appearance mode', run: () => setTheme('dark') },
      { id: 'theme-system', group: 'Actions', label: 'Theme: Match system', icon: 'monitor', keywords: 'appearance mode auto', run: () => setTheme('system') },
    ];
  }, [posts, router, paused, keysOff]);

  const results = useMemo(() => {
    if (!query.trim()) return commands.map((command) => ({ command, indices: [] as number[] }));

    return commands
      .map((command) => {
        const onLabel = fuzzyMatch(query, command.label);
        const onExtra = fuzzyMatch(query, `${command.hint ?? ''} ${command.keywords ?? ''} ${command.group}`);
        const score = Math.max(onLabel?.score ?? -Infinity, (onExtra?.score ?? -Infinity) - 20) + (command.group === 'Navigate' ? PAGE_FIRST : 0);
        return { command, indices: onLabel?.indices ?? [], score };
      })
      .filter((result) => result.score > -Infinity)
      .sort((a, b) => b.score - a.score);
  }, [commands, query]);

  // Group while preserving rank order inside each group.
  const groups = useMemo(() => {
    const map = new Map<string, Array<(typeof results)[number] & { index: number }>>();
    results.forEach((result, index) => {
      const bucket = map.get(result.command.group) ?? [];
      bucket.push({ ...result, index });
      map.set(result.command.group, bucket);
    });
    return Array.from(map, ([name, items]) => ({ name, items }));
  }, [results]);

  // Flattened visual order for keyboard navigation.
  const ordered = useMemo(() => groups.flatMap((group) => group.items), [groups]);

  useEffect(() => setActiveIndex(0), [query]);

  useEffect(() => {
    const element = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    element?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const execute = (command: Command) => {
    onDone();
    command.run();
  };

  keys.current = (event) => {
    const count = ordered.length;
    if (!count) return;

    const position = ordered.findIndex((item) => item.index === activeIndex);
    const move = (to: number) => {
      event.preventDefault();
      setActiveIndex(ordered[(to + count) % count].index);
    };

    if (event.key === 'ArrowDown') move(position + 1);
    else if (event.key === 'ArrowUp') move(position - 1);
    else if (event.key === 'Home' && event.altKey) move(0);
    else if (event.key === 'End' && event.altKey) move(count - 1);
    else if (event.key === 'Enter') {
      event.preventDefault();
      const selected = results[activeIndex];
      if (selected) execute(selected.command);
    }
  };

  const active = results[activeIndex]?.command.id;
  const count = ordered.length;
  useEffect(() => onFound({ active: active && `${listId}-${active}`, count }), [active, count, listId, onFound]);

  // Once, when the list has come.
  useEffect(() => {
    if (eager.current && results[0]) execute(results[0].command);
    eager.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={listRef}>
      {groups.map((group) => (
        <div key={group.name} role="group" aria-labelledby={`${listId}-${group.name}`} className="cmd__group">
          <div id={`${listId}-${group.name}`} className="cmd__group-label t-meta" role="presentation">
            {group.name}
          </div>
          {group.items.map(({ command, indices, index }) => (
            <div
              key={command.id}
              id={`${listId}-${command.id}`}
              role="option"
              aria-selected={index === activeIndex}
              data-index={index}
              className="cmd__item"
              onPointerMove={() => index !== activeIndex && setActiveIndex(index)}
              onClick={() => execute(command)}
            >
              <Icon name={command.icon} />
              <span className="cmd__item-label">
                <Highlight text={command.label} indices={indices} />
              </span>
              {command.hint && <span className="cmd__item-hint">{command.hint}</span>}
              <Icon name="enter" className="cmd__item-enter" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
