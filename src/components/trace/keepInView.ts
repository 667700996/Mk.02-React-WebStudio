import { useEffect, useRef, type RefObject } from 'react';

/**
 * Some buttons go once they have done their work, or are switched off. Whoever pressed one with a key would then stand nowhere, so they
 * are taken to the picture, which listens to keys too.
 */
export function useFocusKept(stageRef: RefObject<HTMLElement | null>) {
  const heldRef = useRef<Element | null>(null);
  useEffect(() => {
    const root = stageRef.current!.parentElement!.parentElement!;
    const hold = (event: FocusEvent) => void (heldRef.current = event.target as Element);
    // An element that is taken away may lose the focus first. Only one that is left behind is let go.
    const leave = () => setTimeout(() => { if (heldRef.current?.isConnected && !heldRef.current.contains(document.activeElement) && !heldRef.current.matches(':disabled')) heldRef.current = null; });
    root.addEventListener('focusin', hold);
    root.addEventListener('focusout', leave);
    return () => {
      root.removeEventListener('focusin', hold);
      root.removeEventListener('focusout', leave);
    };
  }, [stageRef]);
  useEffect(() => {
    const held = heldRef.current;
    if (!held || (held.isConnected && !held.matches(':disabled'))) return;
    heldRef.current = null;
    if (document.activeElement === held || document.activeElement === document.body) stageRef.current?.focus({ preventScroll: true });
  });
}

/** On a narrow page the picture stands above the code, where a number chosen in the code would change it unseen. */
export function bringIntoView(stage: HTMLElement, code: HTMLElement | null) {
  const { top, bottom, height } = stage.getBoundingClientRect();
  if (code && bottom <= code.getBoundingClientRect().top && bottom - Math.max(top, 64) < height / 2) stage.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
