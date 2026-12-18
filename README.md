# Commonline Studio

Portfolio site for an independent design engineering practice. Next.js 15 (App Router), React 19, SCSS — and below that, platform APIs written by hand: WebGPU and raw WebGL2, Web Workers, `PerformanceObserver`, the View Transitions API, native `<dialog>`. No UI kit, no animation library, no 3D engine. Nothing in the runtime dependency list was added for the work described here.

The site is its own case study: every engineering claim it makes links to the code that makes it true, and that code is typeset — from its own comments — at [`/source`](src/app/source).

```
npm install
npm run dev        # http://localhost:3000
npm test           # 50+ unit and property tests — node:test, no test framework (Node 22.18+)
npm run bench      # micro-benchmarks for the hot paths
npm run check      # lint + types + tests + production build
```

## Architecture at a glance

```mermaid
flowchart LR
  subgraph Build["Build time (Node)"]
    S[spring.ts<br/>closed-form solver] -->|RDP → linear&#40;&#41;| T[motion tokens<br/>inline CSS]
    L[literate.ts<br/>comment → prose] -->|shiki, dual theme| P[/source pages/]
    M[MDX posts] --> B[/blog, /feed.xml/]
  end
  subgraph Main["Main thread"]
    F[Field.tsx<br/>observers, pointer] -- postMessage --> W
    V[vitals.ts<br/>LCP · CLS · INP · LoAF] --> H[HUD · P]
    FS[field stats store] --> H
  end
  subgraph Worker["Worker thread"]
    W[field.worker.ts] --> LP[loop.ts<br/>rAF · governor] --> SEL{select.ts}
    SEL -->|first| GPU[webgpu.ts<br/>WGSL compute]
    SEL -->|fallback| GL[renderer.ts<br/>WebGL2 transform feedback]
  end
  W -- stats --> FS
```

## Deep dives

### 1 · A GPU particle field, off the main thread

[`src/lib/field/`](src/lib/field) · rendered at `/source/field-*`

Behind the hero, up to 65,536 particles flow through a divergence-free velocity field — the curl of two octaves of 3D simplex noise, with time as the third axis — and the pointer stirs it as a soft-cored vortex.

- **Two GPU backends, one contract.** [`backend.ts`](src/lib/field/backend.ts) defines the renderer interface; [`select.ts`](src/lib/field/select.ts) tries WebGPU first and WebGL2 second — taking the canvas context only once a device is held, because a canvas can never switch APIs afterwards. `?field=webgl2` forces the fallback for side-by-side comparison; both draw the same picture.
- **WebGPU: compute, in place.** A WGSL compute shader ([`wgsl.ts`](src/lib/field/wgsl.ts)) updates every particle in a storage buffer, 256 per workgroup; one render pass dims the previous trail and deposits particles as instanced quads (WebGPU has no point size); the result is copied into the swap-chain texture. GPU time comes from `timestamp-query`; on device loss a new device is requested and everything rebuilt.
- **WebGL2: transform feedback.** State lives in two GPU buffers. A vertex shader advances every particle and transform feedback writes the result into the other buffer (`RASTERIZER_DISCARD`), which becomes next frame's input. Four passes: simulate → persist → deposit → blit. Either way: zero per-particle CPU work.
- **Off the main thread.** The canvas is transferred to a worker (`transferControlToOffscreen`), so hydration, scrolling and input on the main thread cannot cost the field a frame — and the field cannot cost the page an interaction. Where `OffscreenCanvas` is unavailable, the *same* loop is dynamically imported and runs on the main thread; a worker that fails to start falls back the same way.
- **Typed boundary.** Every message across the worker boundary is a member of a discriminated union ([`protocol.ts`](src/lib/field/protocol.ts)) and handlers end in an exhaustiveness check.
- **Correct trails in 8-bit.** Persistence multiplies last frame by a per-*second* decay (identical at 60 and 120 Hz) *and* subtracts a floor, because multiplication alone stalls at 1/255 and leaves ghosts forever.
- **Measured on the GPU.** `timestamp-query` (WebGPU) or `EXT_disjoint_timer_query_webgl2` reports real GPU time per frame; disjoint intervals are discarded.
- **Resilient.** Context loss is handled (resources rebuilt on restore); `powerPreference: 'low-power'` keeps an ambient effect off the discrete GPU; buffers are allocated once at full capacity, so changing quality is free.
- **Polite.** Created on `requestIdleCallback`, never an LCP candidate, paused off-screen and in hidden tabs, and frozen into a single pre-simulated still under `prefers-reduced-motion`. Without a GPU API the hero is simply the hero.
- **Fails closed, per engine.** WGSL is compiled with `create*PipelineAsync`, which *rejects* on a validation error, before the canvas is committed to WebGPU, so a shader that one engine's compiler (Tint, Naga, WebKit's) refuses falls back to WebGL2 instead of drawing nothing. A worker with OffscreenCanvas but no GPU context retries on the main thread. Drawing buffers are clamped to the device's texture limit (ultrawide × 2 DPR exceeds 8,192). State messages sent before a transport exists are replayed into it, not lost. `?field=webgl2`, `?field=main` and `?field=webgl2,main` expose all four paths on one machine.
- **Testable.** The loop's renderer factory and frame scheduler are injectable; [`tests/loop.test.ts`](tests/loop.test.ts) runs its whole state machine in Node with a fake GPU and a fake clock — message queueing before the backend exists, visibility, reduced motion, dispose races, governor-driven tier changes, pointer easing.
- **Cost.** Both backends, both shader sets, the loop and the governor: ≈ 11 kB gzipped, fetched by the worker on idle. The home route itself ships 5 kB of page JavaScript.

