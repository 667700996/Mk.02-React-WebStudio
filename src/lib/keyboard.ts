/**
 * True when a keystroke belongs to something other than the page: a text field, an open dialog,
 * a composite widget that owns its arrow keys, or a handler that already consumed it.
 */
export function isTypingContext(event: KeyboardEvent) {
  if (event.defaultPrevented) return true;
  const target = event.target as HTMLElement | null;
  if (!target) return false;
  return (
    target.isContentEditable ||
    /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) ||
    Boolean(target.closest('dialog[open], [role="radiogroup"], [role="listbox"], [role="slider"]'))
  );
}

export const hasModifier = (event: KeyboardEvent) => event.metaKey || event.ctrlKey || event.altKey;

/**
 * Matches a letter shortcut by character, falling back to the physical key when the active
 * layout produces non-Latin characters (e.g. Korean, where G types ㅎ).
 */
export function isLetterKey(event: Pick<KeyboardEvent, 'key' | 'code'>, letter: string) {
  if (/^[a-z]$/i.test(event.key)) return event.key.toLowerCase() === letter;
  return /^[^\u0000-\u024f]$/.test(event.key) && event.code === `Key${letter.toUpperCase()}`;
}
