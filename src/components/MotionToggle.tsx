'use client';

import Icon from '@/components/Icon';
import { motionPaused, useMotionPaused } from '@/lib/motion';

/** Stops and starts everything that moves by itself. Hidden where nothing does: without JavaScript, or under reduced motion. */
export default function MotionToggle() {
  const paused = useMotionPaused();
  return (
    <button type="button" className="motion-toggle" onClick={() => motionPaused.set(!paused)}>
      <Icon name={paused ? 'play' : 'pause'} />
      {paused ? 'Play motion' : 'Pause motion'}
    </button>
  );
}
