'use client';

import { useEffect, useRef } from 'react';
import { firstAttempt, nextAttempt, type Attempt } from '@/lib/field/attempts';
import type { FieldApi, Simulation } from '@/lib/field/backend';
import { initialTier } from '@/lib/field/governor';
import type { FieldInit, FieldSize, FromField, ToField } from '@/lib/field/protocol';
import { followTheme, readTheme } from '@/lib/fieldTheme';
import { followFlowLinks, hasFlow } from '@/lib/linkedFlow';
import { publishFieldStats, publishGuestFlow } from '@/lib/field/stats';
import { motionPaused } from '@/lib/motion';

const REDUCED = '(prefers-reduced-motion: reduce)';

const measure = (element: Element): FieldSize => {
  const { width, height } = element.getBoundingClientRect();
  return { width, height, dpr: window.devicePixelRatio || 1 };
};

/**
 * `?field=webgl2`, `?field=wasm`, `?field=main` or `?field=webgl2,main` force a backend or the main thread —
 * so every path the field can take on some device can be seen on this one.
 */
function overrides(): { prefer?: FieldApi; mainThread: boolean } {
  const values = (new URLSearchParams(window.location.search).get('field') ?? '').split(',');
  const prefer = values.find((value): value is FieldApi => value === 'webgl2' || value === 'webgpu' || value === 'wasm');
  return { prefer, mainThread: values.includes('main') };
}

/** The flow in the page's link, checked and compiled, or none. The compiler is only fetched for one. */
async function linkedFlow(): Promise<{ simulation: Simulation; hash: string } | undefined> {
  const { hash } = window.location;
  if (!hasFlow()) return undefined;
  try {
    const { enact, fromHash } = await import('@/lib/trace/law');
    const { body, language } = fromHash(hash)!;
    return { simulation: enact(body, language).source, hash };
  } catch {
    return undefined; // It does not compile. The site's own will do.
  }
}

/** Defer work until the browser is idle, so the field never competes with first paint. */
function whenIdle(callback: () => void) {
  if ('requestIdleCallback' in window) {
    const handle = window.requestIdleCallback(callback, { timeout: 2500 });
    return () => window.cancelIdleCallback(handle);
  }
  const handle = setTimeout(callback, 900);
  return () => clearTimeout(handle);
}

/**
 * An ambient GPU particle field: tens of thousands of particles advected through curl noise,
 * stirred by the pointer. Simulated by WebGPU compute or WebGL2 transform feedback, in a worker
 * on an OffscreenCanvas where supported, on the main thread otherwise. Without a GPU API a worker
 * computes it all in WebAssembly, and where that is impossible too, the page is complete without it.
 */
