'use client';

import { useRouter } from 'next/navigation';
import { Fragment, KeyboardEvent, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Icon, { type IconName } from '@/components/Icon';
import { fuzzyMatch } from '@/lib/fuzzy';
import { hasModifier, isLetterKey, isTypingContext } from '@/lib/keyboard';
import { motionPaused, useMotionPaused } from '@/lib/motion';
import { portfolioProjects } from '@/lib/portfolioProjects';
import { singleKeysOff, useSingleKeysOff } from '@/lib/shortcuts';
import { siteConfig } from '@/lib/siteConfig';
import { sourceModules } from '@/lib/sourceIndex';
import { toggleOverlay } from '@/lib/overlays';
import { setTheme } from '@/lib/theme';
import { toast } from '@/components/Toaster';

const OPEN_EVENT = 'command-menu:open';

export function openCommandMenu() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

type Command = {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: IconName;
  keywords?: string;
  run: () => void;
};

type CommandMenuProps = {
  posts: Array<{ id: string; title: string; category?: string }>;
};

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

export default function CommandMenu({ posts }: CommandMenuProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const listId = useId();
  const paused = useMotionPaused();
  const keysOff = useSingleKeysOff();

  const close = useCallback(() => dialogRef.current?.close(), []);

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
        const score = Math.max(onLabel?.score ?? -Infinity, (onExtra?.score ?? -Infinity) - 20);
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
    const open = () => {
      const dialog = dialogRef.current;
      if (!dialog || dialog.open) return;
      dialog.showModal();
      inputRef.current?.focus();
    };

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && isLetterKey(event, 'k')) {
        event.preventDefault();
        if (dialogRef.current?.open) close();
        else open();
      } else if (event.key === '/' && !singleKeysOff.get() && !hasModifier(event) && !isTypingContext(event)) {
        event.preventDefault();
        open();
      }
    };

    window.addEventListener(OPEN_EVENT, open);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener(OPEN_EVENT, open);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [close]);

  useEffect(() => {
    const element = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    element?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const execute = (command: Command) => {
    close();
    command.run();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter and arrows belong to the IME while it is composing (Korean, Japanese, Chinese input).
    if (event.nativeEvent.isComposing) return;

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

  const activeId = results[activeIndex] ? `${listId}-${results[activeIndex].command.id}` : undefined;

  return (
    <dialog
      ref={dialogRef}
      className="cmd"
      aria-label="Search and commands"
      onClose={() => {
        setQuery('');
        setActiveIndex(0);
      }}
      onClick={(event) => event.target === dialogRef.current && close()}
    >
      <div className="cmd__search">
        <Icon name="search" />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          placeholder={posts.length ? 'Search work, insights, or actions…' : 'Search work, source, or actions…'}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <kbd>esc</kbd>
      </div>

      <div ref={listRef} id={listId} role="listbox" aria-label="Results" className="cmd__list">
        {groups.length === 0 ? (
          <p className="cmd__empty">
            No results for “{query}”
          </p>
        ) : (
          groups.map((group) => (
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
          ))
        )}
      </div>

      <div className="cmd__foot t-meta" aria-hidden="true">
        <span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
        <span><kbd>↵</kbd> Open</span>
        <span><kbd>/</kbd> Search anywhere</span>
      </div>
    </dialog>
  );
}
