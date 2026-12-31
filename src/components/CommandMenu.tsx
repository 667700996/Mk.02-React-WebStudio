'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type Commands from '@/components/Commands';
import Icon from '@/components/Icon';
import { hasModifier, isLetterKey, isTypingContext } from '@/lib/keyboard';
import { singleKeysOff } from '@/lib/shortcuts';
import { useFetched } from '@/lib/useFetched';

const OPEN_EVENT = 'command-menu:open';

export function openCommandMenu() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export type CommandMenuProps = {
  posts: Array<{ id: string; title: string; category?: string }>;
};

/** The search field, there at once on any page. What it searches comes when it is first opened. */
export default function CommandMenu({ posts }: CommandMenuProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const keys = useRef<((event: React.KeyboardEvent<HTMLInputElement>) => void) | null>(null);
  const [query, setQuery] = useState('');
  const [openings, setOpenings] = useState(0);
  /** The line that Enter would run, and how many there are. */
  const [found, setFound] = useState<{ active?: string; count: number } | null>(null);
  /** Enter was pressed before there was a list. It counts, unless something else is typed. */
  const eager = useRef(false);
  const listId = useId();
  const [Found, failed] = useFetched<typeof Commands>(openings, () => import('@/components/Commands'));

  const close = useCallback(() => dialogRef.current?.close(), []);

  useEffect(() => {
    const open = () => {
      const dialog = dialogRef.current;
      if (!dialog || dialog.open) return;
      setOpenings((count) => count + 1);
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

  return (
    <dialog
      ref={dialogRef}
      className="cmd"
      aria-label="Search and commands"
      onClose={() => {
        setQuery('');
        setFound(null);
        eager.current = false;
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
          aria-activedescendant={found?.active}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          placeholder={posts.length ? 'Search work, insights, or actions…' : 'Search work, source, or actions…'}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            eager.current = false;
          }}
          onKeyDown={(event) => {
            // Enter and arrows belong to the IME while it is composing (Korean, Japanese, Chinese input).
            if (event.nativeEvent.isComposing) return;
            if (Found) keys.current?.(event);
            else if (event.key === 'Enter') eager.current = query.trim() !== '';
          }}
        />
        <kbd>esc</kbd>
      </div>

      <div id={listId} role="listbox" aria-label="Results" aria-busy={!Found && !failed} className="cmd__list" hidden={!found?.count}>
        {Found && <Found key={openings} posts={posts} listId={listId} query={query} keys={keys} eager={eager} onFound={setFound} onDone={close} />}
      </div>
      <p className="cmd__empty" role="status">
        {failed ? 'The list could not be loaded. Close this and try again.' : !found ? 'Fetching the list…' : !found.count && `No results for “${query}”`}
      </p>

      <div className="cmd__foot t-meta" aria-hidden="true">
        <span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
        <span><kbd>↵</kbd> Open</span>
        <span><kbd>/</kbd> Search anywhere</span>
      </div>
    </dialog>
  );
}
