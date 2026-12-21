<a id="top"></a>

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/hero-dark.svg">
  <img src="docs/media/hero-light.svg" width="100%" alt="Commonline Studio, Mk.02 React WebStudio. The tagline “Make complexity feel inevitable.” over curl-noise flow lines stirred by a pointer, the particle field from the site’s hero.">
</picture>

<br>

**A design-engineering portfolio built with Next.js 15 and React 19, whose hero is a 65,536-particle GPU simulation and whose every claim links to the code that makes it true.**

<br>

[![CI](https://github.com/667700996/Mk.02-React-WebStudio/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/667700996/Mk.02-React-WebStudio/actions/workflows/ci.yml)
[![Next.js 15.5](https://img.shields.io/badge/Next.js-15.5-111112?logo=nextdotjs&logoColor=white)](package.json)
[![React 19.1](https://img.shields.io/badge/React-19.1-111112?logo=react&logoColor=61DAFB)](package.json)
[![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-111112?logo=typescript&logoColor=3178C6)](tsconfig.json)
[![WebGPU + WebGL2](https://img.shields.io/badge/GPU-WebGPU_%2B_WebGL2-ff5d1a)](src/lib/field)
[![MIT](https://img.shields.io/badge/license-MIT-4f4f55)](LICENSE)

<br>

<table>
  <tr>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/particles-dark.svg"><img src="docs/media/metrics/particles-light.svg" width="200" alt="65,536 particles on the GPU, simulated per frame"></picture></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/paths-dark.svg"><img src="docs/media/metrics/paths-light.svg" width="200" alt="4 rendering paths: WebGPU or WebGL2, in a worker or on the main thread"></picture></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/tests-dark.svg"><img src="docs/media/metrics/tests-light.svg" width="200" alt="55 tests, with 1,000 property runs per property in CI"></picture></td>
  </tr>
  <tr>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/axe-dark.svg"><img src="docs/media/metrics/axe-light.svg" width="200" alt="0 axe-core violations across 15 routes in both themes"></picture></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/js-dark.svg"><img src="docs/media/metrics/js-light.svg" width="200" alt="5.5 kB of page JavaScript on the home route, production build"></picture></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/deps-dark.svg"><img src="docs/media/metrics/deps-light.svg" width="200" alt="8 runtime dependencies, no UI or animation kit"></picture></td>
  </tr>
</table>

**[Demo](#-demo)** · **[Gallery](#-gallery)** · **[Quick start](#-quick-start)** · **[Architecture](#-architecture)** · **[Deep dives](#-1--a-gpu-particle-field-off-the-main-thread)** · **[Performance](#-performance)** · **[Quality](#-quality)** · **[The Mk series](#-the-mk-series)**

</div>

<br>

Commonline Studio is the portfolio site of an independent design-engineering practice in Seoul. Its hero is a particle field computed on the GPU, its motion comes from physical springs compiled to CSS, and its source modules are typeset on the site itself.

This README is for two readers. People evaluating the work can stay in the demo and the gallery. Engineers can follow any claim down to a file, a line and the test that keeps it true.

Every number below was measured for this README, and the environment is given next to each one.

<br>

<details>
<summary><b>Contents</b></summary>

<br>

| Showcase | Use it | How it works | Proof | Project |
| :-- | :-- | :-- | :-- | :-- |
| [Demo](#-demo) | [Quick start](#-quick-start) | [Architecture](#-architecture) | [Performance](#-performance) | [Design decisions](#-design-decisions) |
| [Gallery](#-gallery) | [Installation](#-installation) | [◆ 1 GPU field](#-1--a-gpu-particle-field-off-the-main-thread) | [Quality](#-quality) | [Lineage](#-lineage) |
| [At a glance](#-at-a-glance) | [Usage](#-usage) | [◆ 2 Governor](#-2--a-quality-governor-not-a-guess) | [Accessibility](#-accessibility) | [Codebase](#-codebase) |
| [Why](#-why) | [Reference](#-reference) | [◆ 3 Springs](#-3--springs-compiled-to-css) | | [Development](#-development) |
| | [FAQ](#-faq-and-troubleshooting) | [◆ 4 Literate source](#-4--literate-source) | | [History](#-history) · [Roadmap](#-roadmap) |
| | [Glossary](#-glossary) | [◆ 5 Instruments](#-5--instruments) | | [Mk series](#-the-mk-series) · [License](#-license-and-credits) |
| | | [Data model](#-data-model) | | |

</details>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/divider-dark.svg"><img src="docs/media/divider-light.svg" width="100%" alt=""></picture>

## ✦ Demo

Nine seconds of the home page in a production build. The pointer drags a vortex through 65,536 particles, and the trails fade at the same rate whatever the refresh rate.

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/field-demo-dark.webp">
  <img src="docs/media/field-demo-light.webp" width="100%" alt="Screen recording of the home page: the headline “Make complexity feel inevitable.” over a fine grain of particles whose trails swirl around the moving pointer. The caption at the bottom right reads “Field 65,536 particles, WebGPU compute, off main thread” with the live GPU time.">
</picture>
<sub>Recorded from <code>npm start</code> in headless Chrome 159 on an Apple M4 (1280×720, 2× density), 20 fps WebP. The caption in the corner is live. It is the site’s own <a href="src/components/FieldCaption.tsx"><code>FieldCaption</code></a>.</sub>
</div>

> [!NOTE]
> The field is meant to stay faint behind the text, so a 960-pixel recording undersells it. Open the site and press <kbd>P</kbd> for the live numbers.

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ Gallery

Real screenshots of the production build at 1440×900, 2× density, in both themes. GitHub shows the set that matches your theme.

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/home-dark.webp"><img src="docs/media/home-light.webp" alt="Home page: the headline, a four-column status row with availability, location, coordinates and local time, and the live field caption"></picture><br><sub><b>Home.</b> The particle field runs behind the headline. Its caption reports the backend, the thread and the GPU time.</sub></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/hud-dark.webp"><img src="docs/media/hud-light.webp" alt="Home page with the performance HUD open on the left: 60 fps, a frame-interval histogram, LCP, CLS, INP, TTFB, long frames, JS bytes, DOM size, and the field's backend, particles, buffer size and GPU time"></picture><br><sub><b>HUD (<kbd>P</kbd>).</b> Frame histogram, Web Vitals for this visit, and field telemetry.</sub></td>
  </tr>
  <tr>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/command-menu-dark.webp"><img src="docs/media/command-menu-light.webp" alt="Command menu open with the query “gov”, showing the source module “Quality governor”, the action “Toggle layout grid” and the page “Colophon”, grouped by Source, Actions and Navigate"></picture><br><sub><b>Command menu (<kbd>⌘</kbd> <kbd>K</kbd>).</b> Fuzzy ranking across source modules, actions and pages.</sub></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/home-work-dark.webp"><img src="docs/media/home-work-light.webp" alt="Selected work section: “Three systems. Three kinds of complexity.” with the HALO orbital artwork and its case-study summary"></picture><br><sub><b>Selected work.</b> Three concept case studies, each with its own generative artwork.</sub></td>
  </tr>
  <tr>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/case-study-dark.webp"><img src="docs/media/case-study-light.webp" alt="HALO case study: a spatial mission interface with orbits drawn around a central body and a labelled object OBJ-07"></picture><br><sub><b>Case study.</b> <kbd>←</kbd> <kbd>→</kbd> step between cases with shared-element view transitions.</sub></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/colophon-springs-dark.webp"><img src="docs/media/colophon-springs-light.webp" alt="Colophon section “Springs, compiled to CSS” with three plotted springs, Snappy, Gentle and Bouncy, each with stiffness, damping, mass, damping ratio, settling time, overshoot and stop count"></picture><br><sub><b>Colophon: springs.</b> Each token plotted from its closed form, with its <code>linear()</code> stops.</sub></td>
  </tr>
  <tr>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/colophon-field-dark.webp"><img src="docs/media/colophon-field-light.webp" alt="Colophon section about the field, describing two APIs and two threads behind one contract, with buttons to run each rendering path"></picture><br><sub><b>Colophon: field.</b> Four rendering paths, each one link away.</sub></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/source-module-dark.webp"><img src="docs/media/source-module-light.webp" alt="Literate source page for the WebGPU renderer: prose on the left, highlighted TypeScript on the right with line numbers"></picture><br><sub><b>Literate source.</b> <code>/source/field-webgpu</code>, rendered from the file on disk at build time.</sub></td>
  </tr>
  <tr>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/source-index-dark.webp"><img src="docs/media/source-index-light.webp" alt="Source index listing the fifteen modules in reading order with summaries and sizes"></picture><br><sub><b>Source index.</b> Fifteen modules in reading order.</sub></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/home-system-dark.webp"><img src="docs/media/home-system-light.webp" alt="Home page system section describing the design system's principles"></picture><br><sub><b>System.</b> The design system, as it appears on the home page.</sub></td>
  </tr>
  <tr>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/about-dark.webp"><img src="docs/media/about-light.webp" alt="About page headline “I design systems you can feel.” with three principles below"></picture><br><sub><b>About.</b></sub></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/blog-post-dark.webp"><img src="docs/media/blog-post-light.webp" alt="A blog post page with its title, date, reading time and body text"></picture><br><sub><b>Insights.</b> MDX posts with build-time highlighting, also published as RSS.</sub></td>
  </tr>
</table>

<details>
<summary>One more: the contact page</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/contact-dark.webp"><img src="docs/media/contact-light.webp" width="100%" alt="Contact page with a form for name, email, company, reason and message"></picture>

The form validates on both sides with one shared function ([`src/lib/contact.ts`](src/lib/contact.ts)). The API route deliberately answers **501** until a delivery provider is connected (see [Reference](#contact-api)).

</details>

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ At a glance

The site is six systems. Five are custom engines, each with its own module and tests. The sixth is the content layer they serve.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','git0':'#ff5d1a','gitBranchLabel0':'#111112','cScale1':'#ffe3d6','cScale2':'#f4f4f2','cScale3':'#ffe3d6','cScale4':'#f4f4f2','cScale5':'#ffe3d6','cScale6':'#f4f4f2','cScaleLabel1':'#111112','cScaleLabel2':'#111112','cScaleLabel3':'#111112','cScaleLabel4':'#111112','cScaleLabel5':'#111112','cScaleLabel6':'#111112'}}}%%
mindmap
  root((Commonline))
    GPU field
      WebGPU compute
      WebGL2 transform feedback
      OffscreenCanvas worker
      Curl of simplex noise
    Quality governor
      Learned refresh rate
      Five tiers
      Exponential backoff
    Springs
      Closed-form solver
      Curve simplification
      CSS linear easing
    Literate source
      Fifteen modules
      Template-aware lexer
      Build-time highlighting
    Instruments
      Web Vitals HUD
      Frame histogram
      Command menu
      Grid overlay
    Content
      Three case studies
      Three posts and RSS
      Generated social cards
```

| | System | Where | What it proves | Tests |
| :-: | :-- | :-- | :-- | :-: |
| <img src="docs/media/icons/field.svg" width="20" alt=""> | GPU particle field | [`src/lib/field/`](src/lib/field) | 65,536 particles at 60 fps, with the main thread kept free | [9](tests/loop.test.ts) |
| <img src="docs/media/icons/governor.svg" width="20" alt=""> | Quality governor | [`governor.ts`](src/lib/field/governor.ts) | Picks quality by measuring frames, never by sniffing the device | [9](tests/governor.test.ts) |
| <img src="docs/media/icons/spring.svg" width="20" alt=""> | Springs → CSS | [`spring.ts`](src/lib/spring.ts) | Physical motion with zero animation JavaScript per frame | [9](tests/spring.test.ts) |
| <img src="docs/media/icons/source.svg" width="20" alt=""> | Literate source | [`literate.ts`](src/lib/literate.ts) | The site documents its own code, and the pages cannot drift from it | [10](tests/literate.test.ts) |
| <img src="docs/media/icons/instruments.svg" width="20" alt=""> | Instruments | [`vitals.ts`](src/lib/vitals.ts), [`DevOverlays.tsx`](src/components/DevOverlays.tsx) | Performance is shown live, never just asserted | [2](tests/vitals.test.ts) + [5](tests/fuzzy.test.ts) + [2](tests/keyboard.test.ts) |

## ✦ Why

A portfolio claims craft, and a claim is easy to make. This one is built so that each claim can be checked by running something.

| The usual claim | Here, it is | Check it |
| :-- | :-- | :-- |
| "Performant" | A live HUD with a frame histogram and Web Vitals for your own visit | Press <kbd>P</kbd> on any page |
| "Attention to motion" | Springs solved in closed form, compiled to CSS `linear()` at build time | [`/colophon`](src/app/colophon/page.tsx), [`spring.ts`](src/lib/spring.ts) |
| "Engineering depth" | Two complete GPU backends behind one contract, chosen at runtime | `/?field=webgl2`, `/?field=main` |
| "Clean code" | Fifteen modules typeset on the site, parsed straight from disk | [`/source`](src/lib/sourceIndex.ts) |
| "Tested" | 55 tests; property tests with replayable seeds; RK4 and CSS oracles | `npm test`, [`tests/`](tests) |
| "Accessible" | axe-core 4.11: 0 violations on 15 routes × 2 themes; reduced motion respected everywhere | [Accessibility](#-accessibility) |
| "Lightweight" | 8 runtime dependencies; 5.5 kB of page JS on the home route | [`package.json`](package.json), [Performance](#-performance) |

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ Quick start

You need **Node 22.18 or newer**. The test and benchmark scripts run `.ts` files with Node's built-in type stripping.

```bash
git clone https://github.com/667700996/Mk.02-React-WebStudio.git
cd Mk.02-React-WebStudio
npm ci
npm run dev          # → http://localhost:3000
```

Then press <kbd>P</kbd> for the HUD, <kbd>⌘</kbd> <kbd>K</kbd> for the command menu and <kbd>G</kbd> for the grid.

## ✦ Installation

<details>
<summary><b>Requirements, production build and offline notes</b></summary>

<br>

| Requirement | Why |
| :-- | :-- |
| **Node ≥ 22.18** | `npm test` and `npm run bench` execute TypeScript directly (`node --test "tests/**/*.test.ts"`). Next 15.5 alone would accept Node 18.18+, but the full `npm run check` needs 22.18. CI uses Node 22. `package.json` declares no `engines` field. |
| npm (the lockfile is `package-lock.json`) | `npm ci` reproduces the exact tree, as CI does |
| Network access **during `next build`** | the social-card routes fetch the Geist fonts from Google Fonts at build time ([`src/lib/og.tsx`](src/lib/og.tsx)) |
| A browser with WebGPU or WebGL2, for the field | without either, the page is complete and the field is simply absent |

```bash
npm ci               # exact dependency tree from package-lock.json
npm run build        # prerenders all 58 pages
npm start            # serves the production build on http://localhost:3000
```

> [!WARNING]
> **The build fails without network access.** The code comment in `og.tsx` says offline builds fall back to a default face. In practice, `next/og` stops with `Error: No fonts are loaded` when every font fetch fails, and the whole build exits. This happened once in CI (run on `b489d753`). See [FAQ](#-faq-and-troubleshooting).

</details>

## ✦ Usage

Everything below works on the running site, development or production.

| Keys | Where | Action |
| :-- | :-- | :-- |
| <kbd>⌘</kbd> <kbd>K</kbd> · <kbd>Ctrl</kbd> <kbd>K</kbd> · <kbd>/</kbd> | anywhere | Open the command menu |
| <kbd>↑</kbd> <kbd>↓</kbd> · <kbd>Alt</kbd> <kbd>Home</kbd> / <kbd>End</kbd> · <kbd>Enter</kbd> · <kbd>Esc</kbd> | command menu | Move · jump to first or last · open · close |
| <kbd>P</kbd> | anywhere | Performance HUD |
| <kbd>G</kbd> | anywhere | 12-column grid and 8-pt rhythm overlay |
| <kbd>←</kbd> <kbd>→</kbd> | case studies | Previous or next case |
| Arrow keys | theme switch, artwork playground | Move within the control group |
| <kbd>Esc</kbd> | mobile navigation | Close the menu |

Global shortcuts stay quiet while you type in a field or a dialog is open ([`isTypingContext`](src/lib/keyboard.ts)). Letter shortcuts also work on non-Latin keyboard layouts, because they fall back to the physical key ([`tests/keyboard.test.ts`](tests/keyboard.test.ts)).

| URL | Field runs as |
| :-- | :-- |
| `/` | WebGPU if available, else WebGL2; in a worker if `OffscreenCanvas` transfer is available, else on the main thread |
| `/?field=webgpu` | WebGPU first (the default order) |
| `/?field=webgl2` | WebGL2, in the worker |
| `/?field=main` | the default backend, on the main thread |
| `/?field=webgl2,main` | WebGL2, on the main thread |

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ Architecture

Four places do work: the build, the main thread, a worker and the GPU. Each piece of state has exactly one of them as its owner.

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','textColor':'#78787e','titleColor':'#78787e','archEdgeColor':'#8b8b92','archEdgeArrowColor':'#8b8b92','archGroupBorderColor':'#8b8b92'}}}%%
architecture-beta
  group build(server)[Build time]
  service pages(disk)[58 prerendered pages] in build
  service tokens(disk)[Spring tokens in CSS] in build

  group browser(internet)[Browser]
  group main(server)[Main thread] in browser
  service ui(server)[React UI and HUD] in main
  service field(server)[Field component] in main

  group worker(server)[Worker] in browser
  service loop(server)[Loop and governor] in worker

  group gpu(database)[GPU] in browser
  service particles(database)[Particle buffer] in gpu
  service canvas(disk)[OffscreenCanvas] in gpu

  pages:R --> L:ui
  tokens:B --> T:pages
  ui:B --> T:field
  field:R --> L:loop
  loop:R --> L:particles
  particles:B --> T:canvas
```

<details>
<summary>Static fallback for this diagram</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/architecture-dark.svg"><img src="docs/media/diagrams/architecture-light.svg" alt="Architecture diagram as a static image"></picture>

</details>

| Owner | Owns | Never touches |
| :-- | :-- | :-- |
| **Build** (`next build`) | pages, posts, literate source, social cards, spring easings | anything per visit |
| **Main thread** | the DOM, React state, input events, the HUD | particle state, GPU calls (in the worker path) |
| **Worker** ([`field.worker.ts`](src/lib/field/field.worker.ts)) | the frame loop, the governor, the GPU context | the DOM |
| **GPU** | every particle: 65,536 × 16 B = 1 MiB that the CPU never reads back | |

The two threads talk only in the typed messages of [`protocol.ts`](src/lib/field/protocol.ts). This is the boot sequence; the field waits for the browser to go idle, so it never competes with first paint:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','actorBkg':'#f4f4f2','actorBorder':'#8b8b92','actorTextColor':'#111112','actorLineColor':'#8b8b92','signalColor':'#8b8b92','signalTextColor':'#78787e','labelBoxBkgColor':'#f4f4f2','labelBoxBorderColor':'#8b8b92','labelTextColor':'#111112','loopTextColor':'#78787e','noteBkgColor':'#ffe3d6','noteBorderColor':'#ff5d1a','noteTextColor':'#111112','activationBkgColor':'#ffe3d6','activationBorderColor':'#ff5d1a','sequenceNumberColor':'#111112'}}}%%
sequenceDiagram
  autonumber
  participant P as Page (prerendered)
  participant F as Field.tsx
  participant W as field.worker.ts
  participant G as GPU
  P->>F: hydrated
  F->>F: requestIdleCallback, timeout 2.5 s
  F->>W: init · OffscreenCanvas (transferred) · size · theme · tier
  W->>G: createRenderer: WebGPU, else WebGL2
  alt a renderer starts
    W-->>F: ready · api · gpuTimer · capacity
    loop every animation frame while visible
      W->>G: frame(time, dt, pointer)
      G-->>W: GPU time, when timer queries exist
    end
    W-->>F: stats every 500 ms
  else the worker has no GPU context
    W-->>F: unsupported
    F->>F: retry once on the main thread, fresh canvas
  end
  F->>W: resize · pointer · theme · motion · visible · dispose
```

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ◆ 1 · A GPU particle field, off the main thread

**Motivation.** A hero animation is usually a video or a canvas loop on the main thread, and both cost the page something: bytes, or input latency. This one is computed where pixels are made, and it keeps the main thread free.

**Principle.** Each particle is advected by the curl of a scalar potential built from two octaves of 3D simplex noise[^gustavson], with time as the third axis. A curl field is divergence-free, so particles neither clump nor thin out:

$$
\psi(\mathbf{p},t)=\operatorname{snoise}(0.62\,\mathbf{p},\;0.05\,t)+0.28\,\operatorname{snoise}(1.7\,\mathbf{p}+17,\;0.09\,t),\qquad
\mathbf{v}=0.06\left(\frac{\partial\psi}{\partial y},\;-\frac{\partial\psi}{\partial x}\right)
$$

The derivatives are central differences with $e=0.0035$. The pointer adds a vortex with a Gaussian falloff $f=e^{-\lvert\mathbf{d}\rvert^{2}/0.045}\,s$, where $\mathbf{d}$ is the offset from the pointer and $s$ its eased-in strength:

$$
\mathbf{v}\;\leftarrow\;\mathbf{v}+f\left(2.4\,\mathbf{d}^{\perp}+0.6\,\mathbf{d}+0.35\,\mathbf{v}_{\text{pointer}}\right)
$$

Each particle lives $\operatorname{mix}(5,11,\operatorname{fract}(7.31\cdot\text{seed}))$ seconds, then respawns at a PCG-hashed position[^pcg] ([`wgsl.ts:105-145`](src/lib/field/wgsl.ts#L105-L145), [`shaders.ts:117-150`](src/lib/field/shaders.ts#L117-L150)).

Trails come from persistence, not geometry. Every frame dims the previous one by a per-second factor and subtracts a floor:

$$
c' = \max\!\left(c\cdot p^{\,\Delta t}-\tfrac{1.5}{255},\;0\right),\qquad p = 0.1
$$

Raising $p$ to $\Delta t$ makes the fade identical at 60 Hz and 120 Hz. The floor matters because multiplication alone stalls in an 8-bit target: a texel of 1/255 times 0.99 rounds back to 1/255, and ghosts never clear. Ink per particle is normalised by on-screen density, so a phone and an ultrawide display look equally dense:

$$
\text{opacity}=\min\!\left(0.2,\;0.11\left(\frac{\rho_{\text{ref}}}{\rho}\right)^{0.75}\right),\qquad \rho_{\text{ref}}=\frac{16384}{1440\times 900}
$$

**Choosing a path.** A canvas accepts exactly one kind of context for its whole life. So WebGPU takes the context only after it holds a device and every pipeline has compiled, and a refusal anywhere still leaves the canvas free for WebGL2 ([`select.ts`](src/lib/field/select.ts)):

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#78787e','edgeLabelBackground':'#f4f4f2','textColor':'#78787e'}}}%%
flowchart TD
  idle(["browser idle"]) --> transfer{{"OffscreenCanvas transfer<br/>and Worker available,<br/>main not forced?"}}
  transfer -- yes --> worker["worker thread"]
  transfer -- no --> main["main thread"]
  worker --> pick
  main --> pick
  pick{{"?field=webgl2 ?"}} -- no --> gpu["WebGPU: adapter → device →<br/>async pipelines → context"]
  pick -- yes --> gl["WebGL2: context → programs →<br/>transform feedback buffers"]
  gpu -- "refused anywhere" --> gl
  gpu -- ok --> run(["running"]):::sig
  gl -- ok --> run
  gl -- "no context" --> retry{{"in the worker and<br/>not yet retried?"}}
  retry -- yes --> main
  retry -- no --> none(["field absent, page complete"]):::soft
  classDef sig fill:#ff5d1a,stroke:#ff5d1a,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff5d1a,color:#111112
```

**Implementation.** Both backends draw the same picture in different shapes. WebGPU updates particles **in place** in one storage buffer with a 256-wide compute workgroup and draws them as instanced quads, because WebGPU has no point size. WebGL2 ping-pongs two buffers through transform feedback with rasterization off:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#78787e','edgeLabelBackground':'#f4f4f2','textColor':'#78787e'}}}%%
block-beta
  columns 5
  h1["WebGPU · one command buffer"]:5
  a1["write uniforms<br/>144 B"] a2["compute pass<br/>simulate in place<br/>⏱ timestamp 0"] a3["render pass<br/>fade previous trail"] a4["same pass<br/>instanced quads<br/>⏱ timestamp 1"] a5["copyTextureToTexture<br/>→ canvas"]
  h2["WebGL2 · four passes"]:5
  b1["set uniforms"] b2["1 · simulate<br/>transform feedback<br/>RASTERIZER_DISCARD"] b3["2 · persist<br/>fade into the other<br/>framebuffer"] b4["3 · deposit<br/>points, premultiplied"] b5["4 · present<br/>blitFramebuffer"]
  classDef sig fill:#ff5d1a,stroke:#ff5d1a,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff5d1a,color:#111112
  class h1,h2 soft
  class a2,b2 sig
```

<details>
<summary>Static fallback for this diagram</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/frame-anatomy-dark.svg"><img src="docs/media/diagrams/frame-anatomy-light.svg" alt="Frame anatomy diagram as a static image"></picture>

</details>

Uniform blocks are laid out by hand to WGSL's alignment rules, where a `vec4f` must start on a 16-byte boundary. They are written through one `ArrayBuffer` with `Float32Array` and `Uint32Array` views, so integers keep their bit patterns. This is the simulation block, 32 bits per row ([`wgsl.ts:86-98`](src/lib/field/wgsl.ts#L86-L98)); the other blocks are in [`docs/field-uniforms.md`](docs/field-uniforms.md):

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','primaryTextColor':'#111112','textColor':'#78787e','packet':{'blockFillColor':'#f4f4f2','blockStrokeColor':'#8b8b92','labelColor':'#111112','titleColor':'#78787e','startByteColor':'#78787e','endByteColor':'#78787e'}}}}%%
packet-beta
  title struct Simulation · 64 bytes · @group(0) @binding(0)
  0-31: "time · f32"
  32-63: "dt · f32"
  64-95: "aspect · f32"
  96-127: "count · u32"
  128-255: "pointer · vec4f (xy, strength)"
  256-383: "velocity · vec4f (xy per second)"
  384-415: "frame · u32"
  416-511: "padding to 16-byte multiple"
```

<details>
<summary>Static fallback for this diagram</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/simulation-packet-dark.svg"><img src="docs/media/diagrams/simulation-packet-light.svg" alt="Simulation uniform byte layout as a static image"></picture>

</details>

The loop, the governor and the page talk only to one interface. The GPU API underneath is a runtime detail, not a fork in the code ([`backend.ts`](src/lib/field/backend.ts)):

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','textColor':'#78787e','classText':'#111112'}}}%%
classDiagram
  direction LR
  class FieldRenderer {
    <<interface>>
    +api FieldApi
    +capacity number
    +gpuTimer boolean
    +lost boolean
    +count number
    +resolution readonly tuple
    +maxDimension number
    +setCount(count) void
    +setColors(colors) void
    +setOpacity(opacity) void
    +resize(width, height) void
    +frame(input) gpuMs or null
    +dispose() void
  }
  class WebGPURenderer {
    webgpu.ts
    compute 256 · storage buffer
    timestamp-query · device.lost
  }
  class WebGL2Renderer {
    renderer.ts
    transform feedback ping-pong
    EXT_disjoint_timer_query_webgl2
  }
  class FieldLoop {
    loop.ts
    +handle(ToField) void
    emits FromField
  }
  class Governor {
    governor.ts
    +tier number
    +refresh number
    +sample(interval, now, gpuMs) decision
  }
  FieldRenderer <|.. WebGPURenderer
  FieldRenderer <|.. WebGL2Renderer
  FieldLoop --> FieldRenderer : draws through
  FieldLoop --> Governor : asks for a tier
```

The loop that drives it is a small state machine, and each edge below is pinned by a test in [`tests/loop.test.ts`](tests/loop.test.ts):

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','textColor':'#78787e','edgeLabelBackground':'#f4f4f2','compositeBackground':'transparent','compositeTitleBackground':'#f4f4f2','compositeBorder':'#8b8b92','stateLabelColor':'#111112','transitionColor':'#8b8b92','transitionLabelColor':'#78787e'}}}%%
stateDiagram-v2
  direction LR
  [*] --> Booting: init
  Booting --> Ready: renderer resolves, queued messages replayed in order
  Booting --> Unsupported: no GPU API, reported not thrown
  Booting --> Released: dispose arrives first, GPU freed when it lands
  state Ready {
    direction TB
    Running --> Paused: hidden
    Paused --> Running: visible
    Running --> Still: reduced motion, one still frame
    Still --> Still: resize burst, one still
    Still --> Running: motion allowed
  }
  Ready --> Released: dispose, nothing reaches the renderer after
  Released --> [*]
  Unsupported --> [*]
```

**Performance.** On an Apple M4 with headless Chrome 159 at a 2880×1718 drawing buffer, all four paths hold 60 fps at 65,536 particles with **3.2–3.8 ms of GPU time** per frame ([Performance](#-performance)). The field's code, both backends and their shaders, is fetched by the worker after first paint: **≈ 11.0 kB gzipped**, outside the page bundle.

**Testing.** [`tests/loop.test.ts`](tests/loop.test.ts) drives the real loop with a fake renderer and a fake clock: queued messages, visibility, reduced motion, disposal races, missing backends, tier steps and pointer easing. The shaders themselves are exercised by running each path in the browser (see the four-path table).

**Source.** [`wgsl.ts`](src/lib/field/wgsl.ts) · [`webgpu.ts`](src/lib/field/webgpu.ts) · [`shaders.ts`](src/lib/field/shaders.ts) · [`renderer.ts`](src/lib/field/renderer.ts) · [`loop.ts`](src/lib/field/loop.ts) · [`select.ts`](src/lib/field/select.ts) · [`Field.tsx`](src/components/Field.tsx) · [byte reference](docs/field-uniforms.md)

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ◆ 2 · A quality governor, not a guess

**Motivation.** User-agent sniffing and device lists age badly, and they say nothing about a laptop on battery or a tab beside a video call. The field asks a better question: *are frames arriving on time right now?*

**Principle.** Frame intervals are collected in windows of 30. The display's refresh interval is **learned** as the windows' 10th percentile, clamped to the 240–60 Hz range, so a 120 Hz panel is held to a 120 Hz budget. Then quality moves one tier at a time. A step down is quick, because a dropped frame is felt at once. A step up is slow. A tier that failed is retried only after an exponentially growing backoff, the same idea as TCP congestion control[^tcp]:

| Rule | Value | Source |
| :-- | :-- | :-- |
| Overrun | p90 > 1.45 × refresh, in **2** consecutive windows → down one tier | [`governor.ts:139-149`](src/lib/field/governor.ts#L139-L149) |
| Headroom | p90 < 1.2 × refresh for **3 s**, and GPU time ≤ ½ refresh → up one tier | [`governor.ts:151-166`](src/lib/field/governor.ts#L151-L166) |
| Cooldown | 1 s after any change | `cooldown = 1_000` |
| Backoff | 2 s for a failed tier, doubling to a 60 s cap | `backoff = 2_000` |
| Pause | intervals > 250 ms restart the window: a hidden tab is not load | `PAUSE` |
| 30 Hz | a steady 30 fps counts as a 30 Hz panel only if the GPU is idle (< 8 ms) | [`governor.ts:95-102`](src/lib/field/governor.ts#L95-L102) |

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','textColor':'#78787e','edgeLabelBackground':'#f4f4f2','compositeBackground':'transparent','compositeTitleBackground':'#f4f4f2','compositeBorder':'#8b8b92','stateLabelColor':'#111112','transitionColor':'#8b8b92','transitionLabelColor':'#78787e'}}}%%
stateDiagram-v2
  direction LR
  T0: T0 · 4,096 · ½ res
  T1: T1 · 8,192 · ¾ res
  T2: T2 · 16,384
  T3: T3 · 32,768
  T4: T4 · 65,536
  [*] --> T1: coarse pointer, ≤ 4 GB or ≤ 4 cores
  [*] --> T2: otherwise
  [*] --> T3: ≥ 10 cores
  T0 --> T1: headroom
  T1 --> T2: headroom
  T2 --> T3: headroom
  T3 --> T4: headroom
  T4 --> T3: overrun
  T3 --> T2: overrun
  T2 --> T1: overrun
  T1 --> T0: overrun
```

**Implementation.** The governor is pure and clock-free. Time is passed in, so every policy above can be tested frame by frame. The first guess comes from what the platform reveals ([`initialTier`](src/lib/field/governor.ts#L177-L181)) and is corrected within seconds.

The chart below is the real `createGovernor` on the simulated device from the repository's own test ([`tests/governor.test.ts:34`](tests/governor.test.ts#L34)). Tiers up to T2 fit a 60 Hz budget; T3 and above drop to 38 fps. Each bar is the richest tier reached in that second:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'13px','xyChart':{'backgroundColor':'transparent','titleColor':'#78787e','xAxisLabelColor':'#78787e','xAxisTitleColor':'#78787e','xAxisLineColor':'#8b8b92','xAxisTickColor':'#8b8b92','yAxisLabelColor':'#78787e','yAxisTitleColor':'#78787e','yAxisLineColor':'#8b8b92','yAxisTickColor':'#8b8b92','plotColorPalette':'#ff5d1a'}}}}%%
xychart-beta
  title "Thousand particles: probes of T3 at 3.5, 9.9, 16.3, 27.1, 46.0, 80.8 s"
  x-axis "seconds" 0 --> 89
  y-axis "particles (×1024)" 0 --> 36
  bar [16, 16, 16, 32, 32, 32, 16, 16, 16, 32, 32, 32, 32, 16, 16, 16, 32, 32, 32, 16, 16, 16, 16, 16, 16, 16, 16, 32, 32, 32, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 32, 32, 32, 32, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 32, 32, 32, 32, 16, 16, 16, 16, 16, 16]
```

<details>
<summary>Static fallback and how to reproduce</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/governor-run-dark.svg"><img src="docs/media/diagrams/governor-run-light.svg" alt="Governor simulation chart as a static image"></picture>

The gaps between probes grow (6.4, 6.4, 10.8, 18.9, 34.8 s) because every failure doubles the tier's backoff. The device: `noisy(tier <= 2 ? 1000 / 60 : 1000 / 38)` with jitter from `mulberry32(7)`, fed to `createGovernor({ tierCount: 5, initial: 2 })` one interval at a time, exactly as in `simulate()` in [`tests/governor.test.ts`](tests/governor.test.ts).

</details>

**Performance.** 10,000 frame samples take **0.95 ms** (`npm run bench`, Apple M4, Node 22.18), about 0.1 µs per frame.

**Testing.** Nine tests in [`tests/governor.test.ts`](tests/governor.test.ts):
* climbs when frames are on time, and falls when they are not;
* converges without oscillating, with retry gaps that must grow;
* learns 120 Hz;
* refuses to read an overloaded 30 fps as a 30 Hz panel;
* ignores spikes and pauses;
* lets a busy GPU veto upgrades;
* never leaves the tier range (property test);
* starts conservatively on constrained hardware.

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ◆ 3 · Springs compiled to CSS

**Motivation.** Spring physics usually means a JavaScript animation library running every frame. Here the physics runs once, at build time. The browser receives plain CSS that its compositor can run on its own.

**Principle.** A damped harmonic oscillator, $m\ddot{x}+c\dot{x}+kx=0$, with natural frequency $\omega_0=\sqrt{k/m}$ and damping ratio $\zeta=c/(2\sqrt{km})$. Each regime is solved exactly ([`spring.ts:48-100`](src/lib/spring.ts#L48-L100)), so sampling has no integration error:

| Regime | Displacement $x(t)$ from the target |
| :-- | :-- |
| $\zeta<1$ (underdamped) | $e^{-\zeta\omega_0 t}\left(A\cos\omega_d t+B\sin\omega_d t\right)$, with $\omega_d=\omega_0\sqrt{1-\zeta^2}$ |
| $\lvert\zeta-1\rvert<10^{-6}$ (critical) | $(A+Bt)\,e^{-\omega_0 t}$ |
| $\zeta>1$ (overdamped) | $C_1e^{r_1t}+C_2e^{r_2t}$, with $r_2=-\zeta\omega_0-\omega_0\sqrt{\zeta^2-1}$ and $r_1=\omega_0^2/r_2$ |

The overdamped slow root $r_1$ comes from Vieta's formula[^vieta] ($r_1r_2=\omega_0^2$). Written the textbook way, $-\zeta\omega_0+\omega_0\sqrt{\zeta^2-1}$, it is a difference of nearly equal numbers and cancels to zero for large $\zeta$.

**Implementation.**
1. Solve the spring in closed form.
2. Find the settling time: the first $t$ after which $\lvert 1-x\rvert<10^{-3}$ and $\lvert\dot{x}\rvert<10^{-3}\,\omega_0$.
3. Sample every millisecond.
4. Simplify with a vertical-error Ramer–Douglas–Peucker pass[^rdp] to the fewest points within 0.002 of the true curve.
5. Print a CSS `linear()` easing whose percentages carry as many digits as the duration needs.

[`motionTokens.ts`](src/lib/motionTokens.ts) compiles the three shipped springs into custom properties. Browsers without `linear()` get `cubic-bezier(0.16, 1, 0.3, 1)`.

| Token | $k \cdot c \cdot m$ | $\zeta$ | Settles | Overshoot | Stops | Used for |
| :-- | :-- | --: | --: | --: | --: | :-- |
| `--spring-snappy` | 420 · 36 · 1 | 0.878 | 425 ms | 0.3 % | 22 | buttons, toggles, icons |
| `--spring-gentle` | 170 · 19 · 1 | 0.729 | 763 ms | 3.5 % | 24 | dialogs, menus, view transitions |
| `--spring-bouncy` | 260 · 13 · 1 | 0.403 | 1015 ms | 25.1 % | 46 | toasts, expressive entrances |

The three curves, sampled from `solveSpring` every 25 ms:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'13px','xyChart':{'backgroundColor':'transparent','titleColor':'#78787e','xAxisLabelColor':'#78787e','xAxisTitleColor':'#78787e','xAxisLineColor':'#8b8b92','xAxisTickColor':'#8b8b92','yAxisLabelColor':'#78787e','yAxisTitleColor':'#78787e','yAxisLineColor':'#8b8b92','yAxisTickColor':'#8b8b92','plotColorPalette':'#8b8b92, #ffa37a, #ff5d1a'}}}}%%
xychart-beta
  title "Progress over time: snappy (grey), gentle (light orange), bouncy (orange)"
  x-axis "milliseconds" 0 --> 1100
  y-axis "progress" 0 --> 1.3
  line [0, 0.097, 0.29, 0.488, 0.656, 0.782, 0.87, 0.928, 0.964, 0.985, 0.996, 1.001, 1.003, 1.003, 1.003, 1.002, 1.001, 1.001, 1.001, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
  line [0, 0.045, 0.153, 0.292, 0.437, 0.575, 0.696, 0.797, 0.877, 0.936, 0.979, 1.007, 1.024, 1.033, 1.035, 1.034, 1.03, 1.025, 1.02, 1.015, 1.011, 1.007, 1.005, 1.002, 1.001, 1, 0.999, 0.999, 0.999, 0.999, 0.999, 0.999, 0.999, 0.999, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
  line [0, 0.072, 0.251, 0.483, 0.721, 0.932, 1.093, 1.197, 1.245, 1.246, 1.213, 1.16, 1.1, 1.043, 0.996, 0.962, 0.943, 0.937, 0.941, 0.953, 0.967, 0.982, 0.995, 1.006, 1.012, 1.015, 1.015, 1.013, 1.01, 1.006, 1.003, 1, 0.998, 0.996, 0.996, 0.996, 0.997, 0.998, 0.999, 1, 1, 1.001, 1.001, 1.001, 1.001]
```

<details>
<summary>Static fallback for this chart</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/spring-curves-dark.svg"><img src="docs/media/diagrams/spring-curves-light.svg" alt="Spring curves chart as a static image"></picture>

</details>

Placed by damping ratio and settling time, the tokens cover three different jobs. The axes run from 0 to 1 for $\zeta$ and from 0 to 1,100 ms for settling:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'13px','quadrant1Fill':'#f4f4f2','quadrant2Fill':'#ffe3d6','quadrant3Fill':'#f4f4f2','quadrant4Fill':'#ffe3d6','quadrant1TextFill':'#111112','quadrant2TextFill':'#111112','quadrant3TextFill':'#111112','quadrant4TextFill':'#111112','quadrantPointFill':'#ff5d1a','quadrantPointTextFill':'#111112','quadrantXAxisTextFill':'#78787e','quadrantYAxisTextFill':'#78787e','quadrantInternalBorderStrokeFill':'#8b8b92','quadrantExternalBorderStrokeFill':'#8b8b92','quadrantTitleFill':'#78787e'}}}%%
quadrantChart
  title Spring tokens: damping ratio against settling time
  x-axis "Lively (ζ → 0)" --> "Damped (ζ → 1)"
  y-axis "Quick to settle" --> "Slow to settle"
  quadrant-1 Smooth and unhurried
  quadrant-2 Expressive
  quadrant-3 Lively and quick
  quadrant-4 Crisp feedback
  bouncy: [0.403, 0.923]
  gentle: [0.729, 0.694]
  snappy: [0.878, 0.386]
```

**Performance.** Compiling the bouncy spring (solve, sample 1,016 points, simplify to 46) takes **0.14 ms**. Simplifying a 1,000-point curve takes **0.024 ms** (`npm run bench`, Apple M4). It runs once per token, at build time.

**Testing.** Nine tests in [`tests/spring.test.ts`](tests/spring.test.ts). The headline ones are oracles:
* The closed form must match a classical RK4 integrator[^rk4] on random springs in every regime.
* The emitted CSS, evaluated the way a browser interpolates `linear()`, must track the true motion.

At 1,000 property runs this harness found a 17.7-second spring whose stops were 0.0066 off. Percentages printed to two decimals could not resolve 1 ms on a long curve, so precision now scales with the duration (commit [`394eae0f`](https://github.com/667700996/Mk.02-React-WebStudio/commit/394eae0f)). Springs longer than 20 s are refused instead of exhausting memory.

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ◆ 4 · Literate source

**Motivation.** A portfolio that says "clean code" should let you read the code without leaving the site, and the pages must never drift from the repository.

**Principle.** Fifteen modules, listed in reading order in [`sourceIndex.ts`](src/lib/sourceIndex.ts), are read from disk at build time and split into prose and code. A top-level comment becomes prose; JSDoc becomes structured prose, with lists and emphasis. Everything else stays code with its original line numbers. Shiki highlights it with the high-contrast GitHub themes.

The hard part is knowing whether a `//` is a comment or code inside an embedded shader. The parser has to know, at the end of every line, whether it is still inside a template literal. A small lexer tracks exactly that much of JavaScript ([`literate.ts:111-205`](src/lib/literate.ts#L111-L205)):

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#78787e','edgeLabelBackground':'#f4f4f2','textColor':'#78787e'}}}%%
flowchart LR
  code(["code<br/>(brace depth counted)"]):::sig
  str["string"]
  tpl["template literal"]:::soft
  sub["substitution<br/>(code, depth 0)"]
  blk["block comment"]
  rgx["regex literal"]
  eol(["rest of line ignored"])
  code -- "quote" --> str -- "matching quote" --> code
  code -- "backtick" --> tpl -- "backtick" --> code
  tpl -- "dollar brace" --> sub -- "closing brace at depth 0" --> tpl
  code -- "slash star" --> blk -- "star slash" --> code
  code -- "slash after an operator,<br/>bracket or keyword;<br/>not a JSX tag" --> rgx -- "slash outside<br/>a character class" --> code
  code -- "slash slash" --> eol
  classDef sig fill:#ff5d1a,stroke:#ff5d1a,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff5d1a,color:#111112
```

The regex rule is the classic one: a `/` that follows an operator, an opening bracket or a keyword such as `return` starts a regex, unless it is plainly a JSX tag (`</tag>` or `/>`).

**Performance.** Parsing all fifteen modules (2,718 lines) takes **1.76 ms** (`npm run bench`, Apple M4). It used to take 42 ms. The benchmark harness exposed a keyword look-behind that ran on every character, and now it runs only on a slash (commit [`a0ad22fe`](https://github.com/667700996/Mk.02-React-WebStudio/commit/a0ad22fe)).

**Testing.** Ten tests in [`tests/literate.test.ts`](tests/literate.test.ts):
* The round-trip test parses **every** listed module and fails if a single code line is lost.
* Backticks inside strings, regexes and nested substitutions must not fool the lexer.
* Neither must JSX closing tags.

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ◆ 5 · Instruments

**Motivation.** "Fast" is a claim. A frame histogram for the visit you are in is evidence.

**Principle.** The HUD reads raw browser signals through `PerformanceObserver`, with no analytics script and no library. It holds them in small external stores that React reads with `useSyncExternalStore`, so a measurement never causes a render of its own:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#78787e','edgeLabelBackground':'#f4f4f2','textColor':'#78787e'}}}%%
flowchart LR
  subgraph signals ["Browser signals"]
    direction TB
    lcp["largest-contentful-paint"]
    cls["layout-shift<br/>session windows"]
    evt["event<br/>worst interaction"]
    nav["navigation<br/>responseStart"]
    loaf["long-animation-frame<br/>or longtask"]
    res["resource<br/>script bytes"]
    raf["requestAnimationFrame<br/>intervals"]
    wk["worker stats<br/>every 500 ms"]
  end
  subgraph stores ["External stores"]
    direction TB
    vit["vitals.ts"]:::soft
    fst["field/stats.ts"]:::soft
    ovl["overlays.ts"]:::soft
  end
  subgraph views ["Views"]
    direction TB
    hud["DevOverlays · HUD"]:::sig
    live["LiveVitals"]
    cap["FieldCaption"]
  end
  lcp & cls & evt & nav & loaf & res --> vit
  wk --> fst
  vit --> hud & live
  fst --> hud & cap
  ovl --> hud
  raf --> hud
  classDef sig fill:#ff5d1a,stroke:#ff5d1a,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff5d1a,color:#111112
```

**Implementation.**
* CLS uses the metric's session-window definition: gaps under 1 s, windows under 5 s, the largest window wins ([`vitals.ts:103`](src/lib/vitals.ts#L103)).
* INP here is the longest event duration of the worst interaction. That is a simplification of the field metric, which drops outliers on long visits ([`vitals.ts:124-135`](src/lib/vitals.ts#L124-L135)).
* Long animation frames come from the LoAF API where it exists, and from `longtask` elsewhere.
* Frame intervals are kept only while the HUD is open. They live in component state, not a store, because nothing else needs them.
* The command menu ranks with a subsequence matcher ([`fuzzy.ts`](src/lib/fuzzy.ts)): word starts beat inner matches, and substrings beat scattered letters.

**Testing.** [`tests/vitals.test.ts`](tests/vitals.test.ts) pins the ratings to the published Core Web Vitals thresholds, inclusive at the boundary. [`tests/fuzzy.test.ts`](tests/fuzzy.test.ts) checks ranking and that highlight indices always point at the query's characters.

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ Data model

Content is plain files and typed arrays. No CMS and no database; every page is prerendered from these:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'13px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','textColor':'#78787e','edgeLabelBackground':'#f4f4f2','rowOdd':'#f4f4f2','rowEven':'#ffffff','attributeBackgroundColorOdd':'#f4f4f2','attributeBackgroundColorEven':'#ffffff'}}}%%
erDiagram
  PROJECT {
    string slug PK
    string title
    string type
    string year
    string role
    string[] tags
    object[] metrics
    object[] principles
  }
  POST {
    string slug PK "file name in content/"
    string title
    date date
    string excerpt
    string category
    string[] tags
    number readingTimeMinutes
  }
  SOURCE_MODULE {
    string slug PK
    string path "file on disk"
    string title
    string summary
    string[] topics
  }
  SECTION {
    number line
    string prose
    string code
  }
  OG_CARD {
    string route "opengraph-image"
  }
  PROJECT ||--|| OG_CARD : "has"
  POST ||--|| OG_CARD : "has"
  SOURCE_MODULE ||--|| OG_CARD : "has"
  SOURCE_MODULE ||--|{ SECTION : "parsed into"
```

| Entity | Defined in | Instances | Routes |
| :-- | :-- | --: | :-- |
| `PROJECT` | [`portfolioProjects.ts`](src/lib/portfolioProjects.ts) | 3 (halo, flux, axiom) | `/work/[slug]` |
| `POST` | [`content/`](content) (`.md` / `.mdx` with front matter, read by [`posts.ts`](src/lib/posts.ts)) | 3 | `/blog/[slug]`, `/feed.xml` |
| `SOURCE_MODULE` | [`sourceIndex.ts`](src/lib/sourceIndex.ts) | 15 | `/source/[slug]` |
| `OG_CARD` | [`og.tsx`](src/lib/og.tsx) | one per page above | `…/opengraph-image` |

A post's front matter:

```yaml
---
title: "Post title"          # required
date: 2026-01-31             # required; YAML dates are normalised to ISO strings
excerpt: "One line."         # optional; else `description`, else the body's first 160 characters
category: "Engineering"      # optional
tags: [webgpu, motion]       # optional
---
```

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ Reference

Every knob the project exposes. There is no `.env`, and the app reads no environment variables of its own.

<details open>
<summary><b>npm scripts</b></summary>

<br>

| Script | Runs | Time on Apple M4 (idle, warm cache) |
| :-- | :-- | --: |
| `npm run dev` | `next dev` | |
| `npm run build` | `next build` → 58 static pages | 8.9 s |
| `npm start` | `next start` | |
| `npm run lint` | `eslint` (`next/core-web-vitals` + `next/typescript`) | 1.6 s |
| `npm run typecheck` | `next typegen && tsc --noEmit` (strict) | 1.1 s |
| `npm test` | `node --test "tests/**/*.test.ts"` | 0.5 s |
| `npm run check` | lint → typecheck → test → build | 11.4 s |
| `npm run bench` | `node scripts/bench.ts` | ≈ 1 s |

</details>

<details>
<summary><b>Environment variables (tests only)</b></summary>

<br>

| Variable | Default | Effect |
| :-- | :-- | :-- |
| `PROPERTY_RUNS` | `200` | cases per property; CI sets `1000` |
| `PROPERTY_SEED` | `24301` (`0x5eed`) | base seed; a failure prints the seed that reproduces it |

```bash
PROPERTY_RUNS=5000 npm test        # search harder
PROPERTY_SEED=24301 npm test       # replay a reported failure exactly
```

</details>

<details>
<summary><b>Site configuration</b></summary>

<br>

[`src/lib/siteConfig.ts`](src/lib/siteConfig.ts) holds the name, tagline, location, canonical URL (`https://commonline.studio`), navigation and social links. The canonical URL feeds the sitemap, the RSS feed and the social cards.

The theme choice is stored in `localStorage['theme']` (`light` or `dark`; removed means "follow the system"). An inline script applies it before first paint, so the page never flashes ([`themeScript.ts`](src/lib/themeScript.ts)).

[`next.config.ts`](next.config.ts) turns on React strict mode, removes `X-Powered-By`, and sends four security headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, and a `Permissions-Policy` that disables camera, microphone and geolocation.

</details>

<details>
<summary><b>Contact API</b></summary>

<a id="contact-api"></a>

<br>

`POST /api/contact` with a JSON body. The same validator runs in the form and on the server ([`contact.ts`](src/lib/contact.ts)).

| Field | Rule |
| :-- | :-- |
| `name` | required |
| `email` | required, `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$` |
| `company` | optional |
| `reason` | one of `Opportunity`, `Project`, `Collaboration`, `Something else` |
| `message` | 10 to 2,000 characters |

| Status | When |
| :-- | :-- |
| `400` | the body is not JSON |
| `422` | validation failed; `errors` names each field |
| `501` | valid, but **no delivery provider is configured**. The route never claims receipt and never logs personal data ([`route.ts`](src/app/api/contact/route.ts)) |

</details>

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ Performance

All figures were measured on 2026-12-21 on an **Apple M4 (Mac16,12), Node 22.18.0, Google Chrome 159 headless**, against `npm start`. Browser runs used a 1440×900 viewport at 2× density, giving a 2880×1718 drawing buffer on a 60 Hz display. They show what the code does on capable hardware. They are not a promise for every device; the governor exists for the rest.

**The field, from the live HUD** (three loads of `/`, read 16 s after load):

| | Load 1 | Load 2 | Load 3 |
| :-- | --: | --: | --: |
| Frame rate · p50 · p99 | 60 fps · 16.7 · 16.8 ms | 60 · 16.7 · 16.8 | 60 · 16.7 · 16.8 |
| GPU time (WebGPU, worker) | 4.06 ms | 4.19 ms | 3.20 ms |
| Largest Contentful Paint | 128 ms | 80 ms | 72 ms |
| Cumulative Layout Shift | 0.000 | 0.000 | 0.000 |
| Long animation frames | 1 (92 ms, first load on a cold profile) | 0 | 0 |

**Four paths, one picture.** Each path held all 65,536 particles at 60 Hz. GPU time stays under a quarter of the 16.7 ms budget, and the governor's busy veto would trigger at half:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'13px','xyChart':{'backgroundColor':'transparent','titleColor':'#78787e','xAxisLabelColor':'#78787e','xAxisTitleColor':'#78787e','xAxisLineColor':'#8b8b92','xAxisTickColor':'#8b8b92','yAxisLabelColor':'#78787e','yAxisTitleColor':'#78787e','yAxisLineColor':'#8b8b92','yAxisTickColor':'#8b8b92','plotColorPalette':'#ff5d1a'}}}}%%
xychart-beta
  title "GPU time per frame at 65,536 particles (ms)"
  x-axis ["WebGPU · worker", "WebGL2 · worker", "WebGPU · main", "WebGL2 · main"]
  y-axis "milliseconds" 0 --> 8.4
  bar [3.22, 3.72, 3.20, 3.81]
```

<details>
<summary>Static fallback for this chart</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/four-paths-dark.svg"><img src="docs/media/diagrams/four-paths-light.svg" alt="GPU time on four paths chart as a static image"></picture>

</details>

**Hot paths** (`npm run bench`: warm-up, 30 batches, median and p10–p90; idle machine, three runs agreed within 2 %):

| Benchmark | Median | p10–p90 |
| :-- | --: | :-- |
| Compile the bouncy spring to `linear()`: solve, sample, simplify | 0.144 ms | 0.141–0.156 |
| Simplify a 1,000-point spring curve | 0.024 ms | 0.024–0.025 |
| Governor, 10,000 frame samples | 0.947 ms | 0.929–1.015 |
| Parse all 15 `/source` modules (2,718 lines) | 1.760 ms | 1.717–1.831 |
| Fuzzy-rank 5 labels for 4 queries | 1.93 µs | 1.91–1.97 |

> [!TIP]
> Load matters. With a server and a browser running on the same machine, the same benchmark reads 3–4× slower (0.58 ms, 0.09 ms, 3.4 ms, 5.5 ms, 6.1 µs). Compare runs on an idle machine.

**Bundle** (`npm run build`):

| | Size |
| :-- | --: |
| Home route page JS | 5.52 kB (116 kB first load) |
| Shared first-load JS, all routes | 103 kB |
| Field code, both backends and shaders, fetched by the worker after first paint | 11.0 kB gzip (3.0 kB + 26.1 kB raw) |
| Pages | 58, all prerendered except `/api/contact` |

Not measured: Lighthouse, other devices, Firefox and Safari. Lighthouse budgets in CI are on the [roadmap](#-roadmap).

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ Quality

Each design decision that could silently regress is held in place by a test. This diagram maps the five main requirements to the module that satisfies each one and the suite that verifies it:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'13px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','requirementBackground':'#f4f4f2','requirementBorderColor':'#8b8b92','requirementTextColor':'#111112','relationColor':'#8b8b92','relationLabelBackground':'#f4f4f2','relationLabelColor':'#111112'}}}%%
requirementDiagram
  performanceRequirement frame_budget {
    id: R1
    text: "Hold the display's own frame budget"
    risk: High
    verifymethod: Test
  }
  functionalRequirement exact_motion {
    id: R2
    text: "CSS easing tracks the true spring"
    risk: Medium
    verifymethod: Test
  }
  functionalRequirement no_drift {
    id: R3
    text: "Source pages lose no line of code"
    risk: Medium
    verifymethod: Test
  }
  functionalRequirement gpu_lifecycle {
    id: R4
    text: "GPU is released whatever the message order"
    risk: High
    verifymethod: Test
  }
  interfaceRequirement untrusted_input {
    id: R5
    text: "Contact input is untrusted"
    risk: Medium
    verifymethod: Test
  }
  element governor_ts {
    type: module
    docref: src/lib/field/governor.ts
  }
  element spring_ts {
    type: module
    docref: src/lib/spring.ts
  }
  element literate_ts {
    type: module
    docref: src/lib/literate.ts
  }
  element loop_ts {
    type: module
    docref: src/lib/field/loop.ts
  }
  element contact_ts {
    type: module
    docref: src/lib/contact.ts
  }
  element governor_test {
    type: suite
    docref: tests/governor.test.ts
  }
  element spring_test {
    type: suite
    docref: tests/spring.test.ts
  }
  element literate_test {
    type: suite
    docref: tests/literate.test.ts
  }
  element loop_test {
    type: suite
    docref: tests/loop.test.ts
  }
  element contact_test {
    type: suite
    docref: tests/contact.test.ts
  }
  governor_ts - satisfies -> frame_budget
  governor_test - verifies -> frame_budget
  spring_ts - satisfies -> exact_motion
  spring_test - verifies -> exact_motion
  literate_ts - satisfies -> no_drift
  literate_test - verifies -> no_drift
  loop_ts - satisfies -> gpu_lifecycle
  loop_test - verifies -> gpu_lifecycle
  contact_ts - satisfies -> untrusted_input
  contact_test - verifies -> untrusted_input
```

The finer-grained version, one decision per row, with the exact test that fails if it is undone:

| Decision | Guarded by |
| :-- | :-- |
| The governor must converge, not oscillate | [`governor` · converges on the richest sustainable tier and stops oscillating](tests/governor.test.ts#L34) |
| A slow device must not redefine its own budget | [`governor` · a steady 30 fps cannot redefine the budget as 30 Hz](tests/governor.test.ts#L59) |
| A busy GPU vetoes upgrades | [`governor` · a busy GPU vetoes upgrades even while frames are on time](tests/governor.test.ts#L84) |
| Messages before the backend exists are not lost | [`loop` · messages sent before the backend exists are queued and replayed in order](tests/loop.test.ts#L96) |
| Reduced motion means no animation frames at all | [`loop` · reduced motion renders one still and never schedules a frame](tests/loop.test.ts#L126) |
| A dispose race never leaks a GPU device | [`loop` · a dispose that arrives first still releases the GPU when it lands](tests/loop.test.ts#L144) |
| Closed-form springs are correct | [`spring` · the closed form agrees with numerical integration in every damping regime](tests/spring.test.ts#L31) |
| The compiled CSS is the motion, not an approximation of it | [`spring` · the compiled CSS, as a browser would evaluate it, tracks the true motion](tests/spring.test.ts#L127) |
| Extreme springs stay finite | [`spring` · extreme springs stay finite](tests/spring.test.ts#L145) |
| `/source` never drops code | [`literate` · every listed module parses without losing a single code line](tests/literate.test.ts#L82) |
| JSX does not break the lexer | [`literate` · JSX closing and self-closing tags are not mistaken for regular expressions](tests/literate.test.ts#L117) |
| Dates never shift with the build machine's timezone | [`format` · formats date-only strings without shifting the day](tests/format.test.ts#L8) |
| Shortcuts work on non-Latin layouts | [`keyboard` · falls back to the physical key on non-Latin layouts](tests/keyboard.test.ts#L12) |
| Malformed requests never throw | [`contact` · treats malformed request bodies as missing fields instead of throwing](tests/contact.test.ts#L11) |

### The check pipeline

`npm run check` runs the same four steps as CI; CI also sets `PROPERTY_RUNS=1000` ([`ci.yml`](.github/workflows/ci.yml)). Timed locally on an idle Apple M4 with a warm cache:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'13px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','textColor':'#78787e','titleColor':'#78787e','sectionBkgColor':'transparent','altSectionBkgColor':'transparent','sectionBkgColor2':'transparent','gridColor':'#8b8b92','taskBkgColor':'#ffe3d6','taskBorderColor':'#ff5d1a','taskTextColor':'#111112','taskTextLightColor':'#111112','taskTextDarkColor':'#111112','taskTextOutsideColor':'#78787e','doneTaskBkgColor':'#f4f4f2','doneTaskBorderColor':'#8b8b92','activeTaskBkgColor':'#ffe3d6','activeTaskBorderColor':'#ff5d1a','critBkgColor':'#ff5d1a','critBorderColor':'#ff5d1a','todayLineColor':'transparent'}}}%%
gantt
  title npm run check, 11.4 s
  dateFormat x
  axisFormat %S s
  section Static
    ESLint                     :done, lint, 0, 1560ms
    typegen and tsc strict     :done, types, after lint, 1080ms
  section Tests
    55 tests                   :active, test, after types, 470ms
  section Build
    next build, 58 pages       :crit, build, after test, 8280ms
```

### Property tests without a framework

[`tests/support/property.ts`](tests/support/property.ts) is a 66-line harness on seeded mulberry32 generators[^mulberry]. When a property fails, the report names the run, the seed and the input, so any failure replays exactly:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#78787e','edgeLabelBackground':'#f4f4f2','textColor':'#78787e'}}}%%
flowchart TB
  seed(["mulberry32(PROPERTY_SEED)"]):::sig --> gen["generate an input<br/>a spring · a curve · a label · a frame stream"]
  gen --> holds{{"does the property hold?"}}
  holds -- "yes, next of PROPERTY_RUNS" --> gen
  holds -- "every run passed" --> pass(["pass"])
  holds -- "no" --> fail["fail with a replayable report<br/>run n of N · PROPERTY_SEED · input · message"]:::soft
  fail -. "PROPERTY_SEED=… npm test" .-> seed
  classDef sig fill:#ff5d1a,stroke:#ff5d1a,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff5d1a,color:#111112
```

The 55 tests by suite:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'13px','pie1':'#ff5d1a','pie2':'#ffa37a','pie3':'#ffc9b0','pie4':'#ffe3d6','pie5':'#e4e4e0','pie6':'#d0d0cb','pie7':'#bdbdb7','pie8':'#f4f4f2','pie9':'#a9a9a3','pie10':'#ececea','pieStrokeColor':'#8b8b92','pieOuterStrokeColor':'#8b8b92','pieSectionTextColor':'#111112','pieTitleTextColor':'#78787e','pieLegendTextColor':'#78787e','pieOpacity':'1'}}}%%
pie showData
  title 55 tests by suite
  "literate" : 10
  "governor" : 9
  "loop" : 9
  "spring" : 9
  "fuzzy" : 5
  "color" : 3
  "contact" : 3
  "format" : 3
  "keyboard" : 2
  "vitals" : 2
```

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ Accessibility

Accessibility is part of the definition of done, and it is checked with the same tool on every route.

| Audit | Result |
| :-- | :-- |
| axe-core 4.11.0, injected into the production build | **0 violations** |
| Routes | 15: `/`, `/work/halo`, `/work/flux`, `/work/axiom`, `/about`, `/blog`, three posts, `/contact`, `/colophon`, `/source`, `/source/spring`, `/privacy`, `/terms` |
| Themes | light and dark, 30 runs in total |

* **Motion.** Every loop, transition and morph stops under `prefers-reduced-motion`. The field renders a single still frame and schedules no animation frames at all ([tested](tests/loop.test.ts#L126)).
* **Keyboard.** The command menu, case-study stepping, the HUD and the grid all have shortcuts and visible focus. The theme switch is a radio group with arrow keys.
* **Semantics.** The command menu is a native `<dialog>` with an ARIA combobox and `aria-activedescendant` ([`CommandMenu.tsx`](src/components/CommandMenu.tsx)).
* **Contrast.** Code uses Shiki's high-contrast GitHub themes, a change the axe audit prompted (commit [`394eae0f`](https://github.com/667700996/Mk.02-React-WebStudio/commit/394eae0f)).
* **Progressive.** Content is never hidden without JavaScript: reveal animations apply only under a `.js` class ([`_base.scss:369`](src/styles/_base.scss#L369)). Without a GPU API, nothing but the decoration is missing.

> [!IMPORTANT]
> axe runs locally, not in CI. Adding it to CI is on the [roadmap](#-roadmap).

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ Design decisions

The choices that shape the code, the alternative each one rules out, and the reason.

| Decision | Instead of | Because |
| :-- | :-- | :-- |
| Simulate on the GPU; never read particles back | CPU particles in a canvas loop | 65,536 particles cost ≈ 3–4 ms of GPU time and nothing on the main thread |
| Run the loop in a worker through `OffscreenCanvas` | the main thread | input and layout never wait for a frame |
| Two complete backends behind one interface | WebGPU only, or WebGL2 only | WebGPU where it exists, the same picture everywhere else |
| Take the WebGPU context only after the pipelines compile | taking it first | a canvas accepts one context type for life; a late refusal must leave WebGL2 possible |
| Measure frames to pick quality | user-agent or device lists | it adapts to battery, thermals and other tabs, not just to the model |
| Exact spring solutions sampled at 1 ms | numerical integration | no step-size error; any instant can be evaluated directly |
| Compile springs to CSS `linear()` at build time | a JS animation library | zero per-frame JavaScript; the compositor runs the motion |
| Per-second trail decay plus a floor | per-frame decay | the same look at 60 and 120 Hz; 8-bit trails reach zero |
| Render source pages from the files on disk | hand-written code excerpts | the pages cannot drift from the code |
| `node:test` with type stripping | Jest or Vitest | no test framework to install; tests run on the toolchain CI already has |
| A 66-line property harness | a property-testing library | seeds that replay exactly, no dependency |
| The contact route answers 501 until delivery exists | pretending to accept messages | never claim receipt of a message nobody will read |

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ Lineage

Ideas this code builds on, as cited in its own comments.

* **Simplex noise** in both shader languages is a port of Stefan Gustavson and Ashima Arts' implementation[^gustavson].
* **PCG hashing** gives the GPU branch-free integer random numbers[^pcg].
* **Ramer–Douglas–Peucker**, measured vertically, simplifies the spring curves[^rdp].
* **Vieta's formulas** keep the overdamped solution stable[^vieta].
* **Runge–Kutta 4** is the independent oracle for the springs[^rk4].
* **mulberry32** seeds the property tests[^mulberry].
* **TCP congestion control** is the model for the governor's probe and backoff[^tcp].
* The **CLS session window** follows the metric's definition[^cls].

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ Codebase

Measured from the files tracked by git: 117 text files and 12,751 lines. That is 10,498 lines of code, 659 of comments and 1,594 blank. Where the code lives, by language:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'13px','textColor':'#78787e','primaryTextColor':'#78787e'},'sankey':{'showValues':true,'linkColor':'source','nodeAlignment':'justify'}}}%%
sankey-beta
SCSS,src/styles,3132
SCSS,src/app,8
TSX,src/components,2169
TSX,src/app,1493
TSX,src/lib,87
TypeScript,src/lib/field,1384
TypeScript,src/lib,1142
TypeScript,tests,701
TypeScript,src/app,83
TypeScript,src/hooks,48
TypeScript,scripts,42
TypeScript,root config,19
```

<details>
<summary>Static fallback for this diagram</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/code-sankey-dark.svg"><img src="docs/media/diagrams/code-sankey-light.svg" alt="Code lines by language and area as a static image"></picture>

</details>

Inside `src/lib/field`, the two backends are the largest files, and their shaders are almost as large again:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'13px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','textColor':'#111112','cScale0':'#ff5d1a','cScale1':'#ffe3d6','cScale2':'#f4f4f2','cScale3':'#e4e4e0','cScaleLabel0':'#111112','cScaleLabel1':'#111112','cScaleLabel2':'#111112','cScaleLabel3':'#111112'}}}%%
treemap-beta
"src/lib/field · 1,880 lines"
    "Backends"
        "webgpu.ts": 389
        "renderer.ts · WebGL2": 376
    "Shaders"
        "shaders.ts · GLSL": 237
        "wgsl.ts · WGSL": 211
    "Control"
        "loop.ts": 285
        "governor.ts": 181
    "Plumbing"
        "protocol.ts": 66
        "backend.ts": 63
        "field.worker.ts": 27
        "select.ts": 23
        "stats.ts": 22
```

<details>
<summary>Static fallback for this diagram</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/field-treemap-dark.svg"><img src="docs/media/diagrams/field-treemap-light.svg" alt="Field module file sizes as a static image"></picture>

</details>

| Area | Files | Code | Comments | Blank |
| :-- | --: | --: | --: | --: |
| [`src/styles`](src/styles) | 8 | 3,132 | 78 | 654 |
| [`src/components`](src/components) | 30 | 2,169 | 80 | 275 |
| [`src/app`](src/app) | 22 | 1,584 | 6 | 137 |
| [`src/lib/field`](src/lib/field) | 11 | 1,384 | 262 | 234 |
| [`src/lib`](src/lib), other | 21 | 1,229 | 175 | 159 |
| [`tests`](tests) | 11 | 701 | 42 | 88 |
| config, content, hooks, scripts, CI, docs | 14 | 299 | 16 | 47 |

<sub>Method: <code>git ls-files</code> for <code>.ts .tsx .scss .mdx .md .mjs .yml .json</code>, excluding READMEs and the lockfile. A line is blank if empty after trimming, and a comment if it starts with <code>//</code> or lies inside <code>/* … */</code>. Shader source inside template strings counts as code. Per-area totals equal <code>wc -l</code>.</sub>

The field is the most commented area, at 16 % of its non-blank lines against 6 % overall, because its comments carry the reasoning the math needs.

<details>
<summary><b>Repository layout</b></summary>

```text
.
├── .github/workflows/ci.yml   CI: lint, typecheck, test (1,000 runs), build
├── content/                   three posts (.md / .mdx)
├── docs/                      this README's assets, references, next steps
├── public/                    static files, including the OG image
├── scripts/bench.ts           micro-benchmarks
├── src/
│   ├── app/                   routes (App Router), API, feed, sitemap, OG images
│   ├── components/            UI, HUD, command menu, field host, artwork
│   ├── hooks/                 animation frame, in-view, reduced motion
│   ├── lib/
│   │   ├── field/             the GPU particle field (11 files)
│   │   ├── spring.ts          springs → CSS linear()
│   │   ├── literate.ts        source → prose and code
│   │   └── vitals.ts …        and the other modules
│   └── styles/                SCSS: tokens, base, pages, instruments
└── tests/                     node:test suites and the property harness
```

</details>

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ Development

What a change needs before it lands on `main`.

- [ ] `npm run check` passes: lint, strict types, 55 tests and a production build
- [ ] `PROPERTY_RUNS=1000 npm test` passes, as CI will run it
- [ ] new behaviour comes with a test, as a property where the input space is large
- [ ] motion respects `prefers-reduced-motion`
- [ ] a module worth reading is listed in [`sourceIndex.ts`](src/lib/sourceIndex.ts); the round-trip test then covers it

[**CI**](.github/workflows/ci.yml) runs on every push to `main` and on every pull request. One job, on Ubuntu with Node 22 and a 15-minute timeout:

```bash
npm ci
npm run lint && npm run typecheck
PROPERTY_RUNS=1000 npm test
npm run build
```

Editor and sync duplicates such as `Field 2.tsx` are ignored by `.gitignore` (`* [2-9].*`), and the codebase statistics on `/source` skip them too ([`sourceFiles.ts`](src/lib/sourceFiles.ts)).

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ History

The milestones, from the named commits in `git log` (185 commits, linear history):

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'13px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','textColor':'#78787e','cScale0':'#ffe3d6','cScale1':'#f4f4f2','cScale2':'#ffe3d6','cScale3':'#ff5d1a','cScale4':'#f4f4f2','cScaleLabel0':'#111112','cScaleLabel1':'#111112','cScaleLabel2':'#111112','cScaleLabel3':'#111112','cScaleLabel4':'#111112','cScaleBorder0':'#8b8b92','cScaleBorder1':'#8b8b92','cScaleBorder2':'#8b8b92','cScaleBorder3':'#ff5d1a','cScaleBorder4':'#8b8b92'}}}%%
timeline
  title Commonline Studio
  section 2025
    November : First upload
    December : Build output ignored
             : Iteration on the first design
  section 2026
    October : Redesign as a systematic, minimal portfolio
            : Proof-of-craft layer with live vitals, instruments, transitions and playground
    December 18 : Field and source surfaced in the interface
                : RSS feed and CI enabled
                : WebGPU compute backend behind a shared contract
                : Benchmark harness, lexer 42 ms to 5 ms
                : Hardening across engines
    December 21 : README with measured numbers and real screenshots
```

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ Roadmap

Only things that do not exist yet. Each card names what is missing today:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontFamily':'ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif','fontSize':'13px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','textColor':'#111112','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2'}}}%%
kanban
  gates[Quality gates]
    g1[axe-core in CI, today a local audit]
    g2[Lighthouse budgets in CI, never measured]
    g3[Offline-safe social cards, the build needs Google Fonts]
    g4[Declare Node 22.18 in package.json engines]
  delivery[Delivery]
    d1[Contact delivery provider, the route answers 501]
    d2[Analytics provider, today a DOM event stub]
    d3[Observability and error reporting]
  content[Content engine]
    c1[CMS or authoring workflow]
    c2[Author profiles and series taxonomy]
    c3[MDX component mapping for case-study embeds]
  services[Services]
    s1[Client portal]
    s2[Testimonial media]
```

<details>
<summary>Static fallback for this diagram</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/roadmap-dark.svg"><img src="docs/media/diagrams/roadmap-light.svg" alt="Roadmap board as a static image"></picture>

</details>

<sub>Derived from <a href="docs/next-steps.md"><code>docs/next-steps.md</code></a>, minus what has shipped since it was written (RSS, generated social cards, JSON-LD, sitemap, CI with lint and type checks), plus the gaps this README's audit found.</sub>

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ FAQ and troubleshooting

<details>
<summary><b><code>npm test</code> fails with <code>ERR_UNKNOWN_FILE_EXTENSION ".ts"</code></b></summary>

<br>

Your Node is older than 22.18, where type stripping is on by default. Install Node 22.18 or newer (`node -v` to check). Next.js itself runs on older versions, so `npm run dev` may work while the tests do not.

</details>

<details>
<summary><b><code>npm run build</code> fails with <code>No fonts are loaded</code></b></summary>

<br>

The social-card routes fetch the Geist fonts from Google Fonts during the build ([`og.tsx`](src/lib/og.tsx)). With no network, or when the font host fails, `next/og` throws and the build stops, despite the "offline builds fall back" comment in that file. Build with network access, or retry if the failure was transient. A permanent fix, bundled fonts, is on the [roadmap](#-roadmap).

</details>

<details>
<summary><b>I see no particle field</b></summary>

<br>

Check, in order:
* **Is reduced motion on?** Then the field shows one still frame by design.
* **Does the browser have WebGPU or WebGL2?** Without either, the field is absent and the rest of the page is unaffected.
* **Is the browser idle yet?** The field mounts after the browser goes idle, within 2.5 s.

The HUD (<kbd>P</kbd>) says which backend and thread are running, or that none is.

</details>

<details>
<summary><b>How do I compare WebGPU and WebGL2 on my machine?</b></summary>

<br>

Open `/?field=webgl2` and `/` side by side, press <kbd>P</kbd>, and compare the GPU and frame p95 rows. Add `main` (`/?field=main`, `/?field=webgl2,main`) to see the main-thread paths. The [colophon](src/app/colophon/page.tsx) links all four.

</details>

<details>
<summary><b>The field dropped to fewer particles while I was recording the screen</b></summary>

<br>

That is the governor doing its job. A screen recorder competes for the GPU, frames miss their budget, and the tier steps down. It happened while making this README's demo: the first take ran at 8,192 particles, a re-take at 65,536.

</details>

<details>
<summary><b>The contact form says delivery is not configured</b></summary>

<br>

Correct: `POST /api/contact` validates and then answers 501 on purpose, so that the site never claims a message was received. Connect an email provider or CRM where the route's comment says, then answer 202 ([`route.ts`](src/app/api/contact/route.ts)).

</details>

<details>
<summary><b>Why are my benchmark numbers different?</b></summary>

<br>

Micro-benchmarks move with machine load. On the same M4, a busy machine read 3–4× slower. Close other heavy processes and compare medians from repeated runs.

</details>

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ Glossary

| Term | Meaning here |
| :-- | :-- |
| **Curl noise** | A velocity field taken as the curl of a noise potential. It is divergence-free, so particles neither bunch up nor thin out |
| **Compute shader** | A GPU program that is not tied to drawing; here, the WebGPU pass that moves every particle |
| **Transform feedback** | WebGL2's way of writing vertex-shader outputs back into a buffer, used as a compute pass with rasterization off |
| **OffscreenCanvas** | A canvas whose drawing context lives in a worker |
| **Tier** | One of five quality levels (particles × resolution) the governor moves between |
| **p10 / p90** | 10th and 90th percentile of frame intervals in a window |
| **Backoff** | The waiting time before a failed tier is retried; doubles on each failure |
| **Damping ratio, ζ** | $c/(2\sqrt{km})$: below 1 a spring overshoots, above 1 it creeps |
| **`linear()`** | A CSS easing function made of straight segments between stops |
| **RDP** | Ramer–Douglas–Peucker, which keeps the fewest points within a tolerance of a curve |
| **LCP · CLS · INP · TTFB** | Largest Contentful Paint · Cumulative Layout Shift · Interaction to Next Paint · Time to First Byte |
| **LoAF** | Long Animation Frames, a browser API reporting frames that took over 50 ms |
| **Property test** | A test that checks a rule on many generated inputs instead of a few examples |
| **Type stripping** | Node running `.ts` files by erasing type annotations, with no compile step |
| **Literate source** | Code rendered with its comments as prose beside it |

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## ✦ The Mk series

Three studio projects, each in a different stack.

<table>
  <tr>
    <td width="33%" valign="top">
      <sub>MK.01</sub><br>
      <b><a href="https://github.com/667700996/Mk.01-SvelteKit-WebStudio">SvelteKit WebStudio</a></b><br>
      <sub>SvelteKit</sub><br><br>
      A design engineering portfolio in which every interactive piece runs on an engine written for it.
    </td>
    <td width="33%" valign="top">
      <sub>MK.02 · ◉ YOU ARE HERE</sub><br>
      <b><a href="https://github.com/667700996/Mk.02-React-WebStudio">React WebStudio</a></b><br>
      <sub>Next.js · React · WebGPU</sub><br><br>
      A design-engineering portfolio whose hero is a 65,536-particle GPU simulation and whose every claim links to the code that makes it true.
    </td>
    <td width="33%" valign="top">
      <sub>MK.03</sub><br>
      <b><a href="https://github.com/667700996/Mk.03-Rust-SystemMonitor">Rust SystemMonitor</a></b><br>
      <sub>Rust · terminal</sub><br><br>
      omni: a real-time system observatory for the terminal, with a memory.
    </td>
  </tr>
</table>

## ✦ License and credits

[MIT](LICENSE) © 2025 Hwan.

Built with [Next.js](https://nextjs.org), [React](https://react.dev), [Sass](https://sass-lang.com), [Shiki](https://shiki.style), [gray-matter](https://github.com/jonschlinkert/gray-matter), [next-mdx-remote](https://github.com/hashicorp/next-mdx-remote) and [rehype-pretty-code](https://rehype-pretty.pages.dev). Typeset in [Geist](https://vercel.com/font). The accessibility audit used [axe-core](https://github.com/dequelabs/axe-core).

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/divider-dark.svg"><img src="docs/media/divider-light.svg" width="100%" alt=""></picture>

<div align="center">

<sub><b>Commonline Studio</b> · Mk.02 React WebStudio · Seoul</sub>

<sub><a href="#top">↑ Back to top</a> · <a href="https://github.com/667700996/Mk.02-React-WebStudio/issues">Issues</a> · <a href="https://github.com/667700996/Mk.02-React-WebStudio/actions/workflows/ci.yml">CI</a></sub>

</div>

[^gustavson]: Stefan Gustavson and Ashima Arts, 3D simplex noise (MIT), ported line for line to WGSL in [`wgsl.ts:31`](src/lib/field/wgsl.ts#L31) and condensed in GLSL in [`shaders.ts:30`](src/lib/field/shaders.ts#L30).
[^pcg]: PCG integer hashing, [`wgsl.ts:14`](src/lib/field/wgsl.ts#L14) and [`shaders.ts:12-16`](src/lib/field/shaders.ts#L12-L16), chosen over the classic `fract(sin(x) * 43758.5453)` trick for its precision on mobile GPUs.
[^rdp]: Ramer–Douglas–Peucker simplification with vertical error, [`spring.ts:140`](src/lib/spring.ts#L140).
[^vieta]: Vieta's formula $r_1 r_2=\omega_0^2$ for the slow overdamped root, [`spring.ts:86-88`](src/lib/spring.ts#L86-L88).
[^rk4]: Classical fourth-order Runge–Kutta as an independent oracle, [`tests/spring.test.ts:14`](tests/spring.test.ts#L14).
[^mulberry]: mulberry32, "a tiny, fast, well-distributed 32-bit PRNG", [`tests/support/property.ts:9-10`](tests/support/property.ts#L9-L10).
[^tcp]: "The same idea as TCP congestion control", [`governor.ts:9-12`](src/lib/field/governor.ts#L9-L12).
[^cls]: "Largest session window (gaps < 1s, window < 5s), per the metric definition", [`vitals.ts:103`](src/lib/vitals.ts#L103).
