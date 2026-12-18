'use client';

import { useEffect, useRef } from 'react';
import { parseColor } from '@/lib/color';
import type { FieldApi } from '@/lib/field/backend';
import { initialTier } from '@/lib/field/governor';
import type { FieldInit, FieldSize, FieldTheme, FromField, ToField } from '@/lib/field/protocol';
import { publishFieldStats } from '@/lib/field/stats';

const REDUCED = '(prefers-reduced-motion: reduce)';
const DARK = '(prefers-color-scheme: dark)';

function readTheme(): FieldTheme {
  const style = getComputedStyle(document.documentElement);
  return {
    ink: parseColor(style.getPropertyValue('--fg')) ?? [0.07, 0.07, 0.07],
    accent: parseColor(style.getPropertyValue('--accent')) ?? [1, 0.31, 0],
  };
}

const measure = (element: Element): FieldSize => {
  const { width, height } = element.getBoundingClientRect();
  return { width, height, dpr: window.devicePixelRatio || 1 };
};

/** `?field=webgl2` or `?field=webgpu` forces a backend, for side-by-side comparison. */
function preferredApi(): FieldApi | undefined {
  const value = new URLSearchParams(window.location.search).get('field');
  return value === 'webgl2' || value === 'webgpu' ? value : undefined;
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
 * on an OffscreenCanvas where supported, on the main thread otherwise, and not at all without
 * a GPU API — the page is complete without it.
 */
export default function Field() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || (typeof WebGL2RenderingContext === 'undefined' && !('gpu' in navigator))) return;

    let disposed = false;
    let send: (message: ToField) => void = () => {};
    const teardown: Array<() => void> = [];

    const receive = (message: FromField) => {
      if (disposed) return;
      switch (message.type) {
        case 'ready':
          host.dataset.state = 'ready';
          break;
        case 'stats':
          publishFieldStats(message.stats);
          break;
        case 'unsupported':
          host.dataset.state = 'unsupported';
          host.replaceChildren();
          publishFieldStats(null);
          break;
        case 'tier':
          break;
      }
    };

    const createCanvas = () => {
      const canvas = document.createElement('canvas');
      canvas.className = 'field__canvas';
      host.replaceChildren(canvas);
      return canvas;
    };

    /** Fallback: the same loop, on this thread, loaded only when it is needed. */
    const startOnMainThread = async (init: FieldInit) => {
      const { runField } = await import('@/lib/field/loop');
      if (disposed) return;
      const controller = runField(createCanvas(), init, receive, 'main');
      send = (message) => controller.handle(message);
    };

    const startInWorker = (init: FieldInit) => {
      const canvas = createCanvas();
      const offscreen = canvas.transferControlToOffscreen();
      const worker = new Worker(new URL('../lib/field/field.worker.ts', import.meta.url), {
        type: 'module',
        name: 'field',
      });
      worker.onmessage = (event: MessageEvent<FromField>) => receive(event.data);
      // A worker that cannot start (old engine, blocked by policy) falls back rather than failing.
      worker.onerror = (event) => {
        event.preventDefault();
        worker.terminate();
        if (!disposed && host.dataset.state !== 'ready') void startOnMainThread(init);
      };
      worker.postMessage({ type: 'init', canvas: offscreen, ...init } satisfies ToField, [offscreen]);
      send = (message) => worker.postMessage(message);
      // Let the worker release its context gracefully, but never outlive the page.
      teardown.push(() => setTimeout(() => worker.terminate(), 1000));
    };

    const boot = () => {
      if (disposed) return;
      const coarse = matchMedia('(pointer: coarse)').matches;
      const init: FieldInit = {
        size: measure(host),
        theme: readTheme(),
        reducedMotion: matchMedia(REDUCED).matches,
        tier: initialTier({
          cores: navigator.hardwareConcurrency,
          memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
          coarse,
        }),
        prefer: preferredApi(),
      };

      if ('transferControlToOffscreen' in HTMLCanvasElement.prototype && typeof Worker !== 'undefined') startInWorker(init);
      else void startOnMainThread(init);

      // ── Everything the loop needs to know, and nothing more. ──
      let resizeFrame = 0;
      const resizer = new ResizeObserver(() => {
        cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(() => send({ type: 'resize', size: measure(host) }));
      });
      resizer.observe(host);

      let intersecting = false;
      const syncVisibility = () => send({ type: 'visible', visible: intersecting && document.visibilityState === 'visible' });
      const visibility = new IntersectionObserver(([entry]) => {
        intersecting = entry.isIntersecting;
        syncVisibility();
      });
      visibility.observe(host);
      document.addEventListener('visibilitychange', syncVisibility);

      const syncTheme = () => send({ type: 'theme', theme: readTheme() });
      const themeObserver = new MutationObserver(syncTheme);
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      const darkQuery = matchMedia(DARK);
      darkQuery.addEventListener('change', syncTheme);

      const reducedQuery = matchMedia(REDUCED);
      const syncMotion = () => send({ type: 'motion', reduced: reducedQuery.matches });
      reducedQuery.addEventListener('change', syncMotion);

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
        themeObserver.disconnect();
        cancelAnimationFrame(resizeFrame);
        cancelAnimationFrame(pointerFrame);
        document.removeEventListener('visibilitychange', syncVisibility);
        darkQuery.removeEventListener('change', syncTheme);
        reducedQuery.removeEventListener('change', syncMotion);
        window.removeEventListener('pointermove', onPointerMove);
        document.removeEventListener('pointerout', onPointerOut);
      });
    };

    const cancelIdle = whenIdle(boot);

    return () => {
      disposed = true;
      cancelIdle();
      send({ type: 'dispose' });
      teardown.forEach((run) => run());
      host.replaceChildren();
      delete host.dataset.state;
      publishFieldStats(null);
    };
  }, []);

  return <div ref={hostRef} className="field" aria-hidden="true" />;
}