### 2 · A quality governor, not a guess

[`src/lib/field/governor.ts`](src/lib/field/governor.ts) · [`tests/governor.test.ts`](tests/governor.test.ts)

The field never asks what the device can do; it watches what it does. Frame intervals are collected in windows; the panel's refresh interval is learned as their 10th percentile (60, 90, 120 Hz…), capped at 60 Hz so a struggling device can't redefine "on time" as 30 fps. Quality steps down quickly on sustained p90 overrun and up slowly on sustained headroom — vetoed if GPU time says there's none. A tier that failed is retried only after an exponentially growing backoff (2 s, 4 s, 8 s … 60 s), the same idea as TCP congestion control, so the governor converges instead of oscillating. It is pure and clock-free; tests drive it frame by frame through simulated devices.

### 3 · Springs compiled to CSS

[`src/lib/spring.ts`](src/lib/spring.ts) · [`src/lib/motionTokens.ts`](src/lib/motionTokens.ts) · `/colophon#springs-title`

Interface motion is specified physically — stiffness, damping, mass — and solved in closed form for all three regimes (under-, critically and over-damped). The settling time is found from the analytic envelope and tightened by a backward scan. The curve is sampled every millisecond, then reduced with a vertical-error Ramer–Douglas–Peucker pass to the fewest `linear()` stops within 0.2 % of the true motion (≈ 20–45 stops), and injected as custom properties at build time behind an `@supports` guard. Buttons, dialogs, toasts and shared-element view transitions run on these springs with no JavaScript per frame.

The tests check the closed form against an independent RK4 integrator across random springs, prove the simplification bound on random curves, and verify that a spring never leaves its rest band after its computed settling time.

### 4 · Literate source

[`src/lib/literate.ts`](src/lib/literate.ts) · `/source`

The site typesets its own modules: top-level comments become prose (a strict Markdown subset — headings, lists, inline code, display equations), the code beneath each becomes its listing, highlighted at build time with Shiki in both themes and numbered with the file's real line numbers. A small lexer tracks strings, regex literals, block comments and nested `${…}` substitutions so that `//` inside an embedded GLSL shader is code, not prose. Pages are generated from the files on disk; they cannot drift. The parser is, naturally, one of the pages.

### 5 · Instruments

