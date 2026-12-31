'use client';

import { useEffect } from 'react';
import type PerformanceHud from '@/components/PerformanceHud';
import { toast } from '@/components/Toaster';
import { hasModifier, isLetterKey, isTypingContext } from '@/lib/keyboard';
import { toggleOverlay, useOverlays } from '@/lib/overlays';
import { singleKeysOff } from '@/lib/shortcuts';
import { useFetched } from '@/lib/useFetched';

function GridOverlay() {
  return (
    <div className="grid-overlay" aria-hidden="true">
      <div className="container grid">
        {Array.from({ length: 12 }, (_, index) => (
          <span key={index}>
            <i>{index + 1}</i>
          </span>
        ))}
      </div>
      <p className="grid-overlay__legend">12 col · fluid gutter · 8pt rhythm — G or Search to hide</p>
    </div>
  );
}

/** Opt-in instruments: G toggles the layout grid, P the live performance monitor. */
export default function DevOverlays() {
  const overlays = useOverlays();
  const [Hud, failed] = useFetched<typeof PerformanceHud>(Number(overlays.hud), () => import('@/components/PerformanceHud'));

  useEffect(() => {
    if (!failed) return;
    toggleOverlay('hud', false);
    toast('The performance monitor could not be loaded');
  }, [failed]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (singleKeysOff.get() || hasModifier(event) || isTypingContext(event)) return;
      if (isLetterKey(event, 'g')) toggleOverlay('grid');
      else if (isLetterKey(event, 'p')) toggleOverlay('hud');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      {overlays.grid && <GridOverlay />}
      {overlays.hud && Hud && <Hud />}
      <p className="visually-hidden" role="status">
        {overlays.grid ? 'Grid overlay on. ' : ''}
        {overlays.hud && Hud ? 'Performance monitor on.' : ''}
      </p>
    </>
  );
}
