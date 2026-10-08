'use client';

import { useEffect } from 'react';
import { useTransitionNavigate } from '@/components/ViewTransitions';
import { hasModifier, isTypingContext } from '@/lib/keyboard';

/** ← / → step through case studies, with the same shared-element transition as a click. */
export default function CaseKeyboard({ previous, next }: { previous: string; next: string }) {
  const navigate = useTransitionNavigate();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (hasModifier(event) || isTypingContext(event)) return;
      if (event.key === 'ArrowRight') navigate(next);
      else if (event.key === 'ArrowLeft') navigate(previous);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate, next, previous]);

  return null;
}
