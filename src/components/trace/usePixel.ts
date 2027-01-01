import { useMemo, useState } from 'react';
import type { Field } from '@/components/trace/useSession';
import type { PixelEvent } from '@/lib/trace/picture';
import type { PixelReport, PixelStage } from '@/lib/trace/pixel';
import type { Session } from '@/lib/trace/session';

/** A pixel that was asked about, and the part of its making that is on show. */
type Asking = { report: PixelReport; gpu: Uint8Array | null; event: PixelEvent | null; stage: PixelStage };

/** The pixel that is asked how it came by its colour. `onTurn`: another shader is on show now. */
export function usePixel({ sessionRef, setPlaying }: Field, onTurn: () => void) {
  const [pixel, setPixel] = useState<Asking | null>(null);
  const { report, event, stage } = pixel ?? {};
  const trace = useMemo(() => (report && event && stage ? report.trace(event, stage) : null), [report, event, stage]);
  return {
    pixel, trace,
    /** Of the oldest frame that is kept, nobody knows what it came from. */
    forgotten: !!event && !trace,
    forget: () => setPixel(null),
    /** Asks about a pixel, or about none. Its history is of one moment, so the field stops there. */
    inspect(at: Parameters<Session['inspect']>[0]) {
      const session = sessionRef.current;
      if (!session) return;
      onTurn();
      if (at) {
        setPlaying(false);
        session.setRunning(false);
      }
      const found = session.inspect(at);
      if (!found) return void setPixel(null);
      const [first = null] = found.events.filter(({ particle }) => particle !== null).sort((a, b) => b.share - a.share);
      setPixel({ report: found, gpu: null, event: first, stage: 'fragment' });
      void found.gpu.then((gpu) => setPixel((now) => (now?.report === found ? { ...now, gpu } : now)));
      return found;
    },
    /** Looks at another of its events, or at another of the four shaders. */
    show(part: Pick<Asking, 'event'> | Pick<Asking, 'stage'>) {
      onTurn();
      setPixel((now) => now && { ...now, ...part });
    },
  };
}

export type Asked = ReturnType<typeof usePixel>;