Press **P** for the performance monitor: FPS sparkline, a rolling frame-interval histogram with p50/p99, LCP, CLS (session windows), INP, TTFB, Long Animation Frames with script attribution, script weight, DOM size — and the field's own telemetry: GPU API, thread, quality tier, particle count, drawing-buffer size, GPU time, learned refresh rate. Press **G** for the 12-column grid and 8-pt rhythm overlay. **⌘K** / **/** opens the command menu.

### 6 · Everything else

| Area | Where | Notes |
| --- | --- | --- |
| Command menu | `src/components/CommandMenu.tsx` | Native `<dialog>`, ARIA combobox/listbox, IME-safe keys, fuzzy ranking with highlights (`src/lib/fuzzy.ts`). |
| Theme | `src/lib/theme.ts`, `src/lib/themeScript.ts` | System / light / dark before first paint, synced across tabs via `useSyncExternalStore`. The field re-reads its colours on change. |
| Shared-element transitions | `src/components/ViewTransitions.tsx` | View Transitions held open until the next App Router route commits; `←` `→` step through cases. |
| Artworks & playground | `src/components/artwork`, `src/components/work` | rAF loops that write straight to the DOM, run only while visible, and expose their parameters as accessible controls. |
| Colophon | `src/app/colophon` | Living spec: tokens read from the running theme, fluid type resolved at the current viewport, easing and spring plots. |
| Contact | `src/lib/contact.ts` | Validation shared by the client and `/api/contact`, which treats bodies as untrusted. |
| SEO & feeds | `sitemap.ts`, `robots.ts`, `feed.xml/route.ts`, `src/lib/og.tsx` | Typed metadata routes, canonical URLs, JSON-LD, per-page Open Graph images, RSS. |

## Testing

`node:test` with type stripping — no Jest, no Vitest, no transpile step. [`tests/support/property.ts`](tests/support/property.ts) is a 66-line property-based testing harness (seeded mulberry32 generators); every failure prints its seed and input:

```
PROPERTY_SEED=24301 npm test     # replay a reported failure exactly
PROPERTY_RUNS=5000 npm test      # search harder (CI runs 1000 per property)
```

## Accessibility

Audited with axe-core 4.11 (already in the tree through `eslint-plugin-jsx-a11y`, so nothing extra is fetched) on 14 routes, in light and dark: **0 violations**. The audit caught low-contrast comment tokens in the dark code theme, which is now the high-contrast GitHub theme in both modes.

## Benchmarks

`npm run bench` — warmed up, timed in batches, reported as median and p10–p90 (Apple Silicon, Node 22):

| Hot path | Median |
| --- | --- |
| Compile a spring to `linear()` (solve, 1 ms sampling, simplify) | ≈ 0.4 ms |
| Simplify a 1,000-point curve | ≈ 0.06 ms |
| Governor, 10,000 frame samples | ≈ 2.3 ms |
| Parse every `/source` module (≈ 2,600 lines) | ≈ 5 ms |
| Rank 5 commands for 4 queries | ≈ 4 µs |

The harness earned its keep on day one: it exposed a quadratic look-behind in the literate lexer, and fixing it made `/source` parsing 8× faster.

## Quality bar

- Budget: Lighthouse 100 in every category on desktop; axe-core clean in both themes
- Measured in a production build on a 2× display: LCP ≈ 100 ms, CLS 0, 0 long animation frames; the field at 65,536 particles holds 60 fps (p99 frame ≈ 17.5 ms) on ≈ 3 ms of GPU time
- Home route: 5 kB of page JavaScript; the field (both backends) is ≈ 11 kB gzipped, fetched by the worker on idle
- `prefers-reduced-motion`: every loop, transition and morph stops; the field renders one still
- Progressive: without JavaScript nothing is hidden; without WebGL2 nothing is missing

Content: case studies in `src/lib/portfolioProjects.ts`, home copy in `src/lib/homeContent.ts`, posts as MDX in `content/posts`, readable modules in `src/lib/sourceIndex.ts`.
