import { useEffect, useRef, useState, type RefObject } from 'react';
import { useLatest } from '@/components/trace/useLatest';
import { REDUCED } from '@/components/trace/onStage';
import { parseColor } from '@/lib/color';
import type { FieldApi } from '@/lib/field/backend';
import type { FieldTheme } from '@/lib/field/protocol';
import { createRenderer } from '@/lib/field/select';
import { followTheme } from '@/lib/fieldTheme';
import { hasFlow } from '@/lib/linkedFlow';
import { motionPaused } from '@/lib/motion';
import type { Trace } from '@/lib/shader/interpret';
import type { Landing } from '@/lib/trace/forecast';
import type { Moment } from '@/lib/trace/map';
import type { WatchReport } from '@/lib/trace/search';
import { createSession, PARTICLES, type Session, type SessionStatus } from '@/lib/trace/session';
import type { Agreement, Language } from '@/lib/trace/twin';

/** What lies over the field and has to go along with it. */
type Events = {
  onMoment(moment: Moment): void;
  onTheme(theme: FieldTheme): void;
  /** The picture was cleared, and with it whatever was known of a pixel. */
  onResize(...size: [width: number, height: number, dpr: number]): void;
  onReading(state: Float32Array, particles: number): void;
  onRepaint(): void;
  /** The address brought a flow that somebody wrote. */
  onLinked(linked: { language: Language; body: string }): void;
};

type Places = {
  stageRef: RefObject<HTMLElement | null>;
  hostRef: RefObject<HTMLElement | null>;
  overlayRef: RefObject<HTMLCanvasElement | null>;
};

/** The field with its twin: whether it runs, in which language, and all that it says of itself. */
export function useSession({ stageRef, hostRef, overlayRef }: Places, events: Events) {
  const sessionRef = useRef<Session | null>(null);
  const tell = useLatest(events);
  const [language, setLanguage] = useState<Language>('wgsl');
  const [playing, setPlaying] = useState(false);
  const [inSight, setInSight] = useState(true);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState<SessionStatus | null>(null);
  const [trace, setTrace] = useState<Trace | null>(null);
  const [agreement, setAgreement] = useState<{ score: Agreement; steps: number } | null>(null);
  const [landing, setLanding] = useState<Landing | null>(null);
  const [outlook, setOutlook] = useState<WatchReport | null>(null);
  /** Whether the field ran when a pixel stopped it, and nobody has said otherwise since. */
  const resumeRef = useRef(false);

  useEffect(() => {
    const [host, overlay] = [hostRef.current!, overlayRef.current!];
    let disposed = false;
    const teardown: Array<() => void> = [];

    const start = async () => {
      const wanted = new URLSearchParams(window.location.search).get('field');
      const freshCanvas = () => {
        const canvas = document.createElement('canvas');
        host.replaceChildren(canvas);
        return canvas;
      };
      const renderer = wanted === 'cpu' || wanted === 'wasm' ? null : await createRenderer(freshCanvas(), PARTICLES, (wanted as FieldApi | null) ?? undefined).catch(() => null);
      if (disposed) return renderer?.dispose();
      renderer?.setCount(PARTICLES);
      const first: Language = renderer?.api === 'webgl2' ? 'glsl' : 'wgsl'; // The one this GPU is running.
      setLanguage(first);

      const session = await createSession(renderer, freshCanvas, overlay, first, {
        onStatus: setStatus,
        onTrace: setTrace,
        onAgreement: (score, steps) => setAgreement(score && { score, steps }),
        onLanding: setLanding,
        onWatch(report) {
          setOutlook(report);
          if (!report.stopped) return;
          resumeRef.current = false;
          setPlaying(false);
        },
        onReading: (...read) => tell.current.onReading(...read),
        onRepaint: () => tell.current.onRepaint(),
        onMoment: (moment) => tell.current.onMoment(moment),
      }).catch((error: unknown) => {
        renderer?.dispose();
        throw error;
      });
      if (disposed) return session.dispose();
      sessionRef.current = session;

      const resize = () => {
        const size = [host.clientWidth, host.clientHeight, Math.min(2, window.devicePixelRatio || 1)] as const;
        session.resize(...size);
        tell.current.onResize(...size);
      };
      const resizer = new ResizeObserver(resize);
      resizer.observe(host);
      resize();

      const unfollow = followTheme((theme) => {
        const style = getComputedStyle(overlay);
        tell.current.onTheme(theme);
        session.setTheme(theme, {
          font: `500 12px ${style.fontFamily}`,
          paper: parseColor(style.getPropertyValue('--bg-raised')) ?? [1, 1, 1],
        });
      });

      // Under reduced motion the page opens on one finished frame; playing it is the visitor's call.
      const still = matchMedia(REDUCED).matches || motionPaused.get();
      if (still) session.warm();
      else session.step();
      session.pick();
      const linked = hasFlow() && (await import('@/lib/trace/law')).fromHash(window.location.hash);
      if (disposed) return;
      if (linked) {
        setLanguage(linked.language);
        void session.setLanguage(linked.language);
        tell.current.onLinked(linked);
      }
      setPlaying(!still);
      teardown.push(motionPaused.subscribe(() => setPlaying(!motionPaused.get())), () => {
        resizer.disconnect();
        unfollow();
        session.dispose();
        sessionRef.current = null;
      });
    };

    start().catch(() => !disposed && setFailed(true));
    return () => {
      disposed = true;
      teardown.forEach((run) => run());
      host.replaceChildren();
    };
  }, [hostRef, overlayRef, tell]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!playing || !stage) return;
    const observer = new IntersectionObserver((entries) => {
      const is = entries.at(-1)!.isIntersecting;
      setInSight(is);
      sessionRef.current?.setRunning(is);
    });
    observer.observe(stage);
    return () => {
      observer.disconnect();
      sessionRef.current?.setRunning(false);
    };
  }, [playing, stageRef]);

  return {
    sessionRef, resumeRef, language, setLanguage, playing, setPlaying, inSight, failed, status, trace, agreement, landing, outlook, setOutlook,
    /** The visitor's own word on whether the field runs. */
    run(on: boolean) {
      resumeRef.current = false;
      setPlaying(on);
      if (!on) sessionRef.current?.setRunning(false);
    },
  };
}

export type Field = ReturnType<typeof useSession>;