export default function Field() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const canTransfer = 'transferControlToOffscreen' in HTMLCanvasElement.prototype && typeof Worker !== 'undefined';

    let disposed = false;
    let init: FieldInit | null = null;
    let worker: Worker | null = null;
    /** How it is being drawn now: a new object for every try, so that late news of an old one is known by it. */
    let attempt: Attempt | null = null;
    const teardown: Array<() => void> = [];

    // The transport changes over the field's life (see `attempts.ts`), and the
    // main-thread loop only exists after its chunk loads. Messages that describe *state* are
    // remembered and replayed into whichever transport attaches next, so none are ever lost;
    // pointer moves are transient and simply dropped while nothing is listening.
    let transport: ((message: ToField) => void) | null = null;
    const latest = new Map<ToField['type'], ToField>();
    const STATEFUL = new Set<ToField['type']>(['resize', 'theme', 'motion', 'visible']);
    const send = (message: ToField) => {
      if (STATEFUL.has(message.type)) latest.set(message.type, message);
      transport?.(message);
    };
    const attach = (next: (message: ToField) => void) => {
      transport = next;
      latest.forEach((message) => next(message));
    };

    /** What came with the link. Whether it is in force the field says, once it runs. */
    let flow: Awaited<ReturnType<typeof linkedFlow>>;
    const receiver = (from: Attempt) => (message: FromField) => {
      if (disposed || from !== attempt) return;
      switch (message.type) {
        case 'ready':
          host.dataset.state = 'ready';
          publishGuestFlow(message.guest && flow ? flow.hash : null);
          break;
        case 'stats':
          publishFieldStats(message.stats);
          break;
        case 'unsupported':
          begin(nextAttempt(from, null, canTransfer));
          break;
        case 'failed':
          begin(nextAttempt(from, message.api, canTransfer));
          break;
        case 'tier':
          break;
      }
    };

    const createCanvas = () => {
      const canvas = document.createElement('canvas');
      canvas.className = 'backdrop__canvas';
      host.replaceChildren(canvas);
      return canvas;
    };

    /** Draws it this way from now on, on a fresh canvas, or not at all. */
    function begin(next: Attempt | null) {
      worker?.terminate();
      worker = null;
      transport = null;
      attempt = next;
      delete host!.dataset.state;
      publishFieldStats(null);
      if (!next) {
        host!.dataset.state = 'unsupported';
        host!.replaceChildren();
      } else if (next.thread === 'worker') startInWorker(next);
      else void startOnMainThread(next);
    }

    /** The same loop, on this thread, loaded only when it is needed. */
    async function startOnMainThread(mine: Attempt) {
      const field = await import('@/lib/field/loop').catch(() => null);
      if (disposed || mine !== attempt) return;
      if (!field) return begin(nextAttempt(mine, null, canTransfer));
      const controller = field.runField(createCanvas(), { ...init!, prefer: mine.prefer }, receiver(mine), 'main');
      attach((message) => controller.handle(message));
      teardown.push(() => controller.handle({ type: 'dispose' }));
    }

    function startInWorker(mine: Attempt) {
      const offscreen = createCanvas().transferControlToOffscreen();
      const thread = new Worker(new URL('../lib/field/field.worker.ts', import.meta.url), {
        type: 'module',
        name: 'field',
      });
      worker = thread;
      const receive = receiver(mine);
      thread.onmessage = (event: MessageEvent<FromField>) => receive(event.data);
      // A worker that cannot start (old engine, blocked by policy) counts as one without a GPU.
      thread.onerror = (event) => {
        event.preventDefault();
        if (host!.dataset.state !== 'ready') receive({ type: 'unsupported', reason: event.message });
      };
      thread.postMessage({ type: 'init', canvas: offscreen, ...init!, prefer: mine.prefer } satisfies ToField, [offscreen]);
      // The worker queues internally until its backend is ready, so it can take messages at once.
      attach((message) => thread.postMessage(message));
      teardown.push(() => {
        thread.postMessage({ type: 'dispose' } satisfies ToField);
        // Let the worker release its context gracefully, but never outlive the page.
        setTimeout(() => thread.terminate(), 1000);
      });
    }

    const boot = async () => {
      flow = await linkedFlow();
      if (disposed) return;
      const coarse = matchMedia('(pointer: coarse)').matches;
      const forced = overrides();
      init = {
        size: measure(host),
        theme: readTheme(),
        reducedMotion: matchMedia(REDUCED).matches || motionPaused.get(),
        tier: initialTier({
          cores: navigator.hardwareConcurrency,
          memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
          coarse,
        }),
        simulation: flow?.simulation,
      };

      begin(firstAttempt({ gpu: typeof WebGL2RenderingContext !== 'undefined' || 'gpu' in navigator, transfer: canTransfer, ...forced }));

      // ── Everything the loop needs to know, and nothing more. ──
      let resizeFrame = 0;
      const resizer = new ResizeObserver(() => {
        cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(() => send({ type: 'resize', size: measure(host) }));
      });
      resizer.observe(host);

      let intersecting = false;
      const syncVisibility = () => send({ type: 'visible', visible: intersecting && document.visibilityState === 'visible' });
      const visibility = new IntersectionObserver((entries) => {
        intersecting = entries.at(-1)!.isIntersecting; // Several may come at once: the last is how it is now.
        syncVisibility();
      });
      visibility.observe(host);
      document.addEventListener('visibilitychange', syncVisibility);

      const unfollowTheme = followTheme((theme) => send({ type: 'theme', theme }));

      const reducedQuery = matchMedia(REDUCED);
      const syncMotion = () => send({ type: 'motion', reduced: reducedQuery.matches || motionPaused.get() });
      reducedQuery.addEventListener('change', syncMotion);
      const unsubscribeMotion = motionPaused.subscribe(syncMotion);

      // Pointer events are coalesced to one message per frame; layout is read only then.
      let pending: PointerEvent | null = null;
      let pointerFrame = 0;
      let inside = false;
      const flushPointer = () => {
        pointerFrame = 0;
        if (!pending) return;
        const rect = host.getBoundingClientRect();
        const x = (pending.clientX - rect.left) / rect.width;
        const y = (pending.clientY - rect.top) / rect.height;
        const within = x >= 0 && x <= 1 && y >= 0 && y <= 1;
        if (within || inside) send({ type: 'pointer', x, y, inside: within });
        inside = within;
        pending = null;
      };
      const onPointerMove = (event: PointerEvent) => {
        if (event.pointerType === 'touch') return;
        pending = event;
        pointerFrame ||= requestAnimationFrame(flushPointer);
      };
      const onPointerOut = (event: PointerEvent) => {
        if (event.relatedTarget || !inside) return;
        inside = false;
        send({ type: 'pointer', x: 0.5, y: 0.5, inside: false });
      };
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      document.addEventListener('pointerout', onPointerOut);

      teardown.push(() => {
        resizer.disconnect();
        visibility.disconnect();
        unfollowTheme();
        cancelAnimationFrame(resizeFrame);
        cancelAnimationFrame(pointerFrame);
        document.removeEventListener('visibilitychange', syncVisibility);
        reducedQuery.removeEventListener('change', syncMotion);
        unsubscribeMotion();
        window.removeEventListener('pointermove', onPointerMove);
        document.removeEventListener('pointerout', onPointerOut);
      });
    };

    teardown.push(followFlowLinks());
    const cancelIdle = whenIdle(() => void boot());

    return () => {
      disposed = true;
      cancelIdle();
      transport = null;
      teardown.forEach((run) => run());
      host.replaceChildren();
      delete host.dataset.state;
      publishFieldStats(null);
      publishGuestFlow(null);
    };
  }, []);

  return <div ref={hostRef} className="backdrop" aria-hidden="true" />;
}
