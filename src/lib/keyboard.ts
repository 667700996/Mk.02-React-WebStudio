/** True when a keystroke belongs to a text field or an open dialog rather than to the page. */
export function isTypingContext(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null;
  if (!target) return false;
  return (
    target.isContentEditable ||
    /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) ||
    Boolean(target.closest('dialog[open]'))
  );
}

export const hasModifier = (event: KeyboardEvent) => event.metaKey || event.ctrlKey || event.altKey;
