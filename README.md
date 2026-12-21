<div align="center">

<img src="public/og-commonline-2026.png" alt="Commonline — Make complexity feel inevitable. Design engineering · Seoul / Worldwide" width="100%" />

<br />
<br />

# Commonline Studio

### A design-engineering portfolio that proves every claim it makes — in code the site typesets itself.

<br />

[![Next.js](https://img.shields.io/badge/Next.js-15.5-0b0b0c?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19.1-0b0b0c?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-0b0b0c?style=for-the-badge&logo=typescript&logoColor=3178C6)](tsconfig.json)
[![WebGPU](https://img.shields.io/badge/WebGPU-compute-0b0b0c?style=for-the-badge&logo=webgpu&logoColor=ff5d1a)](src/lib/field/webgpu.ts)
[![WebGL2](https://img.shields.io/badge/WebGL2-fallback-0b0b0c?style=for-the-badge&logo=webgl&logoColor=ff5d1a)](src/lib/field/renderer.ts)

[![Tests](https://img.shields.io/badge/tests-55_passing-ff5d1a?style=flat-square)](tests)
[![Property runs](https://img.shields.io/badge/property_runs-1000_in_CI-ff5d1a?style=flat-square)](tests/support/property.ts)
[![axe](https://img.shields.io/badge/axe--core-0_violations-ff5d1a?style=flat-square)](#-accessibility)
[![Runtime deps](https://img.shields.io/badge/UI_%26_animation_libraries-0-ff5d1a?style=flat-square)](package.json)
[![Page JS](https://img.shields.io/badge/home_page_JS-5.5_kB-ff5d1a?style=flat-square)](#-budgets)
[![License](https://img.shields.io/badge/license-MIT-3a3a40?style=flat-square)](LICENSE)

<br />

**[Architecture](#-architecture)** &nbsp;·&nbsp;
**[The field](#-1--a-gpu-particle-field-off-the-main-thread)** &nbsp;·&nbsp;
**[Governor](#-2--a-quality-governor-not-a-guess)** &nbsp;·&nbsp;
**[Springs](#-3--springs-compiled-to-css)** &nbsp;·&nbsp;
**[Literate source](#-4--literate-source)** &nbsp;·&nbsp;
**[Instruments](#-5--instruments)** &nbsp;·&nbsp;
**[Quality](#-quality)**

</div>

<br />

<table>
  <tr>
    <td align="center" width="16.6%"><h3>65,536</h3><sub>particles, simulated<br />entirely on the GPU</sub></td>
    <td align="center" width="16.6%"><h3>60 fps</h3><sub>p99 frame 17.5 ms<br />at full quality</sub></td>
    <td align="center" width="16.6%"><h3>≈ 3 ms</h3><sub>GPU time per frame,<br />measured by timer queries</sub></td>
    <td align="center" width="16.6%"><h3>≈ 100 ms</h3><sub>LCP in a production<br />build · CLS 0</sub></td>
    <td align="center" width="16.6%"><h3>4 paths</h3><sub>WebGPU · WebGL2 ×<br />worker · main thread</sub></td>
    <td align="center" width="16.6%"><h3>0</h3><sub>UI kits, animation<br />libraries, 3D engines</sub></td>
  </tr>
</table>

<br />

> [!NOTE]
> **The site is its own case study.** Every engineering claim on it links to the code that makes it true, and that code is rendered — from its own comments — as readable, literate pages at [`/source`](src/app/source). Nothing in the runtime dependency list was added for the work described here: below Next.js, React and SCSS everything is platform API, written by hand.

<br />

## ✦ Contents

<table>
<tr>
<td valign="top" width="33%">

**Overview**
- [The system in one picture](#-the-system-in-one-picture)
- [Architecture](#-architecture)
- [Quick start](#-quick-start)

</td>
<td valign="top" width="33%">

**Deep dives**
1. [GPU particle field](#-1--a-gpu-particle-field-off-the-main-thread)
2. [Quality governor](#-2--a-quality-governor-not-a-guess)
3. [Springs compiled to CSS](#-3--springs-compiled-to-css)
4. [Literate source](#-4--literate-source)
5. [Instruments](#-5--instruments)

</td>
<td valign="top" width="33%">

**Engineering**
- [Where the work happens](#-where-the-work-happens)
- [Content model](#-content-model)
- [Quality](#-quality) · [Benchmarks](#-benchmarks)
- [Accessibility](#-accessibility) · [Budgets](#-budgets)
- [Codebase](#-codebase) · [History](#-history)

</td>
</tr>
</table>

<br />

## ✦ The system in one picture

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'15px','lineColor':'#8b8b92','git0':'#ff5d1a','gitBranchLabel0':'#0b0b0c','cScale0':'#ff5d1a','cScale1':'#26262a','cScale2':'#1c1a2e','cScale3':'#26262a','cScale4':'#1c1a2e','cScale5':'#26262a','cScale6':'#1c1a2e','cScale7':'#26262a','cScale8':'#1c1a2e','cScale9':'#26262a','cScale10':'#1c1a2e','cScale11':'#26262a','cScaleLabel0':'#0b0b0c','cScaleLabel1':'#f2f2f0','cScaleLabel2':'#f2f2f0','cScaleLabel3':'#f2f2f0','cScaleLabel4':'#f2f2f0','cScaleLabel5':'#f2f2f0','cScaleLabel6':'#f2f2f0','cScaleLabel7':'#f2f2f0','cScaleLabel8':'#f2f2f0','cScaleLabel9':'#f2f2f0','cScaleLabel10':'#f2f2f0','cScaleLabel11':'#f2f2f0'}}}%%
mindmap
  root((**Commonline**))
    GPU field
      WebGPU compute shader
      WebGL2 transform feedback
      OffscreenCanvas worker
      Curl of simplex noise
    Governor
      Learned refresh rate
      p90 overrun · headroom
      Exponential backoff
      GPU-time veto
    Motion
      Closed-form springs
      CSS linear easing tokens
      View Transitions
    Literate source
      Comments become prose
      Template-aware lexer
      Shiki, both themes
    Instruments
      LCP · CLS · INP · TTFB
      Long Animation Frames
      Frame histogram
    Craft
      Property-based tests
      Benchmarks
      axe-clean, both themes
```

<br />

## ✦ Architecture

Four execution contexts, each doing only what it is best at. Build time precomputes everything that can be precomputed; the main thread owns the DOM and nothing else; a worker owns the frame loop; the GPU owns every particle.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'15px','primaryColor':'#161618','primaryTextColor':'#f2f2f0','primaryBorderColor':'#3a3a40','lineColor':'#8b8b92','clusterBkg':'#0b0b0c','clusterBorder':'#2a2a2f','titleColor':'#a6a6ab','edgeLabelBackground':'#0b0b0c','tertiaryTextColor':'#f2f2f0'},'flowchart':{'curve':'basis','nodeSpacing':28,'rankSpacing':44,'padding':14}}}%%
flowchart TB
  subgraph BUILD["⚙️&nbsp; BUILD TIME · Node — paid once"]
    S["<b>spring.ts</b><br/>closed-form oscillator"]:::code -- "RDP → linear()" --> T["<b>motion tokens</b><br/>inline CSS"]:::out
    L["<b>literate.ts</b><br/>comments → prose"]:::code -- "Shiki · both themes" --> P["<b>/source/*</b><br/>15 pages · OG cards"]:::out
    M["<b>MDX posts</b>"]:::code --> B["<b>/blog · /feed.xml</b>"]:::out
  end

  DOC[["📄&nbsp; static HTML + CSS — prerendered at build time"]]:::doc

  subgraph MAIN["🖥️&nbsp; MAIN THREAD — owns the DOM, nothing else"]
    F["<b>Field.tsx</b><br/>observers · pointer · theme"]:::code
    V["<b>vitals.ts</b><br/>LCP · CLS · INP · LoAF"]:::code
    FS[("field stats")]:::store
    H["<b>HUD</b><br/>press P"]:::out
  end

  subgraph WORKER["🧵&nbsp; WORKER — owns the frame loop"]
    W["<b>field.worker.ts</b>"]:::code --> LP["<b>loop.ts</b><br/>rAF · lifecycle"]:::code
    LP <--> G["<b>governor.ts</b><br/>quality tiers"]:::code
    LP --> SEL{"<b>select.ts</b>"}:::decide
  end

  subgraph GPU["⚡&nbsp; GPU — owns every particle"]
    WG["<b>webgpu.ts</b><br/>WGSL compute, in place"]:::gpu
    GL["<b>renderer.ts</b><br/>WebGL2 transform feedback"]:::gpu2
  end

  T & P & B --> DOC
  DOC --> F
  DOC --> V
  F == "postMessage · ToField" ==> W
  W -. "FromField · stats" .-> FS
  V --> H
  FS --> H
  SEL == "first" ==> WG
  SEL -- "fallback" --> GL

  classDef code fill:#161618,stroke:#3a3a40,color:#f2f2f0
  classDef out fill:#1f1410,stroke:#ff5d1a,color:#ffd9c7
  classDef doc fill:#0b0b0c,stroke:#8b8b92,color:#f2f2f0
  classDef store fill:#1c1a2e,stroke:#8b7bff,color:#e4e0ff
  classDef decide fill:#2a1608,stroke:#ff5d1a,color:#ffffff
  classDef gpu fill:#ff5d1a,stroke:#ff5d1a,color:#0b0b0c
  classDef gpu2 fill:#2a1608,stroke:#ff5d1a,color:#ffd9c7
```

<br />

## ✦ Quick start

```bash
npm install
npm run dev        # → http://localhost:3000
```

| Command | What it does |
| :-- | :-- |
| `npm run dev` | Development server |
| `npm test` | 55 unit and property tests — `node:test` with type stripping, no framework (Node 22.18+) |
| `npm run bench` | Micro-benchmarks for the hot paths, median and p10–p90 |
| `npm run check` | Lint → types → tests → production build: exactly what CI runs |

| On the site | |
| :-- | :-- |
| <kbd>P</kbd> | Performance monitor: vitals, frame histogram, field telemetry |
| <kbd>G</kbd> | 12-column grid and 8-pt rhythm overlay |
| <kbd>⌘</kbd> <kbd>K</kbd> &nbsp;or&nbsp; <kbd>/</kbd> | Command menu with fuzzy ranking |
| <kbd>←</kbd> <kbd>→</kbd> | Step through case studies with shared-element transitions |
| `/?field=webgl2` · `?field=main` · `?field=webgl2,main` | Force any of the field's four rendering paths |

<br />

---

<br />

## ◆ 1 · A GPU particle field, off the main thread

<sub>[`src/lib/field/`](src/lib/field) · readable at `/source/field-*` · tested in [`tests/loop.test.ts`](tests/loop.test.ts)</sub>

Behind the hero, up to **65,536 particles** flow through a divergence-free velocity field — the curl of two octaves of 3D simplex noise, with time as the third axis — and the pointer stirs it as a soft-cored vortex. Not one particle is touched by the CPU.

### Boot: nothing competes with first paint

The canvas is created only when the browser is idle, transferred to a worker, and the GPU device is acquired *and every pipeline compiled* before the canvas is committed to an API — because a canvas can never switch APIs afterwards.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','actorBkg':'#161618','actorBorder':'#3a3a40','actorTextColor':'#f2f2f0','actorLineColor':'#3a3a40','signalColor':'#a6a6ab','signalTextColor':'#f2f2f0','labelBoxBkgColor':'#ff5d1a','labelBoxBorderColor':'#ff5d1a','labelTextColor':'#0b0b0c','loopTextColor':'#ffd9c7','noteBkgColor':'#1f1410','noteBorderColor':'#ff5d1a','noteTextColor':'#ffd9c7','activationBkgColor':'#ff5d1a','activationBorderColor':'#ff5d1a','sequenceNumberColor':'#0b0b0c'}}}%%
sequenceDiagram
  autonumber
  participant P as 🖥️ Field.tsx
  participant W as 🧵 Worker
  participant S as select.ts
  participant D as ⚡ GPU
  participant L as loop.ts

  rect rgb(17, 17, 19)
  Note over P: requestIdleCallback — never an LCP candidate
  P->>P: create canvas · transferControlToOffscreen()
  P->>W: init { canvas, size, theme, tier, prefer }
  P-)W: resize · visible · theme · motion
  Note right of W: state messages queue until<br/>the backend exists — none are lost
  W->>S: createRenderer(canvas, 65 536)
  S->>D: requestAdapter({ powerPreference: 'low-power' })
  D-->>S: adapter (+ timestamp-query)
  S->>D: create*PipelineAsync × 3
  alt WGSL accepted
    D-->>S: pipelines
    S->>D: canvas.getContext('webgpu')
  else rejected by this engine's compiler
    S->>D: canvas.getContext('webgl2')
  end
  S-->>L: FieldRenderer
  L-->>P: ready { api, gpuTimer, capacity }
  end

  rect rgb(31, 20, 16)
  loop every animation frame, while visible
    L->>D: simulate · persist · deposit
    D-->>L: GPU time (timer query)
    L->>L: governor.sample()
    L--)P: stats every 500 ms
  end
  end
```

### Four ways to draw, one picture

[`select.ts`](src/lib/field/select.ts) and [`Field.tsx`](src/components/Field.tsx) choose a path on every device; all of them render the same image. Each can be forced from the URL, so all four run on one machine — and the [colophon](src/app/colophon/page.tsx) links to each.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'15px','primaryColor':'#161618','primaryTextColor':'#f2f2f0','primaryBorderColor':'#3a3a40','lineColor':'#8b8b92','clusterBkg':'#0b0b0c','clusterBorder':'#2a2a2f','titleColor':'#a6a6ab','edgeLabelBackground':'#0b0b0c','tertiaryTextColor':'#f2f2f0'},'flowchart':{'curve':'basis','nodeSpacing':28,'rankSpacing':44,'padding':14}}}%%
flowchart TD
  START(["Field mounts when the browser is idle"]):::start --> GPU0{"any GPU API?"}:::q
  GPU0 -- no --> NONE["Hero is plain type<br/>nothing missing, nothing broken"]:::none
  GPU0 -- yes --> OFF{"can transfer<br/>to a worker?"}:::q
  OFF -- yes --> WK["🧵 Worker thread"]:::thread
  OFF -- no --> MT["🖥️ Main thread<br/>same loop, imported on demand"]:::thread
  WK -. "worker fails, or has no GPU" .-> MT
  WK --> A1{{"WebGPU adapter +<br/>WGSL compiles?"}}:::q
  MT --> A2{{"WebGPU adapter +<br/>WGSL compiles?"}}:::q
  A1 -- yes --> P1["<b>WebGPU · worker</b><br/>the default"]:::best
  A1 -- no --> P2["<b>WebGL2 · worker</b>"]:::path
  A2 -- yes --> P3["<b>WebGPU · main</b>"]:::path
  A2 -- no --> P4["<b>WebGL2 · main</b>"]:::path
  P1 & P2 & P3 & P4 --> RM{{"prefers-reduced-motion?"}}:::q
  RM -- yes --> STILL["One pre-simulated still<br/>180 steps, then never a frame"]:::none
  RM -- no --> LIVE(["Live field, governed"]):::start

  classDef start fill:#ff5d1a,stroke:#ff5d1a,color:#0b0b0c
  classDef q fill:#161618,stroke:#ff5d1a,color:#f2f2f0
  classDef thread fill:#1c1a2e,stroke:#8b7bff,color:#e4e0ff
  classDef best fill:#1f1410,stroke:#ff5d1a,stroke-width:2px,color:#ffffff
  classDef path fill:#161618,stroke:#3a3a40,color:#f2f2f0
  classDef none fill:#161618,stroke:#3a3a40,stroke-dasharray:4 3,color:#a6a6ab
```

### Anatomy of a frame

Both backends do the same work in different shapes. WebGPU updates particles **in place** in a storage buffer and draws them as instanced quads (WebGPU has no point size); WebGL2 ping-pongs between two buffers with transform feedback. Either way the CPU writes 144 bytes of uniforms per frame, and nothing else.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','primaryColor':'#161618','primaryTextColor':'#f2f2f0','primaryBorderColor':'#3a3a40','lineColor':'#8b8b92','clusterBkg':'#0b0b0c','clusterBorder':'#2a2a2f','titleColor':'#a6a6ab','edgeLabelBackground':'#0b0b0c','tertiaryTextColor':'#f2f2f0'}}}%%
flowchart LR
  U["<b>CPU</b><br/><small>144 bytes of<br/>uniforms per frame</small>"]:::cpu

  subgraph WEBGPU["WebGPU · one command buffer"]
    direction LR
    C["<b>Compute pass</b><br/><small>256 per workgroup<br/>curl · vortex · respawn</small>"]:::pass --> R["<b>Render pass</b><br/><small>① fade previous trail<br/>② instanced quads, draw(4, n)</small>"]:::pass --> CP["<b>copyTextureToTexture</b><br/><small>trail → swap chain</small>"]:::pass
    C -. "timestamp 0" .- TS(("GPU ms")):::time
    R -. "timestamp 1" .- TS
  end

  subgraph WEBGL["WebGL2 · four passes"]
    direction LR
    G1["<b>Simulate</b><br/><small>transform feedback<br/>RASTERIZER_DISCARD</small>"]:::pass --> G2["<b>Persist</b><br/><small>decay × trail − floor</small>"]:::pass --> G3["<b>Deposit</b><br/><small>gl.POINTS, premultiplied</small>"]:::pass --> G4["<b>Blit</b><br/><small>blitFramebuffer</small>"]:::pass
    G1 -. "buffer A ⇄ B" .- G1
  end

  U ==> C
  U ==> G1

  classDef cpu fill:#ff5d1a,stroke:#ff5d1a,color:#0b0b0c
  classDef pass fill:#161618,stroke:#3a3a40,color:#f2f2f0
  classDef time fill:#1c1a2e,stroke:#8b7bff,color:#e4e0ff
```

<details>
<summary><b>Why trails need a floor, not just a decay</b></summary>
<br />

Persistence multiplies last frame by a per-*second* decay — identical at 60 and 120 Hz — **and** subtracts a floor of 1.5/255. Multiplication alone stalls in 8-bit storage: once a channel reaches 1/255, `round(1 × 0.9)` is still 1, and every particle leaves a ghost forever.

</details>

### The bytes on the wire to the GPU

Uniform structs are laid out by hand to WGSL's alignment rules — a `vec4f` must start on a 16-byte boundary — and written with typed-array views at exact offsets ([`wgsl.ts`](src/lib/field/wgsl.ts), [`webgpu.ts`](src/lib/field/webgpu.ts)).

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-monospace, SFMono-Regular, Menlo, monospace','fontSize':'13px','primaryColor':'#161618','primaryTextColor':'#f2f2f0','primaryBorderColor':'#3a3a40','lineColor':'#8b8b92'}}}%%
block-beta
  columns 16
  H1["struct Simulation · 64 bytes · @group(0) @binding(0)"]:16
  a0["time f32<br/>0"]:4 a1["dt f32<br/>4"]:4 a2["aspect f32<br/>8"]:4 a3["count u32<br/>12"]:4
  b0["pointer vec4f · xy, strength · 16"]:16
  c0["velocity vec4f · pointer velocity · 32"]:16
  d0["frame u32<br/>48"]:4 d1["padding to 64"]:12
  H2["array&lt;vec4f&gt; particles · 16 bytes each · storage, read_write"]:16
  p0["x"]:4 p1["y"]:4 p2["age 0 → 1"]:4 p3["seed"]:4

  classDef head fill:#0b0b0c,stroke:#0b0b0c,color:#a6a6ab
  classDef f32 fill:#161618,stroke:#3a3a40,color:#f2f2f0
  classDef vec fill:#1f1410,stroke:#ff5d1a,color:#ffd9c7
  classDef u32 fill:#1c1a2e,stroke:#8b7bff,color:#e4e0ff
  classDef pad fill:#0b0b0c,stroke:#2a2a2f,stroke-dasharray:3 3,color:#66666c
  class H1,H2 head
  class a0,a1,a2,p0,p1,p2,p3 f32
  class b0,c0 vec
  class a3,d0 u32
  class d1 pad
```

### One contract, two implementations

The loop and the governor never know which API is drawing. [`backend.ts`](src/lib/field/backend.ts) defines the contract; the messages across the thread boundary are discriminated unions whose handlers end in a compile-time exhaustiveness check ([`protocol.ts`](src/lib/field/protocol.ts)).

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'13px','primaryColor':'#161618','primaryTextColor':'#f2f2f0','primaryBorderColor':'#3a3a40','lineColor':'#8b8b92','classText':'#f2f2f0','tertiaryTextColor':'#f2f2f0','edgeLabelBackground':'#0b0b0c'}}}%%
classDiagram
  direction LR
  class FieldRenderer {
    <<interface>>
    +api : 'webgpu' | 'webgl2'
    +capacity : number
    +gpuTimer : boolean
    +lost : boolean
    +maxDimension : number
    +setCount(n)
    +setColors(colors)
    +setOpacity(alpha)
    +resize(w, h)
    +frame(input) gpuMs | null
    +dispose()
  }
  class WebGPURenderer {
    storage buffer, in place
    timestamp-query
    device.lost → rebuild
  }
  class WebGLRenderer {
    ping-pong buffers
    EXT_disjoint_timer_query
    contextrestored → rebuild
  }
  class Loop {
    +handle(ToField)
    -drive(renderer, scheduler)
    -still()
  }
  class Governor {
    +tier : number
    +refresh : ms
    +sample(interval, now, gpuMs)
  }
  class ToField {
    <<union>>
    init · resize · pointer
    theme · motion · visible
    dispose
  }
  class FromField {
    <<union>>
    ready · stats
    tier · unsupported
  }
  FieldRenderer <|.. WebGPURenderer
  FieldRenderer <|.. WebGLRenderer
  Loop --> FieldRenderer : draws through
  Loop --> Governor : asks
  ToField ..> Loop : consumed by
  Loop ..> FromField : emits
```

### The loop is a state machine — and it is tested as one

The renderer factory and the frame scheduler are injected, so [`tests/loop.test.ts`](tests/loop.test.ts) drives the whole lifecycle in Node with a fake GPU and a fake clock: queueing before the backend exists, visibility, reduced motion, dispose races, governor-driven tier changes, pointer easing.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'15px','primaryColor':'#161618','primaryTextColor':'#f2f2f0','primaryBorderColor':'#3a3a40','lineColor':'#8b8b92','transitionColor':'#8b8b92','transitionLabelColor':'#f2f2f0','compositeBackground':'#0b0b0c','compositeTitleBackground':'#0b0b0c','stateLabelColor':'#f2f2f0','edgeLabelBackground':'#0b0b0c','tertiaryColor':'#0b0b0c','tertiaryTextColor':'#f2f2f0','noteBkgColor':'#1f1410','noteBorderColor':'#ff5d1a','noteTextColor':'#ffd9c7'}}}%%
stateDiagram-v2
  direction LR
  [*] --> Creating
  Creating --> Unsupported : no GPU API
  Creating --> Released : dispose arrived first
  Creating --> Alive : renderer resolves
  state "Alive — every message handled" as Alive {
    direction LR
    [*] --> Ready
    Ready --> Running : visible
    Ready --> Still : reduced motion
    Running --> Paused : off-screen or hidden tab
    Paused --> Running : visible again
    Running --> Still : reduced motion on
    Still --> Running : reduced motion off
    Running --> Lost : context or device lost
    Lost --> Running : rebuilt
  }
  Alive --> Released : dispose
  Released --> [*]
  Unsupported --> [*]

  classDef live fill:#ff5d1a,stroke:#ff5d1a,color:#0b0b0c
  classDef calm fill:#1c1a2e,stroke:#8b7bff,color:#e4e0ff
  classDef quiet fill:#161618,stroke:#3a3a40,color:#a6a6ab
  class Running live
  class Still,Paused calm
  class Released,Unsupported,Lost quiet
```

<br />

## ◆ 2 · A quality governor, not a guess

<sub>[`src/lib/field/governor.ts`](src/lib/field/governor.ts) · [`tests/governor.test.ts`](tests/governor.test.ts)</sub>

The field never asks what the device can do; it watches what it does. Frame intervals are collected in windows of 30. The panel's refresh interval is **learned** as their 10th percentile — 60, 90, 120 Hz — and capped at 60 Hz, so a struggling device cannot redefine "on time" as 30 fps. A steady 30 Hz is accepted only when GPU time proves the GPU idle (a battery-saver cap, not overload). Quality steps down quickly on sustained overrun and up slowly on sustained headroom, vetoed when GPU time says there is none. A tier that failed is retried only after an **exponentially growing backoff** — the idea behind TCP congestion control — so the governor converges instead of oscillating.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','primaryColor':'#161618','primaryTextColor':'#f2f2f0','primaryBorderColor':'#3a3a40','lineColor':'#8b8b92','transitionColor':'#8b8b92','transitionLabelColor':'#f2f2f0','compositeBackground':'#0b0b0c','compositeTitleBackground':'#0b0b0c','stateLabelColor':'#f2f2f0','edgeLabelBackground':'#0b0b0c','tertiaryColor':'#0b0b0c','tertiaryTextColor':'#f2f2f0'}}}%%
stateDiagram-v2
  direction LR
  state "Quality tiers · particles × resolution" as Tiers {
    T0 : 4,096 · ½ res
    T1 : 8,192 · ¾ res
    T2 : 16,384 · full
    T3 : 32,768 · full
    T4 : 65,536 · full
    T0 --> T1 : headroom 3 s
    T1 --> T2 : headroom 3 s
    T2 --> T3 : headroom 3 s ∧ backoff served
    T3 --> T4 : headroom 3 s ∧ backoff served
    T4 --> T3 : p90 > 1.45 × refresh, twice
    T3 --> T2 : overrun → backoff ×2
    T2 --> T1 : overrun
    T1 --> T0 : overrun
  }
  [*] --> T2 : initialTier — T1 to T3 from cores, memory, pointer

  classDef top fill:#ff5d1a,stroke:#ff5d1a,color:#0b0b0c
  classDef mid fill:#1f1410,stroke:#ff5d1a,color:#ffd9c7
  classDef low fill:#161618,stroke:#3a3a40,color:#f2f2f0
  class T4 top
  class T2,T3 mid
  class T0,T1 low
```

**The governor, running.** This chart is not illustrative: it is the real `createGovernor` fed one minute of frames from a simulated device that sustains 16,384 particles but not 32,768. Each probe upward fails and is punished with a longer wait — retries at 3.5 s, 10.2 s, 16.8 s, 27.0 s, 45.1 s — so the field settles where the device is comfortable and stops asking.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','xyChart':{'backgroundColor':'#0b0b0c','titleColor':'#f2f2f0','xAxisLabelColor':'#a6a6ab','yAxisLabelColor':'#a6a6ab','xAxisTitleColor':'#a6a6ab','yAxisTitleColor':'#a6a6ab','xAxisLineColor':'#3a3a40','yAxisLineColor':'#3a3a40','xAxisTickColor':'#3a3a40','yAxisTickColor':'#3a3a40','plotColorPalette':'#ff5d1a'}},'xyChart':{'width':900,'height':380,'titleFontSize':17,'plotReservedSpacePercent':55}}}%%
xychart-beta
  title "Particle budget, thousands — each failed probe waits twice as long"
  x-axis "seconds" 0 --> 59
  y-axis "particles (k)" 0 --> 40
  bar [16, 16, 16, 32, 32, 32, 16, 16, 16, 16, 32, 32, 32, 16, 16, 16, 32, 32, 32, 16, 16, 16, 16, 16, 16, 16, 32, 32, 32, 32, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 32, 32, 32, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16]
```

<sub>Reproduce: feed `createGovernor({ tierCount: 5, initial: 2 })` frames of `max(16.7, cost[tier] + 6)` ms with `cost = [3, 5, 9, 18, 34]`; each bar is the highest tier reached in that second.</sub>

<br />

## ◆ 3 · Springs compiled to CSS

<sub>[`src/lib/spring.ts`](src/lib/spring.ts) · [`src/lib/motionTokens.ts`](src/lib/motionTokens.ts) · plotted live at `/colophon`</sub>

Interface motion is specified physically — stiffness, damping, mass — solved **in closed form** for all three damping regimes, and compiled at build time into CSS `linear()` easing functions. Buttons, dialogs, toasts and shared-element view transitions run on them with **zero JavaScript per frame**.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'15px','primaryColor':'#161618','primaryTextColor':'#f2f2f0','primaryBorderColor':'#3a3a40','lineColor':'#8b8b92','clusterBkg':'#0b0b0c','clusterBorder':'#2a2a2f','titleColor':'#a6a6ab','edgeLabelBackground':'#0b0b0c','tertiaryTextColor':'#f2f2f0'},'flowchart':{'curve':'basis','nodeSpacing':28,'rankSpacing':44,'padding':14}}}%%
flowchart TB
  K(["<b>stiffness k · damping c · mass m · velocity v₀</b>"]):::in --> Z{{"damping ratio  ζ = c / 2√(km)"}}:::q
  Z -- "ζ < 1" --> UD["<b>underdamped</b><br/>e^(−ζω₀t) · (A cos ω_d t + B sin ω_d t)"]:::f
  Z -- "ζ ≈ 1" --> CD["<b>critical</b><br/>(A + Bt) · e^(−ω₀t)"]:::f
  Z -- "ζ > 1" --> OD["<b>overdamped</b><br/>slow root by Vieta, r₁ = ω₀² / r₂"]:::f
  UD & CD & OD --> ST["<b>settling time</b><br/>analytic envelope, then a backward scan"]:::f
  ST --> SM["<b>sample every 1 ms</b>"]:::f --> RDP["<b>Ramer–Douglas–Peucker</b><br/>fewest stops within 0.2 %"]:::f
  RDP --> CSS["<b>--spring-bouncy: linear(0, 0.002 0.39%, 0.0101 0.89%, …, 0.9966 80.89%, 1)</b><br/>46 stops · 1015 ms · inlined at build time"]:::out
  CSS --> SUP["<b>@supports</b> guard · cubic-bezier fallback"]:::out

  classDef in fill:#ff5d1a,stroke:#ff5d1a,color:#0b0b0c
  classDef q fill:#161618,stroke:#ff5d1a,color:#f2f2f0
  classDef f fill:#161618,stroke:#3a3a40,color:#f2f2f0
  classDef out fill:#1f1410,stroke:#ff5d1a,color:#ffd9c7
```

The three springs that ship, solved by the code above. Gentle and bouncy overshoot, snappy barely does:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','xyChart':{'backgroundColor':'#0b0b0c','titleColor':'#f2f2f0','xAxisLabelColor':'#a6a6ab','yAxisLabelColor':'#a6a6ab','xAxisTitleColor':'#a6a6ab','yAxisTitleColor':'#a6a6ab','xAxisLineColor':'#3a3a40','yAxisLineColor':'#3a3a40','xAxisTickColor':'#3a3a40','yAxisTickColor':'#3a3a40','plotColorPalette':'#f2f2f0, #8b7bff, #ff5d1a'}},'xyChart':{'width':900,'height':380,'titleFontSize':17,'plotReservedSpacePercent':55}}}%%
xychart-beta
  title "Position over time — snappy (white) · gentle (violet) · bouncy (orange)"
  x-axis "milliseconds" 0 --> 800
  y-axis "progress" 0 --> 1.3
  line [0.000, 0.097, 0.290, 0.488, 0.656, 0.782, 0.870, 0.928, 0.964, 0.985, 0.996, 1.001, 1.003, 1.003, 1.003, 1.002, 1.001, 1.001, 1.001, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000, 1.000]
  line [0.000, 0.045, 0.153, 0.292, 0.437, 0.575, 0.696, 0.797, 0.877, 0.936, 0.979, 1.007, 1.024, 1.033, 1.035, 1.034, 1.030, 1.025, 1.020, 1.015, 1.011, 1.007, 1.005, 1.002, 1.001, 1.000, 0.999, 0.999, 0.999, 0.999, 0.999, 0.999, 0.999]
  line [0.000, 0.072, 0.251, 0.483, 0.721, 0.932, 1.093, 1.197, 1.245, 1.246, 1.213, 1.160, 1.100, 1.043, 0.996, 0.962, 0.943, 0.937, 0.941, 0.953, 0.967, 0.982, 0.995, 1.006, 1.012, 1.015, 1.015, 1.013, 1.010, 1.006, 1.003, 1.000, 0.998]
```

| Token | Stiffness · damping · mass | Damping ratio ζ | Settles in | `linear()` stops | Used for |
| :-- | :-- | :-: | :-: | :-: | :-- |
| `--spring-snappy` | 420 · 36 · 1 | 0.878 | 425 ms | 22 | Buttons, icons — feedback with a whisper of overshoot |
| `--spring-gentle` | 170 · 19 · 1 | 0.729 | 763 ms | 24 | Dialogs, command menu, view transitions |
| `--spring-bouncy` | 260 · 13 · 1 | 0.403 | 1015 ms | 46 | Toasts and expressive entrances |

The tests check the closed form against an independent RK4 integrator across random springs, prove the simplification bound on random curves, evaluate the emitted CSS the way a browser would and compare it with the true motion, and prove that a spring never leaves its rest band after its computed settling time. Springs that would ring for minutes are refused with a reason — never aliased into a wrong curve.

<br />

## ◆ 4 · Literate source

<sub>[`src/lib/literate.ts`](src/lib/literate.ts) · [`src/app/source`](src/app/source) · the parser is, naturally, one of the pages</sub>

The site typesets its own modules. Top-level comments become prose — a strict Markdown subset with headings, lists, inline code and display equations — and the code beneath each becomes its listing, highlighted at build time in both themes and numbered with the file's real line numbers. Pages are generated from the files on disk; **they cannot drift**.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','primaryColor':'#161618','primaryTextColor':'#f2f2f0','primaryBorderColor':'#3a3a40','lineColor':'#8b8b92','clusterBkg':'#0b0b0c','clusterBorder':'#2a2a2f','titleColor':'#a6a6ab','edgeLabelBackground':'#0b0b0c','tertiaryTextColor':'#f2f2f0'}}}%%
flowchart LR
  subgraph IN[" "]
    IDX["<b>sourceIndex.ts</b><br/><small>15 modules · topics</small>"]:::in
    FS[("files on disk")]:::store
  end
  subgraph PARSE["parseLiterate"]
    direction TB
    LEX["template-aware lexer<br/><small>is this line inside a `…`?</small>"]:::f --> SEC["sections<br/><small>column-0 comments open one;<br/>directives stay with the code</small>"]:::f
    SEC --> PROSE["parseProse<br/><small>headings · lists · math · inline</small>"]:::f
  end
  subgraph RENDER["Render at build time"]
    direction TB
    SH["<b>Shiki</b><br/><small>github high-contrast,<br/>light + dark in one pass</small>"]:::f
    PG["<b>/source/[slug]</b><br/><small>prose ↔ code, real line numbers</small>"]:::out
    OG["<b>opengraph-image</b><br/><small>per module</small>"]:::out
    SH --> PG
  end
  IDX --> FS --> LEX
  PROSE --> PG
  SEC --> SH
  IDX --> OG

  classDef in fill:#ff5d1a,stroke:#ff5d1a,color:#0b0b0c
  classDef store fill:#161618,stroke:#8b7bff,color:#e4e0ff
  classDef f fill:#161618,stroke:#3a3a40,color:#f2f2f0
  classDef out fill:#1f1410,stroke:#ff5d1a,color:#ffd9c7
  style IN fill:#0b0b0c,stroke:#2a2a2f
```

A `//` inside an embedded shader is code, not prose — so the parser needs to know, at the end of every line, whether it is inside a template literal. A small lexer tracks exactly enough of JavaScript to answer, with a stack of contexts so templates nest to any depth. JSX closing tags are recognised, never mistaken for a regex; the keyword look-behind runs only on a slash, which made parsing 8× faster:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'15px','primaryColor':'#161618','primaryTextColor':'#f2f2f0','primaryBorderColor':'#3a3a40','lineColor':'#8b8b92','clusterBkg':'#0b0b0c','clusterBorder':'#2a2a2f','titleColor':'#a6a6ab','edgeLabelBackground':'#0b0b0c','tertiaryTextColor':'#f2f2f0'},'flowchart':{'curve':'basis','nodeSpacing':36,'rankSpacing':90,'padding':14}}}%%
flowchart LR
  START(( )):::dot --> CODE(["<b>Code</b>"]):::code
  CODE -- "quote" --> STR["String"]:::st
  STR -- "matching quote" --> CODE
  CODE -- "slash after an<br/>operator or keyword" --> RE["Regex literal"]:::st
  RE -- "slash outside<br/>a character class" --> CODE
  CODE -- "slash star" --> BLK["Block comment<br/>may span lines"]:::st
  BLK -- "star slash" --> CODE
  CODE -- "backtick" --> TPL["<b>Template</b>"]:::tpl
  TPL -- "backtick" --> CODE
  TPL -- "dollar brace" --> SUB["<b>Substitution</b><br/>counts its own braces"]:::sub
  SUB -- "closing brace<br/>at depth 0" --> TPL
  SUB -- "backtick" --> NEST["<b>Nested template</b><br/>to any depth"]:::tpl
  NEST -- "backtick" --> SUB

  classDef dot fill:#8b8b92,stroke:#8b8b92
  classDef code fill:#161618,stroke:#f2f2f0,color:#f2f2f0
  classDef st fill:#161618,stroke:#3a3a40,color:#f2f2f0
  classDef tpl fill:#ff5d1a,stroke:#ff5d1a,color:#0b0b0c
  classDef sub fill:#1c1a2e,stroke:#8b7bff,color:#e4e0ff
```

<br />

## ◆ 5 · Instruments

<sub>[`src/components/DevOverlays.tsx`](src/components/DevOverlays.tsx) · [`src/lib/vitals.ts`](src/lib/vitals.ts) · press <kbd>P</kbd> anywhere</sub>

A performance monitor that reports on the page it lives in. It reads FPS and a rolling frame-interval histogram, LCP, CLS by session windows, INP, TTFB, and Long Animation Frames with script attribution. The field reports its own telemetry: GPU API, thread, quality tier, particle count, drawing-buffer size, GPU time and learned refresh rate.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','primaryColor':'#161618','primaryTextColor':'#f2f2f0','primaryBorderColor':'#3a3a40','lineColor':'#8b8b92','clusterBkg':'#0b0b0c','clusterBorder':'#2a2a2f','titleColor':'#a6a6ab','edgeLabelBackground':'#0b0b0c','tertiaryTextColor':'#f2f2f0'}}}%%
flowchart LR
  subgraph SOURCES["Browser signals"]
    direction TB
    PO1["PerformanceObserver<br/><small>largest-contentful-paint</small>"]:::src
    PO2["PerformanceObserver<br/><small>layout-shift → session windows</small>"]:::src
    PO3["PerformanceObserver<br/><small>event → INP</small>"]:::src
    PO4["PerformanceObserver<br/><small>long-animation-frame · longtask</small>"]:::src
    RAF["requestAnimationFrame<br/><small>frame intervals</small>"]:::src
    WK["field worker<br/><small>stats every 500 ms</small>"]:::src
  end
  subgraph STORES["Stores the HUD reads"]
    direction TB
    VS[("vitals")]:::store
    FR[("frame stats<br/>p50 · p99 · histogram<br/>only while open")]:::store
    FS[("field stats")]:::store
  end
  HUD["<b>HUD</b><br/><small>sparkline · 60/120 Hz guides<br/>tier meter · worst script</small>"]:::out
  PO1 & PO2 & PO3 & PO4 --> VS
  RAF --> FR
  WK --> FS
  VS & FR & FS --> HUD

  classDef src fill:#161618,stroke:#3a3a40,color:#f2f2f0
  classDef store fill:#1c1a2e,stroke:#8b7bff,color:#e4e0ff
  classDef out fill:#ff5d1a,stroke:#ff5d1a,color:#0b0b0c
```

<details>
<summary><b>Everything else in the interface</b></summary>
<br />

| Area | Where | Notes |
| :-- | :-- | :-- |
| Command menu | `src/components/CommandMenu.tsx` | Native `<dialog>`, ARIA combobox and listbox, IME-safe keys, fuzzy ranking with highlights (`src/lib/fuzzy.ts`) |
| Theme | `src/lib/theme.ts`, `src/lib/themeScript.ts` | System, light or dark before first paint, synced across tabs via `useSyncExternalStore`; the field re-reads its colours on change |
| Shared-element transitions | `src/components/ViewTransitions.tsx` | View Transitions held open until the next App Router route commits; <kbd>←</kbd> <kbd>→</kbd> step through cases |
| Artworks and playground | `src/components/artwork`, `src/components/work` | rAF loops that write straight to the DOM, run only while visible, and expose their parameters as accessible controls |
| Colophon | `src/app/colophon` | A living spec: tokens read from the running theme, fluid type resolved at the current viewport, easing and spring plots, the field's four paths |
| Contact | `src/lib/contact.ts` | Validation shared by the client and `/api/contact`, which treats bodies as untrusted |
| SEO and feeds | `sitemap.ts`, `robots.ts`, `feed.xml/route.ts`, `src/lib/og.tsx` | Typed metadata routes, canonical URLs, JSON-LD, per-page Open Graph images, RSS |

</details>

<br />

---

<br />

## ✦ Where the work happens

Every feature is placed deliberately: paid once at build time where possible, moved off the main thread where it runs every frame, and on the main thread only when it must touch the DOM — and then only while it can be seen.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','quadrant1Fill':'#2a1608','quadrant2Fill':'#1c1a2e','quadrant3Fill':'#161618','quadrant4Fill':'#1b1b1e','quadrant1TextFill':'#ffd9c7','quadrant2TextFill':'#e4e0ff','quadrant3TextFill':'#a6a6ab','quadrant4TextFill':'#a6a6ab','quadrantPointFill':'#ff5d1a','quadrantPointTextFill':'#f2f2f0','quadrantXAxisTextFill':'#8b8b92','quadrantYAxisTextFill':'#8b8b92','quadrantInternalBorderStrokeFill':'#3a3a40','quadrantExternalBorderStrokeFill':'#3a3a40','quadrantTitleFill':'#8b8b92'},'quadrantChart':{'chartWidth':760,'chartHeight':560,'pointRadius':6,'pointLabelFontSize':14,'quadrantLabelFontSize':15}}}%%
quadrantChart
  title Cost map — how often each part runs, and where
  x-axis Once, or on demand --> Every frame
  y-axis On the main thread --> Off the main thread
  quadrant-1 Every frame, off the main thread
  quadrant-2 Paid once, never again
  quadrant-3 On demand, main thread
  quadrant-4 Every frame, only while visible
  Field simulation · GPU: [0.88, 0.92]
  Governor · worker: [0.8, 0.7]
  Spring playback · compositor: [0.64, 0.84]
  View transitions: [0.4, 0.62]
  Spring compiler · build: [0.12, 0.9]
  Literate parser · build: [0.18, 0.78]
  Shiki · build: [0.26, 0.66]
  Command ranking · keystroke: [0.24, 0.16]
  Vitals observers: [0.34, 0.32]
  HUD sparkline · while open: [0.78, 0.22]
  Artwork loops · while visible: [0.7, 0.38]
```

<br />

## ✦ Content model

Content is typed data, not markup. Case studies, posts and readable modules each generate their pages, Open Graph images, sitemap entries and command-menu results from one source of truth.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'13px','primaryColor':'#161618','primaryTextColor':'#f2f2f0','primaryBorderColor':'#3a3a40','lineColor':'#8b8b92','tertiaryColor':'#1c1c1f','attributeBackgroundColorOdd':'#161618','attributeBackgroundColorEven':'#1c1c1f','rowOdd':'#161618','rowEven':'#1c1c1f','nodeBorder':'#3a3a40','mainBkg':'#161618','edgeLabelBackground':'#0b0b0c','tertiaryTextColor':'#f2f2f0'}}}%%
erDiagram
  PORTFOLIO_PROJECT ||--|{ METRIC : reports
  PORTFOLIO_PROJECT ||--|{ PRINCIPLE : states
  PORTFOLIO_PROJECT ||--|| WORK_PAGE : "renders /work/[slug]"
  POST ||--|| BLOG_PAGE : "renders /blog/[slug]"
  POST ||--|| FEED_ITEM : "appears in /feed.xml"
  SOURCE_MODULE ||--|{ SECTION : "parsed into"
  SOURCE_MODULE }|--|{ TOPIC : "tagged with"
  SOURCE_MODULE ||--|| SOURCE_PAGE : "renders /source/[slug]"
  SECTION ||--o{ BLOCK : "prose of"

  PORTFOLIO_PROJECT {
    string slug PK
    string title
    string year
    string accent "acid | violet | blue"
    string challenge
    string idea
    string outcome
  }
  POST {
    string slug PK "content/posts/*.mdx"
    string title
    date date
    string category
    string[] tags
  }
  SOURCE_MODULE {
    string slug PK
    string path "real file on disk"
    string title
    string summary
  }
  SECTION {
    int line "first line of code"
    string code
  }
  BLOCK {
    string kind "heading | paragraph | list | pre"
    inline[] content "text | code | strong | em"
  }
```

<br />

## ✦ Quality

### The check pipeline

`npm run check` is exactly what CI runs on every pull request, with property tests searching 1,000 cases each. Times are measured locally on Apple Silicon with a warm cache:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','taskBkgColor':'#ff5d1a','taskBorderColor':'#ff5d1a','taskTextColor':'#0b0b0c','taskTextDarkColor':'#0b0b0c','taskTextOutsideColor':'#8b8b92','taskTextLightColor':'#0b0b0c','taskTextClickableColor':'#0b0b0c','activeTaskBkgColor':'#f2f2f0','activeTaskBorderColor':'#f2f2f0','doneTaskBkgColor':'#8b7bff','doneTaskBorderColor':'#8b7bff','critBkgColor':'#ff5d1a','critBorderColor':'#ff5d1a','sectionBkgColor':'#0b0b0c','altSectionBkgColor':'#121214','sectionBkgColor2':'#0b0b0c','gridColor':'#2a2a2f','titleColor':'#8b8b92','textColor':'#8b8b92','todayLineColor':'#ff5d1a'},'gantt':{'barHeight':30,'barGap':8,'topPadding':56,'leftPadding':110,'fontSize':14,'sectionFontSize':14,'numberSectionStyles':2}}}%%
gantt
  title npm run check — 13.5 s, measured
  dateFormat x
  axisFormat %S s
  section Static
    ESLint                          :done, lint, 0, 1800ms
    typegen + tsc, strict           :done, types, after lint, 1900ms
  section Tests
    55 tests                        :active, test, after types, 500ms
  section Build
    next build · 58 static pages    :crit, build, after test, 9300ms
```

### Property-based tests, without a framework

[`tests/support/property.ts`](tests/support/property.ts) is a 66-line property-testing harness built on seeded mulberry32 generators. Every failure prints its seed and input, so any failure can be replayed exactly:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'15px','primaryColor':'#161618','primaryTextColor':'#f2f2f0','primaryBorderColor':'#3a3a40','lineColor':'#8b8b92','clusterBkg':'#0b0b0c','clusterBorder':'#2a2a2f','titleColor':'#a6a6ab','edgeLabelBackground':'#0b0b0c','tertiaryTextColor':'#f2f2f0'},'flowchart':{'curve':'basis','nodeSpacing':40,'rankSpacing':44,'padding':14}}}%%
flowchart TB
  SEED(["<b>mulberry32</b>( PROPERTY_SEED )"]):::in --> GEN["<b>generate an input</b><br/>a spring · a curve · a label · a stream of frames"]:::f
  GEN --> CHK{{"does the property hold?"}}:::q
  CHK -- "yes — next of PROPERTY_RUNS" --> GEN
  CHK -- "every run passed" --> OK(["✓ pass"]):::ok
  CHK -- "no" --> FAIL["<b>fail with a replayable report</b><br/>run 15/40 · PROPERTY_SEED=24301 · input · message"]:::bad
  FAIL -. "PROPERTY_SEED=24301 npm test" .-> SEED

  classDef in fill:#ff5d1a,stroke:#ff5d1a,color:#0b0b0c
  classDef f fill:#161618,stroke:#3a3a40,color:#f2f2f0
  classDef q fill:#161618,stroke:#ff5d1a,color:#f2f2f0
  classDef ok fill:#1c1a2e,stroke:#8b7bff,color:#e4e0ff
  classDef bad fill:#2a1608,stroke:#ff5d1a,stroke-width:2px,color:#ffd9c7
```

It has earned its place. At 1,000 runs it found a 17.7-second spring whose compiled stops were 0.0066 off the true motion, because percentages printed to two decimals could not resolve 1 ms on a long curve. Stop precision now scales with duration.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','pieTitleTextColor':'#8b8b92','pieSectionTextColor':'#0b0b0c','pieLegendTextColor':'#8b8b92','pieStrokeColor':'#0b0b0c','pieOuterStrokeColor':'#3a3a40','pieOpacity':'1','pieTitleTextSize':'18px','pieSectionTextSize':'14px','pieLegendTextSize':'14px','pie1':'#ff5d1a','pie2':'#ff7a3d','pie3':'#ff9761','pie4':'#8b7bff','pie5':'#a597ff','pie6':'#c0b5ff','pie7':'#f2f2f0','pie8':'#cfcfd2','pie9':'#a6a6ab','pie10':'#8b8b92'}}}%%
pie showData
  title 55 tests by suite
  "literate · lexer & parser" : 10
  "governor · simulated devices" : 9
  "loop · fake GPU & clock" : 9
  "spring · RK4 & CSS oracle" : 9
  "fuzzy ranking" : 5
  "color" : 3
  "contact validation" : 3
  "format" : 3
  "keyboard" : 2
  "vitals" : 2
```

```bash
PROPERTY_SEED=24301 npm test     # replay a reported failure exactly
PROPERTY_RUNS=5000 npm test      # search harder (CI runs 1,000 per property)
```

<br />

## ✦ Benchmarks

`npm run bench` warms up, times in batches, and reports the median and p10–p90 (Apple Silicon, Node 22):

| Hot path | Median | |
| :-- | --: | :-- |
| Compile a spring to `linear()` — solve, 1 ms sampling, simplify | **≈ 0.4 ms** | runs at build time, once per token |
| Simplify a 1,000-point curve | **≈ 0.06 ms** | vertical-error RDP, iterative |
| Governor, 10,000 frame samples | **≈ 2.3 ms** | ≈ 0.23 µs per frame |
| Parse every `/source` module, ≈ 2,600 lines | **≈ 5 ms** | was 42 ms — see below |
| Rank 5 commands for 4 queries | **≈ 4 µs** | per keystroke |

> [!TIP]
> The harness paid for itself on day one: it exposed a quadratic look-behind in the literate lexer, which ran a keyword scan on every character instead of only on a slash. Fixing it made `/source` parsing **8× faster**.

<br />

## ✦ Accessibility

Audited with axe-core 4.11 on **14 routes, in light and dark: 0 violations**. axe-core comes with `eslint-plugin-jsx-a11y`, so nothing extra was fetched. The audit caught low-contrast comment tokens in the dark code theme, which now uses GitHub's high-contrast theme in both modes. It also caught labelled meter elements that had no role.

- Every loop, transition and morph stops under `prefers-reduced-motion`; the field renders one still
- Keyboard-first: command menu, case-study stepping, HUD and grid all have shortcuts and visible focus
- Native `<dialog>` and ARIA combobox semantics: no div soup
- Progressive: without JavaScript nothing is hidden; without a GPU API nothing is missing

<br />

## ✦ Budgets

| Budget | Target | Measured, production build, 2× display |
| :-- | :-- | :-- |
| Largest Contentful Paint | < 1.0 s | **≈ 100 ms** |
| Cumulative Layout Shift | 0 | **0** |
| Long animation frames on load | 0 | **0** |
| Field frame rate at 65,536 particles | 60 fps | **60 fps**, p99 ≈ 17.5 ms |
| Field GPU time | < ½ frame | **≈ 2–3.5 ms** |
| Home route page JavaScript | < 10 kB | **5.5 kB** |
| Field code, both backends and shaders | < 16 kB gz | **≈ 11 kB**, fetched by the worker on idle |
| Lighthouse, desktop | 100 in every category | — |

<br />

## ✦ Codebase

<sub>Lines in tracked TypeScript, TSX, SCSS and MDX.</sub>

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','textColor':'#8b8b92'},'sankey':{'width':900,'height':460,'showValues':true,'linkColor':'source','nodeAlignment':'left'}}}%%
sankey-beta
Commonline,src/styles,3864
Commonline,src/components,2524
Commonline,src/lib/field,1880
Commonline,src/app,1727
Commonline,src/lib,1563
Commonline,tests,831
Commonline,"scripts, content",101
src/lib/field,"WebGPU: webgpu, wgsl",600
src/lib/field,"WebGL2: renderer, shaders",613
src/lib/field,"Loop: loop, governor",466
src/lib/field,"Contract: backend, select, protocol",152
src/lib/field,"Glue: worker, stats",49
src/styles,_instruments.scss,888
src/styles,_home.scss,630
src/styles,_pages.scss,612
src/styles,other partials,1734
```

<details>
<summary><b>Repository map</b></summary>
<br />

```
src/
├─ app/                  App Router: pages, metadata routes, OG images, /api/contact, /feed.xml
│  ├─ source/            literate source pages, generated from files on disk
│  └─ colophon/          the living spec
├─ components/           Field, HUD, command menu, view transitions, artworks
├─ lib/
│  ├─ field/             the GPU particle field
│  │  ├─ backend.ts      the renderer contract
│  │  ├─ select.ts       WebGPU first, WebGL2 second
│  │  ├─ webgpu.ts       WebGPU renderer          ┐
│  │  ├─ wgsl.ts         WGSL shaders             ┘ compute path
│  │  ├─ renderer.ts     WebGL2 renderer          ┐
│  │  ├─ shaders.ts      GLSL ES 3.00 shaders     ┘ transform-feedback path
│  │  ├─ loop.ts         frame loop and lifecycle state machine
│  │  ├─ governor.ts     adaptive quality
│  │  ├─ protocol.ts     typed messages across the thread boundary
│  │  └─ field.worker.ts worker entry
│  ├─ spring.ts          closed-form springs → CSS linear()
│  ├─ literate.ts        comments → prose, template-aware lexer
│  ├─ vitals.ts          LCP · CLS · INP · TTFB · LoAF
│  └─ fuzzy.ts           command ranking
└─ styles/               SCSS tokens and partials
tests/                   node:test suites + property harness
scripts/bench.ts         micro-benchmarks
content/posts/           MDX
```

</details>

<br />

## ✦ History

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','cScale0':'#ff5d1a','cScale1':'#8b7bff','cScale2':'#f2f2f0','cScaleLabel0':'#0b0b0c','cScaleLabel1':'#0b0b0c','cScaleLabel2':'#0b0b0c','primaryTextColor':'#8b8b92'}}}%%
timeline
  title From portfolio to proof
  section October 2026
    Redesign : Systematic, minimal design language
             : Proof-of-craft layer — live vitals, instruments, transitions, playground
  section December 2026 · the field
    GPU field : Curl-noise particles by WebGL2 transform feedback, off the main thread
              : Quality governor with learned refresh and exponential backoff
    Literate source : Modules typeset from their own comments
                    : Open Graph cards per module · RSS · CI
  section December 2026 · the second backend
    WebGPU : Compute-shader backend behind one renderer contract
           : Loop tested with a fake GPU and a fake clock
    Rigour : Benchmarks — lexer 8× faster
           : Hardened across engines · axe-clean in both themes
           : Four rendering paths, runnable from the colophon
```

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'13px','git0':'#3a3a40','git1':'#ff5d1a','git2':'#8b7bff','gitBranchLabel0':'#f2f2f0','gitBranchLabel1':'#0b0b0c','gitBranchLabel2':'#0b0b0c','commitLabelColor':'#f2f2f0','commitLabelBackground':'#161618','commitLabelFontSize':'12px','gitInv0':'#f2f2f0','gitInv1':'#0b0b0c','gitInv2':'#0b0b0c','tagLabelColor':'#0b0b0c','tagLabelBackground':'#f2f2f0','tagLabelBorder':'#f2f2f0'},'gitGraph':{'mainBranchName':'main','showCommitLabel':true,'rotateCommitLabel':true}}}%%
gitGraph
  commit id: "4003b9c"
  branch redesign/systematic-minimal
  checkout redesign/systematic-minimal
  commit id: "redesign"
  commit id: "proof-of-craft"
  commit id: "field + source"
  commit id: "CI · RSS"
  commit id: "architecture docs"
  commit id: "density ink"
  commit id: "OG cards"
  commit id: "WebGPU" type: HIGHLIGHT tag: "two backends"
  commit id: "benchmarks"
  commit id: "WebGPU docs"
  commit id: "hardening"
  commit id: "four paths" tag: "today"
```

<sub>Every described commit on the feature branch; automated snapshot commits are omitted.</sub>

<br />

---

<div align="center">

<br />

**No UI kit. No animation library. No 3D engine.**<br />
<sub>Next.js, React and SCSS — and below them, the platform, written by hand.</sub>

<br />

<sub>Case studies in `src/lib/portfolioProjects.ts` · home copy in `src/lib/homeContent.ts` · posts in `content/posts` · readable modules in `src/lib/sourceIndex.ts`</sub>

<br />

<sub>[MIT](LICENSE) · © 2025 Hwan</sub>

</div>
