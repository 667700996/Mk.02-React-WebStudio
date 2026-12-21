<a id="top"></a>

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/hero-dark.svg">
  <img src="docs/media/hero-light.svg" width="100%" alt="Commonline Studio, Mk.02 React WebStudio. The tagline “Make complexity feel inevitable.” over curl-noise flow lines stirred by a pointer, the particle field from the site’s hero.">
</picture>

<br>

**A design-engineering portfolio built with Next.js 15 and React 19. Its hero is a 65,536-particle GPU simulation, and its claims link to the code behind them.**

</div>

Commonline Studio is the portfolio site of an independent design-engineering practice in Seoul, built for prospective clients and for engineers who would rather check craft than take it on trust. It shows three things on the page itself: a particle field computed on the GPU, motion from physical springs compiled to CSS, and the site's own source, typeset. This README shows the work first, then follows each claim down to the file, the line and the test that keeps it true.

<div align="center">

<br>

[![CI](https://github.com/667700996/Mk.02-React-WebStudio/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/667700996/Mk.02-React-WebStudio/actions/workflows/ci.yml) [![Next.js 15.5](https://img.shields.io/badge/Next.js-15.5-111112?logo=nextdotjs&logoColor=white)](package.json) [![React 19.1](https://img.shields.io/badge/React-19.1-111112?logo=react&logoColor=61DAFB)](package.json) [![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-111112?logo=typescript&logoColor=3178C6)](tsconfig.json) [![WebGPU + WebGL2](https://img.shields.io/badge/GPU-WebGPU_%2B_WebGL2-ff5d1a)](src/lib/field) [![MIT](https://img.shields.io/badge/license-MIT-4f4f55)](LICENSE)

<br>

<table>
  <tr>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/particles-dark.svg"><img src="docs/media/metrics/particles-light.svg" width="200" alt="65,536 particles on the GPU, simulated per frame"></picture></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/paths-dark.svg"><img src="docs/media/metrics/paths-light.svg" width="200" alt="4 rendering paths: WebGPU or WebGL2, in a worker or on the main thread"></picture></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/tests-dark.svg"><img src="docs/media/metrics/tests-light.svg" width="200" alt="55 tests, with 1,000 property runs per property in CI"></picture></td>
  </tr>
  <tr>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/axe-dark.svg"><img src="docs/media/metrics/axe-light.svg" width="200" alt="0 axe-core violations across 15 routes in both themes"></picture></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/js-dark.svg"><img src="docs/media/metrics/js-light.svg" width="200" alt="116 kB of first-load JavaScript on the home page, production build (Next's figure, including 103 kB shared by all routes)"></picture></td>
    <td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/deps-dark.svg"><img src="docs/media/metrics/deps-light.svg" width="200" alt="8 runtime dependencies, no UI or animation kit"></picture></td>
  </tr>
</table>

**[Demo](#demo)** · **[Gallery](#gallery)** · **[Quick start](#quick-start)** · **[Architecture](#architecture)** · **[Deep dives](#1--a-gpu-particle-field-off-the-main-thread)** · **[Performance](#performance)** · **[Quality](#quality)** · **[The Mk series](#the-mk-series)**

</div>

<br>

<details>
<summary><b>Contents</b></summary>

<br>

| Showcase | Use it | How it works | Proof | Project |
| :-- | :-- | :-- | :-- | :-- |
| [Demo](#demo) | [Quick start](#quick-start) | [Architecture](#architecture) | [Performance](#performance) | [Design decisions](#design-decisions) |
| [Gallery](#gallery) | [Installation](#installation) | [1 · GPU field](#1--a-gpu-particle-field-off-the-main-thread) | [Quality](#quality) | [Lineage](#lineage) |
| [At a glance](#at-a-glance) | [Usage](#usage) | [2 · Governor](#2--a-quality-governor-not-a-guess) | [Accessibility](#accessibility) | [Codebase](#codebase) |
| [Why](#why) | [Reference](#reference) | [3 · Springs](#3--springs-compiled-to-css) | | [Development](#development) |
| | [FAQ](#faq-and-troubleshooting) | [4 · Literate source](#4--literate-source) | | [History](#history) · [Roadmap](#roadmap) |
| | [Glossary](#glossary) | [5 · Instruments](#5--instruments) | | [Mk series](#the-mk-series) · [License](#license-and-credits) |
| | | [Data model](#data-model) | | |

</details>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/divider-dark.svg"><img src="docs/media/divider-light.svg" width="100%" alt=""></picture>

## Demo

Nine seconds of the home page in a production build. The pointer drags a vortex through 65,536 particles, and the trails fade at the same rate whatever the refresh rate.

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/field-demo-dark.webp">
  <img src="docs/media/field-demo-light.webp" width="100%" alt="Screen recording of the home page: the headline “Make complexity feel inevitable.” over a fine grain of particles whose trails swirl around the moving pointer. The caption at the bottom right reads “Field 65,536 particles, WebGPU compute, off main thread” with the live GPU time.">
</picture>
<sub>Recorded from <code>npm start</code> in headless Chrome 159 on an Apple M4 at 1280×720 and 2× density, downscaled to a 960×540, 20 fps WebP. The caption in the corner is live. It is the site’s own <a href="src/components/FieldCaption.tsx"><code>FieldCaption</code></a>.</sub>
</div>

> [!NOTE]
> The field is meant to stay faint behind the text, so a 960-pixel recording undersells it. Run it locally ([Quick start](#quick-start)) and press <kbd>P</kbd> for the live numbers.

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## Gallery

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

The form validates on both sides with one shared function ([`src/lib/contact.ts`](src/lib/contact.ts)). The API route deliberately answers **501** until a delivery provider is connected (see the contact API under [Reference](#contact-api)).

</details>

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## At a glance

The site is five custom engines, each with its own module and tests. They serve a content layer of three concept case studies, three posts with an RSS feed, and generated social cards.

| System | Built from | What it proves | Tested in |
| :-- | :-- | :-- | :-: |
| [GPU particle field](src/lib/field) | WebGPU compute or WebGL2 transform feedback in a worker; curl of simplex noise | 65,536 particles on the GPU, off the main thread ([measured](#performance)) | [`loop.test.ts`](tests/loop.test.ts) |
| [Quality governor](src/lib/field/governor.ts) | learned refresh rate, five tiers, exponential backoff | Picks quality by measuring frames; device hints only seed the first guess | [`governor.test.ts`](tests/governor.test.ts) |
| [Springs → CSS](src/lib/spring.ts) | closed-form solver, curve simplification, CSS `linear()` | Physical motion with zero animation JavaScript per frame | [`spring.test.ts`](tests/spring.test.ts) |
| [Literate source](src/lib/literate.ts) | fifteen modules, a template-aware lexer, build-time highlighting | The site documents its own code, and the pages cannot drift from it | [`literate.test.ts`](tests/literate.test.ts) |
| [Instruments](src/lib/vitals.ts) | Web Vitals HUD, frame histogram, command menu, grid overlay | Performance is shown live, never just asserted | [`vitals`](tests/vitals.test.ts), [`fuzzy`](tests/fuzzy.test.ts), [`keyboard`](tests/keyboard.test.ts) |

## Why

A portfolio claims craft, and a claim is easy to make. This one is built so that each claim can be checked by running something.

| The usual claim | Here, it is | Check it |
| :-- | :-- | :-- |
| "Performant" | A live HUD with a frame histogram and Web Vitals for your own visit | Press <kbd>P</kbd> on any page |
| "Attention to motion" | Springs solved in closed form, compiled to CSS `linear()` at build time | [colophon page](src/app/colophon/page.tsx), [`spring.ts`](src/lib/spring.ts) |
| "Engineering depth" | Two complete GPU backends behind one contract, chosen at runtime | `/?field=webgl2`, `/?field=main` |
| "Clean code" | Fifteen modules typeset on the site, parsed straight from disk | [`sourceIndex.ts`](src/lib/sourceIndex.ts) |
| "Tested" | Property tests with replayable seeds; an RK4 oracle for the springs and a CSS oracle for their easing | `npm test`, [`tests/`](tests) |
| "Accessible" | An axe-core audit of every page template but 404, in both themes; the field, reveals, view transitions and artwork honour reduced motion | [Accessibility](#accessibility) |
| "Lightweight" | No UI kit or animation library; the field's code loads in the worker after first paint | [`package.json`](package.json), [Performance](#performance) |

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## Quick start

You need Node 22.18+ or 23.6+ ([why](#installation)).

```bash
git clone https://github.com/667700996/Mk.02-React-WebStudio.git
cd Mk.02-React-WebStudio
npm ci
npm run dev          # → http://localhost:3000
```

Then press <kbd>P</kbd> for the HUD, <kbd>⌘</kbd> <kbd>K</kbd> for the command menu and <kbd>G</kbd> for the grid.

## Installation

<details>
<summary><b>Requirements, production build and offline notes</b></summary>

<br>

| Requirement | Why |
| :-- | :-- |
| **Node 22.18+ or 23.6+** | `npm test` and `npm run bench` execute TypeScript directly (`node --test "tests/**/*.test.ts"`). Next 15.5 alone would accept Node 18.18+, but the full `npm run check` needs 22.18. CI uses Node 22. `package.json` declares no `engines` field. |
| npm (the lockfile is `package-lock.json`) | `npm ci` reproduces the exact tree, as CI does |
| Network access **during `next build`** | see the warning below |
| A browser with WebGPU or WebGL2, for the field | without either, the page is complete and the field is simply absent |

```bash
npm ci               # exact dependency tree from package-lock.json
npm run build        # prerenders every route except /api/contact
npm start            # serves the production build on http://localhost:3000
```

> [!WARNING]
> **The build fails without network access.** The code comment in `og.tsx` says offline builds fall back to a default face. In practice, `next/og` stops with `Error: No fonts are loaded` when every font fetch fails, and the whole build exits. This happened once in CI ([run on `b489d753`](https://github.com/667700996/Mk.02-React-WebStudio/actions/runs/50770319442)). See [FAQ](#faq-and-troubleshooting).

</details>

## Usage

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

## Architecture

Four places do work: the build, the main thread, a worker and the GPU. Each piece of state has exactly one of them as its owner.

| Owner | Owns | Never touches |
| :-- | :-- | :-- |
| **Build** (`next build`) | pages, posts, literate source, social cards, spring easings | anything per visit |
| **Main thread** | the DOM, React state, input events, the HUD | particle state, GPU calls (in the worker path) |
| **Worker** ([`field.worker.ts`](src/lib/field/field.worker.ts)) | the frame loop, the governor, the GPU context | the DOM |
| **GPU** | every particle: 65,536 × 16 B = 1 MiB (2 MiB on WebGL2, which ping-pongs two buffers), never read back by the CPU | the DOM, main-thread memory |

The two threads talk only in the typed messages of [`protocol.ts`](src/lib/field/protocol.ts). This is the boot sequence; the field waits for the browser to go idle, so it never competes with first paint:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontSize':'14px','actorBkg':'#f4f4f2','actorBorder':'#8b8b92','actorTextColor':'#111112','actorLineColor':'#8b8b92','signalColor':'#8b8b92','signalTextColor':'#78787e','labelBoxBkgColor':'#f4f4f2','labelBoxBorderColor':'#8b8b92','labelTextColor':'#111112','loopTextColor':'#78787e','noteBkgColor':'#ffe3d6','noteBorderColor':'#ff4f00','noteTextColor':'#111112','activationBkgColor':'#ffe3d6','activationBorderColor':'#ff4f00','sequenceNumberColor':'#111112'}}}%%
sequenceDiagram
  accTitle: Field boot sequence
  accDescr: The page hydrates, waits for idle, transfers an OffscreenCanvas to the worker, which starts WebGPU or WebGL2 and reports ready, or reports unsupported so the page retries once on the main thread.
  participant P as Page (prerendered)
  participant F as Field.tsx
  participant W as field.worker.ts
  participant G as GPU
  P->>F: hydrated
  Note right of F: waits for idle, at most 2.5 s
  F->>W: init · OffscreenCanvas (transferred) · size · theme · motion · tier · prefer
  W->>G: createRenderer: WebGPU, else WebGL2
  alt a renderer starts
    W-->>F: ready · api · gpuTimer · capacity
    loop every animation frame while visible
      W->>G: frame(time, dt, pointer)
      G-->>W: GPU time, when timer queries exist
    end
    W-->>F: stats every 500 ms
    W-->>F: tier · reason, on each change
  else no GPU context in the worker
    W-->>F: unsupported
    Note right of F: retries once on the main thread
  end
  F->>W: resize · pointer · theme · motion · visible · dispose
```

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## 1 · A GPU particle field, off the main thread

**Motivation.** A hero animation is usually a video or a canvas loop on the main thread, and both cost the page something: bytes, or input latency. This one is computed where pixels are made, and in the worker path it keeps the main thread free.

**Principle.** Each particle is advected by the curl of a scalar potential built from two octaves of 3D simplex noise[^gustavson], with time as the third axis. A curl field is divergence-free, so particles neither clump nor thin out:

```math
\psi(\mathbf{p},t)=\mathrm{snoise}(0.62\,\mathbf{p},\;0.05\,t)+0.28\,\mathrm{snoise}(1.7\,\mathbf{p}+17,\;0.09\,t),\qquad
\mathbf{v}=0.06\left(\frac{\partial\psi}{\partial y},\;-\frac{\partial\psi}{\partial x}\right)
```

The derivatives are central differences with $`e=0.0035`$. The pointer adds a vortex with a Gaussian falloff $`f=e^{-\lvert\mathbf{d}\rvert^{2}/0.045}\,s`$, where $`\mathbf{d}`$ is the offset from the pointer and $`s`$ its eased-in strength:

```math
\mathbf{v}\;\leftarrow\;\mathbf{v}+f\left(2.4\,\mathbf{d}^{\perp}+0.6\,\mathbf{d}+0.35\,\mathbf{v}_{\text{pointer}}\right)
```

Each particle lives $`\mathrm{mix}(5,11,\mathrm{fract}(7.31\cdot\text{seed}))`$ seconds, then respawns at a PCG-hashed position[^pcg] ([`wgsl.ts:105-145`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/wgsl.ts#L105-L145), [`shaders.ts:117-157`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/shaders.ts#L117-L157)).

Trails come from persistence, not geometry. Every frame dims the previous one by a per-second factor and subtracts a floor:

```math
c' = \max\!\left(c\cdot p^{\,\Delta t}-\tfrac{1.5}{255},\;0\right),\qquad p = 0.1
```

Raising $`p`$ to $`\Delta t`$ makes the fade identical at 60 Hz and 120 Hz. The floor matters because multiplication alone stalls in an 8-bit target: one 60 Hz frame multiplies by $`0.1^{1/60}\approx 0.962`$, and a texel of 1/255 times 0.962 rounds back to 1/255, and ghosts never clear. Ink per particle is normalised by on-screen density, so a phone and an ultrawide display look equally dense:

```math
\text{opacity}=\min\!\left(0.2,\;0.11\left(\frac{\rho_{\text{ref}}}{\rho}\right)^{0.75}\right),\qquad \rho_{\text{ref}}=\frac{16384}{1440\times 900}
```

**Choosing a path.** A canvas accepts exactly one kind of context for its whole life. So WebGPU takes the context only after it holds a device and every pipeline has compiled, and a refusal anywhere still leaves the canvas free for WebGL2 ([`select.ts`](src/lib/field/select.ts)):

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#78787e','edgeLabelBackground':'#ffe3d6','textColor':'#111112'}}}%%
flowchart TD
  accTitle: How the field chooses a thread and an API
  accDescr: After idle, use a worker if OffscreenCanvas transfer is available, then try WebGPU unless WebGL2 is forced; any WebGPU refusal falls back to WebGL2; a worker with no GPU context retries once on the main thread; otherwise the field is absent.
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
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff4f00,color:#111112
```

**Implementation.** Both backends draw the same picture in different shapes. WebGPU updates particles **in place** in one storage buffer with a 256-wide compute workgroup and draws them as instanced quads, because WebGPU has no point size. WebGL2 ping-pongs two buffers through transform feedback with rasterization off:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#78787e','edgeLabelBackground':'#ffe3d6','textColor':'#111112'}}}%%
block-beta
  columns 5
  h1["WebGPU · one frame: a queue write, then one command buffer"]:5
  a1["queue.writeBuffer<br/>144 B of uniforms"] a2["compute pass<br/>simulate in place<br/>⏱ timestamp 0"] a3["render pass<br/>fade previous trail"] a4["same pass<br/>instanced quads<br/>⏱ timestamp 1"] a5["copyTextureToTexture<br/>→ canvas"]
  h2["WebGL2 · four passes"]:5
  b1["set uniforms"] b2["1 · simulate<br/>transform feedback<br/>RASTERIZER_DISCARD"] b3["2 · persist<br/>fade into the other<br/>framebuffer"] b4["3 · deposit<br/>points, premultiplied"] b5["4 · present<br/>blitFramebuffer"]
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff4f00,color:#111112
  class h1,h2 soft
  class a2,b2 sig
```

<details>
<summary>Static fallback for this diagram</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/frame-anatomy-dark.svg"><img src="docs/media/diagrams/frame-anatomy-light.svg" alt="Static image of one frame. WebGPU: write uniforms, compute pass, render pass that fades the trail and draws instanced quads, copy to the canvas. WebGL2: set uniforms, simulate with transform feedback, persist, deposit points, blit"></picture>

</details>

Uniform blocks are laid out by hand to WGSL's alignment rules, where a `vec4f` must start on a 16-byte boundary. They are written through one `ArrayBuffer` with `Float32Array` and `Uint32Array` views, so integers keep their bit patterns. This is the simulation block, drawn in bytes, 16 to a row ([`wgsl.ts:86-98`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/wgsl.ts#L86-L98)); the other blocks are in [`docs/field-uniforms.md`](docs/field-uniforms.md):

```mermaid
%%{init: {'theme':'base','packet':{'bitsPerRow':16,'showBits':false},'themeVariables':{'fontSize':'14px','primaryTextColor':'#111112','textColor':'#78787e','packet':{'blockFillColor':'#f4f4f2','blockStrokeColor':'#8b8b92','labelColor':'#111112','titleColor':'#78787e','startByteColor':'#8b8b92','endByteColor':'#8b8b92'}}}}%%
packet-beta
  accTitle: Simulation uniform layout
  accDescr: 64 bytes: time, dt, aspect, count in the first 16; pointer vec4f at 16; velocity vec4f at 32; frame u32 at 48; padding to 64.
  title struct Simulation · 64 bytes · one row per 16-byte vec4f slot
  0-3: "0–3 · time · f32"
  4-7: "4–7 · dt · f32"
  8-11: "8–11 · aspect · f32"
  12-15: "12–15 · count · u32"
  16-31: "16–31 · pointer · vec4f (xy, strength)"
  32-47: "32–47 · velocity · vec4f (xy per second)"
  48-51: "48–51 · frame · u32"
  52-63: "52–63 · padding"
```

<details>
<summary>Static fallback for this diagram</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/simulation-packet-dark.svg"><img src="docs/media/diagrams/simulation-packet-light.svg" alt="Static image of the 64-byte Simulation uniform: time, dt, aspect and count in bytes 0 to 15, pointer at 16, velocity at 32, frame at 48, padding to 64"></picture>

</details>

The loop, the governor and the page talk only to one interface. The GPU API underneath is a runtime detail, not a fork in the code ([`backend.ts`](src/lib/field/backend.ts)):

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','textColor':'#78787e','classText':'#111112'}}}%%
classDiagram
  accTitle: The renderer contract
  accDescr: FieldRenderer interface implemented by WebGPURenderer and WebGL2Renderer; FieldLoop draws through it and asks the Governor for a tier.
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

The loop that drives it is a small state machine, and its edges are exercised by the tests in [`tests/loop.test.ts`](tests/loop.test.ts):

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','textColor':'#78787e','edgeLabelBackground':'#ffe3d6','compositeBackground':'transparent','compositeTitleBackground':'#f4f4f2','compositeBorder':'#8b8b92','stateLabelColor':'#111112','transitionColor':'#8b8b92','transitionLabelColor':'#111112'}}}%%
stateDiagram-v2
  accTitle: Loop lifecycle
  accDescr: Booting becomes Ready, Unsupported or Released; inside Ready the loop moves between Running, Paused and Still; dispose always ends in Released.
  direction TB
  [*] --> Booting: init
  Booting --> Ready: renderer resolves, queued messages replayed in order
  Booting --> Unsupported: no GPU API, reported not thrown
  Booting --> Released: dispose arrives first, GPU freed when it lands
  state Ready {
    direction TB
    [*] --> Paused
    Running --> Paused: off screen or tab hidden
    Paused --> Running: in view again
    Running --> Still: reduced motion, one still frame, redrawn once per resize burst
    Still --> Running: motion allowed
  }
  Ready --> Released: dispose, nothing reaches the renderer after
  Released --> [*]
  Unsupported --> [*]
```

**Performance.** On an Apple M4 with headless Chrome 159 at a 2880×1718 drawing buffer, all four paths hold 60 fps at 65,536 particles with **3.2–4.2 ms of GPU time** per frame ([Performance](#performance)). The field's code, both backends and their shaders, is fetched by the worker after first paint: **≈ 11.0 kB gzipped**, outside the page bundle.

**Testing.** [`tests/loop.test.ts`](tests/loop.test.ts) drives the real loop with a fake renderer and a fake clock: queued messages, visibility, reduced motion, disposal races, missing backends, tier steps and pointer easing. The shaders themselves are exercised by running each path in the browser (see the four-path chart under [Performance](#performance)).

**Source.** [`wgsl.ts`](src/lib/field/wgsl.ts) · [`webgpu.ts`](src/lib/field/webgpu.ts) · [`shaders.ts`](src/lib/field/shaders.ts) · [`renderer.ts`](src/lib/field/renderer.ts) · [`loop.ts`](src/lib/field/loop.ts) · [`select.ts`](src/lib/field/select.ts) · [`Field.tsx`](src/components/Field.tsx) · [byte reference](docs/field-uniforms.md)

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## 2 · A quality governor, not a guess

**Motivation.** User-agent sniffing and device lists age badly, and they say nothing about a laptop on battery or a tab beside a video call. The field asks a better question: *are frames arriving on time right now?*

**Principle.** Frame intervals are collected in windows of 30. The display's refresh interval is **learned** as the 10th percentile of the last 240 intervals, clamped to the 240–60 Hz range, so a 120 Hz panel is held to a 120 Hz budget. Then quality moves one tier at a time. A step down is quick, because a dropped frame is felt at once. A step up is slow. A tier that failed is retried only after an exponentially growing backoff, the same idea as TCP congestion control[^tcp]:

| Rule | Value | Source |
| :-- | :-- | :-- |
| Overrun | p90 > 1.45 × refresh, in **2** consecutive windows → down one tier | [`governor.ts:139-149`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/governor.ts#L139-L149) |
| Headroom | p90 < 1.2 × refresh for **3 s**, and GPU time ≤ ½ refresh → up one tier | [`governor.ts:151-166`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/governor.ts#L151-L166) |
| Cooldown | 1 s after any change | [`governor.ts:67`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/governor.ts#L67) |
| Backoff | 2 s for a failed tier, doubling to a 60 s cap | [`governor.ts:68-69`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/governor.ts#L68-L69) |
| Pause | intervals > 250 ms restart the window: a hidden tab is not load | [`governor.ts:55`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/governor.ts#L55) |
| 30 Hz | a steady 30 fps counts as a 30 Hz panel only if the GPU is idle (< 8 ms) | [`governor.ts:94-102`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/governor.ts#L94-L102) |

| Tier | Particles | Resolution | First guess when |
| :-- | --: | :-- | :-- |
| T0 | 4,096 | ½ | |
| T1 | 8,192 | ¾ | coarse pointer, ≤ 4 GB of memory or ≤ 4 cores |
| T2 | 16,384 | full | otherwise |
| T3 | 32,768 | full | ≥ 10 cores |
| T4 | 65,536 | full | |

**Implementation.** The governor is pure and clock-free. Time is passed in, so every policy above can be tested frame by frame. The first guess comes from what the platform reveals ([`initialTier`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/governor.ts#L177-L181)) and is corrected within seconds.

The chart below is the real `createGovernor` on the simulated device from the repository's own test ([`tests/governor.test.ts:34`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/governor.test.ts#L34)). Tiers up to T2 fit a 60 Hz budget; T3 and above drop to 38 fps. The line is the richest tier reached in each second ([generator](docs/scripts/readme-data.ts)):

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontSize':'13px','xyChart':{'backgroundColor':'transparent','titleColor':'#78787e','xAxisLabelColor':'#78787e','xAxisTitleColor':'#78787e','xAxisLineColor':'#8b8b92','xAxisTickColor':'#8b8b92','yAxisLabelColor':'#78787e','yAxisTitleColor':'#78787e','yAxisLineColor':'#8b8b92','yAxisTickColor':'#8b8b92','plotColorPalette':'#ff4f00'}}}}%%
xychart-beta
  accTitle: Governor run on the test device
  accDescr: Tier over 90 seconds: it holds 16,384 particles and probes 32,768 at 3.5, 9.9, 16.3, 27.1, 46.0 and 80.8 seconds, each probe failing and the gaps never shrinking.
  title "Particles (×1024) per second, 90 s on the simulated device"
  x-axis "seconds" 0 --> 89
  y-axis "particles (×1024)" 0 --> 36
  line [16, 16, 16, 32, 32, 32, 16, 16, 16, 32, 32, 32, 32, 16, 16, 16, 32, 32, 32, 16, 16, 16, 16, 16, 16, 16, 16, 32, 32, 32, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 32, 32, 32, 32, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 32, 32, 32, 32, 16, 16, 16, 16, 16, 16]
```

<details>
<summary>Static fallback and how to reproduce</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/governor-run-dark.svg"><img src="docs/media/diagrams/governor-run-light.svg" alt="Static chart of the governor on the test device: 16,384 particles most of the time, with failed probes of 32,768 at 3.5, 9.9, 16.3, 27.1, 46.0 and 80.8 seconds"></picture>

The gaps between probes never shrink (6.4, 6.4, 10.8, 18.9, 34.8 s), because every failure doubles the tier's backoff. The device: `noisy(tier <= 2 ? 1000 / 60 : 1000 / 38)` with jitter from `mulberry32(7)`, fed to `createGovernor({ tierCount: 5, initial: 2 })` one interval at a time, as `simulate()` does in [`tests/governor.test.ts`](tests/governor.test.ts), but with a fresh `mulberry32(7)`. Inside the test file the generator is shared with earlier tests, so its probes fall about a second later.

</details>

**Performance.** About 0.1 µs per frame sample; the measured median is in [Hot paths](#performance).

**Testing.** In [`tests/governor.test.ts`](tests/governor.test.ts):

* climbs when frames are on time, and falls when they are not;
* converges without oscillating, with retry gaps that never shrink (each at least 95 % of the last);
* learns 120 Hz;
* refuses to read an overloaded 30 fps as a 30 Hz panel;
* ignores spikes and pauses;
* lets a busy GPU veto upgrades;
* never leaves the tier range (property test);
* starts conservatively on constrained hardware.

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## 3 · Springs compiled to CSS

**Motivation.** Spring physics usually means a JavaScript animation library running every frame. Here the physics runs once, at build time. The browser receives plain CSS that its compositor can run on its own.

**Principle.** A damped harmonic oscillator, $`m\ddot{x}+c\dot{x}+kx=0`$, with natural frequency $`\omega_0=\sqrt{k/m}`$ and damping ratio $`\zeta=c/(2\sqrt{km})`$. Each regime is solved exactly ([`spring.ts:48-100`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/spring.ts#L48-L100)), so sampling has no integration error:

| Regime | Displacement $`x(t)`$ from the target |
| :-- | :-- |
| $`\zeta\lt 1`$ (underdamped) | $`e^{-\zeta\omega_0 t}\left(A\cos\omega_d t+B\sin\omega_d t\right)`$, with $`\omega_d=\omega_0\sqrt{1-\zeta^2}`$ |
| $`\lvert\zeta-1\rvert\lt 10^{-6}`$ (critical) | $`(A+Bt)\,e^{-\omega_0 t}`$ |
| $`\zeta\gt 1`$ (overdamped) | $`C_1e^{r_1t}+C_2e^{r_2t}`$, with $`r_2=-\zeta\omega_0-\omega_0\sqrt{\zeta^2-1}`$ and $`r_1=\omega_0^2/r_2`$ |

The overdamped slow root $`r_1`$ comes from Vieta's formula[^vieta] ($`r_1r_2=\omega_0^2`$). Written the textbook way, $`-\zeta\omega_0+\omega_0\sqrt{\zeta^2-1}`$, it is a difference of nearly equal numbers and cancels to zero for large $`\zeta`$.

**Implementation.**

1. Solve the spring in closed form.
2. Find the settling time: the first $`t`$ after which the displacement $`\lvert x\rvert\lt 10^{-3}`$ and $`\lvert\dot{x}\rvert\lt 10^{-3}\,\omega_0`$.
3. Sample every millisecond.
4. Simplify with a vertical-error Ramer–Douglas–Peucker pass[^rdp] to the fewest points within 0.002 of the true curve.
5. Print a CSS `linear()` easing whose percentages carry as many digits as the duration needs.

[`motionTokens.ts`](src/lib/motionTokens.ts) compiles the three shipped springs into custom properties. Browsers without `linear()` get `cubic-bezier(0.16, 1, 0.3, 1)` over 480, 760 and 1,000 ms.

| Token | $`k \cdot c \cdot m`$ | $`\zeta`$ | Settles | Overshoot | Stops | Used for |
| :-- | :-- | --: | --: | --: | --: | :-- |
| `--spring-snappy` | 420 · 36 · 1 | 0.878 | 425 ms | 0.3 % | 22 | button press, `/source` arrows |
| `--spring-gentle` | 170 · 19 · 1 | 0.729 | 763 ms | 3.5 % | 24 | command menu, view transitions |
| `--spring-bouncy` | 260 · 13 · 1 | 0.403 | 1015 ms | 25.1 % | 46 | toasts, button icons |

The three curves, sampled from `solveSpring` every 25 ms ([generator](docs/scripts/readme-data.ts)). Bouncy is the one that overshoots to 1.25 and rings; gentle rises later and peaks at 1.035; snappy is the earliest to flatten at 1:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontSize':'13px','xyChart':{'backgroundColor':'transparent','titleColor':'#78787e','xAxisLabelColor':'#78787e','xAxisTitleColor':'#78787e','xAxisLineColor':'#8b8b92','xAxisTickColor':'#8b8b92','yAxisLabelColor':'#78787e','yAxisTitleColor':'#78787e','yAxisLineColor':'#8b8b92','yAxisTickColor':'#8b8b92','plotColorPalette':'#8b8b92, #3d7be0, #ff4f00'}}}}%%
xychart-beta
  accTitle: Spring progress curves
  accDescr: Bouncy overshoots to 1.25 and rings to 1 by about 1 s; gentle peaks at 1.035 near 350 ms; snappy reaches 1 by about 300 ms with 0.3 percent overshoot.
  title "grey: snappy · blue: gentle · orange: bouncy"
  x-axis "milliseconds" 0 --> 1100
  y-axis "progress" 0 --> 1.3
  line [0, 0.097, 0.29, 0.488, 0.656, 0.782, 0.87, 0.928, 0.964, 0.985, 0.996, 1.001, 1.003, 1.003, 1.003, 1.002, 1.001, 1.001, 1.001, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
  line [0, 0.045, 0.153, 0.292, 0.437, 0.575, 0.696, 0.797, 0.877, 0.936, 0.979, 1.007, 1.024, 1.033, 1.035, 1.034, 1.03, 1.025, 1.02, 1.015, 1.011, 1.007, 1.005, 1.002, 1.001, 1, 0.999, 0.999, 0.999, 0.999, 0.999, 0.999, 0.999, 0.999, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
  line [0, 0.072, 0.251, 0.483, 0.721, 0.932, 1.093, 1.197, 1.245, 1.246, 1.213, 1.16, 1.1, 1.043, 0.996, 0.962, 0.943, 0.937, 0.941, 0.953, 0.967, 0.982, 0.995, 1.006, 1.012, 1.015, 1.015, 1.013, 1.01, 1.006, 1.003, 1, 0.998, 0.996, 0.996, 0.996, 0.997, 0.998, 0.999, 1, 1, 1.001, 1.001, 1.001, 1.001]
```

<details>
<summary>Static fallback for this chart</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/spring-curves-dark.svg"><img src="docs/media/diagrams/spring-curves-light.svg" alt="Static chart of the three spring curves: bouncy overshoots to 1.25 and rings, gentle peaks at 1.035, snappy settles first"></picture>

</details>

**Performance.** Compiling a spring (solve, sample 1,016 points for bouncy, simplify to 46) takes a fraction of a millisecond ([Hot paths](#performance)). It runs once per token, at build time.

**Testing.** In [`tests/spring.test.ts`](tests/spring.test.ts), the headline tests are oracles:

* The closed form must match a classical RK4 integrator[^rk4] on random springs in every regime.
* The emitted CSS, evaluated the way a browser interpolates `linear()`, must track the true motion.

At 1,000 property runs this harness found a 17.7-second spring whose stops were 0.0066 off. Percentages printed to two decimals could not resolve 1 ms on a long curve, so precision now scales with the duration (commit [`394eae0f`](https://github.com/667700996/Mk.02-React-WebStudio/commit/394eae0f)). Springs longer than 20 s are refused instead of exhausting memory.

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## 4 · Literate source

**Motivation.** A portfolio that says "clean code" should let you read the code without leaving the site, and the pages must never drift from the repository.

**Principle.** Fifteen modules, listed in reading order in [`sourceIndex.ts`](src/lib/sourceIndex.ts), are read from disk at build time and split into prose and code. A top-level comment becomes prose; JSDoc becomes structured prose, with lists and emphasis. Everything else stays code with its original line numbers. Shiki highlights it with the high-contrast GitHub themes.

The hard part is knowing whether a `//` is a comment or code inside an embedded shader. The parser has to know, at the end of every line, whether it is still inside a template literal. A small lexer tracks exactly that much of JavaScript ([`literate.ts:111-205`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/literate.ts#L111-L205)):

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#78787e','edgeLabelBackground':'#ffe3d6','textColor':'#111112'}}}%%
flowchart LR
  accTitle: The literate lexer's states
  accDescr: From code, quotes enter strings, backticks enter template literals whose dollar-brace substitutions return to code, slash-star enters block comments, a slash after an operator or keyword enters a regex, and slash-slash ignores the rest of the line.
  code(["code<br/>(brace depth counted)"]):::sig
  str["string"]
  tpl["template literal"]:::soft
  sub["substitution<br/>(code, depth 0)"]
  blk["block comment"]
  rgx["regex literal"]
  eol(["rest of line ignored"])
  code -- "quote" --> str -- "matching quote" --> code
  code -- "backtick" --> tpl -- "backtick" --> code
  tpl -- "dollar brace" --> sub -- "closing brace,<br/>depth 0" --> tpl
  code -- "slash star" --> blk -- "star slash" --> code
  code -- "slash after an operator,<br/>bracket or keyword;<br/>not a JSX tag" --> rgx -- "slash outside<br/>a character class" --> code
  code -- "slash slash" --> eol
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff4f00,color:#111112
```

The regex rule is the classic one: a `/` that follows an operator, an opening bracket or a keyword such as `return` starts a regex, unless it is plainly a JSX tag (`</tag>` or `/>`).

**Performance.** Parsing all fifteen modules (2,703 lines by `wc -l`) takes **1.76 ms** (`npm run bench`, Apple M4). It used to take 42 ms, as recorded in the commit that fixed it. The benchmark harness exposed a keyword look-behind that ran on every character, and now it runs only on a slash (commit [`a0ad22fe`](https://github.com/667700996/Mk.02-React-WebStudio/commit/a0ad22fe)).

**Testing.** In [`tests/literate.test.ts`](tests/literate.test.ts):

* The round-trip test parses **every** listed module and fails if a single code line is lost.
* Backticks inside strings, regexes and nested substitutions must not fool the lexer.
* Neither must JSX closing tags.

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## 5 · Instruments

**Motivation.** "Fast" is a claim. A frame histogram for the visit you are in is evidence.

**Principle.** The HUD reads raw browser signals through `PerformanceObserver`, with no analytics script and no library. It holds them in small external stores that React reads with `useSyncExternalStore`, so a new value re-renders only the subscribing components and their children, nothing above them:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#78787e','edgeLabelBackground':'#ffe3d6','textColor':'#111112'}}}%%
flowchart LR
  accTitle: Signals, stores and views of the instruments
  accDescr: PerformanceObserver entries, navigation timing and long frames feed vitals.ts; worker stats feed field/stats.ts; the HUD, LiveVitals and FieldCaption read those stores; frame intervals go straight to the HUD.
  subgraph signals ["Browser signals"]
    direction TB
    po["PerformanceObserver<br/>largest-contentful-paint<br/>layout-shift · event · resource"]
    nav["navigation timing<br/>getEntriesByType"]
    loaf["long-animation-frame<br/>or longtask"]
    raf["requestAnimationFrame<br/>intervals"]
    wk["worker stats<br/>every 500 ms"]
  end
  subgraph stores ["External stores"]
    direction TB
    vit["vitals.ts"]:::soft
    fst["field/stats.ts"]:::soft
  end
  subgraph views ["Views"]
    direction TB
    hud["DevOverlays · HUD"]:::sig
    live["LiveVitals"]
    cap["FieldCaption"]
  end
  po & nav & loaf --> vit
  wk --> fst
  vit --> hud & live
  fst --> hud & cap
  raf --> hud
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff4f00,color:#111112
```

**Implementation.**

* CLS uses the metric's session-window definition: gaps under 1 s, windows under 5 s, the largest window wins ([`vitals.ts:103`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L103)).
* INP here is the longest event duration of the worst interaction. That is a simplification of the field metric, which drops outliers on long visits ([`vitals.ts:124-135`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L124-L135)).
* Long animation frames come from the LoAF API where it exists, and from `longtask` elsewhere.
* Frame intervals are kept only while the HUD is open. They live in component state, not a store, because nothing else needs them.
* The command menu ranks with a subsequence matcher ([`fuzzy.ts`](src/lib/fuzzy.ts)): word starts beat inner matches, and substrings beat scattered letters.

**Testing.** [`tests/vitals.test.ts`](tests/vitals.test.ts) pins the ratings to the published Core Web Vitals thresholds, inclusive at the boundary. [`tests/fuzzy.test.ts`](tests/fuzzy.test.ts) checks ranking and that highlight indices always point at the query's characters.

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## Data model

Content is plain files and typed arrays. No CMS and no database; every page is prerendered from these:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontSize':'13px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#ffe3d6','textColor':'#78787e','edgeLabelBackground':'#ffe3d6','labelBackground':'#ffe3d6','relationLabelBackground':'#ffe3d6','relationLabelColor':'#111112','rowOdd':'#f4f4f2','rowEven':'#ffffff','attributeBackgroundColorOdd':'#f4f4f2','attributeBackgroundColorEven':'#ffffff'}}}%%
erDiagram
  accTitle: Content model
  accDescr: Selected fields only. Projects, posts and source modules each have one generated social card; a source module is parsed into one or more sections.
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
    string id PK "file name in content/posts"
    boolean featured
    string title
    string date "ISO date"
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
    Block[] prose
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
| `POST` | [`content/posts/`](content/posts) (`.md` / `.mdx` with front matter, read by [`posts.ts`](src/lib/posts.ts)) | 3 | `/blog/[slug]`, `/feed.xml` |
| `SOURCE_MODULE` | [`sourceIndex.ts`](src/lib/sourceIndex.ts) | 15 | `/source/[slug]` |
| `OG_CARD` | [`og.tsx`](src/lib/og.tsx) | one per page above | `…/opengraph-image` |

A post's front matter:

```yaml
---
title: "Post title"          # expected
date: 2026-01-31             # expected; YAML dates are normalised to ISO strings
excerpt: "One line."         # optional; see the excerpt rule below
category: "Engineering"      # optional
tags: [webgpu, motion]       # optional
featured: true               # optional; default false
---
```

The excerpt rule: `excerpt` if set, else `description`, else the body cut to 157 characters plus an ellipsis when it is longer than 160 ([`posts.ts:40-45`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/posts.ts#L40-L45)).

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## Reference

Every knob the project exposes. There is no `.env`, and the app reads no environment variables of its own.

<details open>
<summary><b>npm scripts</b></summary>

<br>

| Script | Runs |
| :-- | :-- |
| `npm run dev` | `next dev` |
| `npm run build` | `next build`: every route prerendered except `/api/contact` |
| `npm start` | `next start` |
| `npm run lint` | `eslint` (`next/core-web-vitals` + `next/typescript`) |
| `npm run typecheck` | `next typegen && tsc --noEmit` (strict) |
| `npm test` | `node --test "tests/**/*.test.ts"` (warning flag omitted) |
| `npm run check` | lint → typecheck → test → build ([timings](#the-check-pipeline)) |
| `npm run bench` | `node scripts/bench.ts` ([results](#performance)) |

</details>

<details>
<summary><b>Environment variables (tests only)</b></summary>

<br>

| Variable | Default | Effect |
| :-- | :-- | :-- |
| `PROPERTY_RUNS` | per property: 200 in the harness, 40–400 where a test sets its own | when set, overrides every property's count; CI sets `1000` |
| `PROPERTY_SEED` | `24301` (`0x5eed`) | base seed of each property's generator; a failure prints it with the run number and the input |

```bash
PROPERTY_RUNS=5000 npm test        # search harder
PROPERTY_SEED=<seed> PROPERTY_RUNS=<N> npm test   # replay: the seed, and N ≥ the n of "run n/N"; whole suite
```

</details>

<details>
<summary><b>Site configuration</b></summary>

<br>

[`src/lib/siteConfig.ts`](src/lib/siteConfig.ts) holds the name, tagline, location, canonical URL (`https://commonline.studio`), navigation and social links. The canonical URL feeds the sitemap, the RSS feed and the social cards.

The theme choice is stored in `localStorage['theme']` (`light` or `dark`; removed means "follow the system"). An inline script applies it before first paint, so the page never flashes ([`themeScript.ts`](src/lib/themeScript.ts)).

[`next.config.ts`](next.config.ts) turns on React strict mode, removes `X-Powered-By`, and sends four security headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, and a `Permissions-Policy` that disables camera, microphone and geolocation.

</details>

<a id="contact-api"></a>

<details>
<summary><b>Contact API</b></summary>

<br>

`POST /api/contact` with a JSON body. The same validator runs in the form and on the server ([`contact.ts`](src/lib/contact.ts)).

| Field | Rule |
| :-- | :-- |
| `name` | required |
| `email` | required, `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$` |
| `company` | optional |
| `reason` | optional; if given, one of `Opportunity`, `Project`, `Collaboration`, `Something else` |
| `message` | 10 to 2,000 characters |

| Status | When |
| :-- | :-- |
| `400` | the body is not JSON |
| `422` | validation failed; `errors` names each field |
| `501` | valid, but **no delivery provider is configured**. The route never claims receipt and never logs personal data ([`route.ts`](src/app/api/contact/route.ts)) |

</details>

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## Performance

All figures were measured on 2026-12-21 on an **Apple M4 (Mac16,12), Node 22.18.0, Google Chrome 159 headless**, against `npm start`. Browser runs used a 1440×900 viewport at 2× density on a 60 Hz display; the field element measured 1440×859, a 2880×1718 drawing buffer. Each procedure is written down in [`docs/measurements.md`](docs/measurements.md). The figures show what the code does on capable hardware. They are not a promise for every device; the governor exists for the rest.

**The field, from the live HUD** (three loads of `/`, read 16 s after load):

| Metric | Load 1 | Load 2 | Load 3 |
| :-- | --: | --: | --: |
| Frame rate · p50 · p99 | 60 fps · 16.7 · 16.8 ms | 60 fps · 16.7 · 16.8 ms | 60 fps · 16.7 · 16.8 ms |
| GPU time (WebGPU, worker) | 4.06 ms | 4.19 ms | 3.20 ms |
| Largest Contentful Paint | 128 ms | 80 ms | 72 ms |
| Cumulative Layout Shift | 0.000 | 0.000 | 0.000 |
| Long animation frames | 1 (92 ms, first load on a cold profile) | 0 | 0 |

**Four paths, one picture.** Each path was measured in its own load, separate from the three above, and each held all 65,536 particles at 60 Hz. GPU time stays near a fifth of the 16.7 ms budget; the governor's busy veto would trigger at half:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontSize':'13px','xyChart':{'backgroundColor':'transparent','titleColor':'#78787e','xAxisLabelColor':'#78787e','xAxisTitleColor':'#78787e','xAxisLineColor':'#8b8b92','xAxisTickColor':'#8b8b92','yAxisLabelColor':'#78787e','yAxisTitleColor':'#78787e','yAxisLineColor':'#8b8b92','yAxisTickColor':'#8b8b92','plotColorPalette':'#ff4f00'}}}}%%
xychart-beta
  accTitle: GPU time on four paths
  accDescr: WebGPU worker 3.22 ms, WebGL2 worker 3.72 ms, WebGPU main 3.20 ms, WebGL2 main 3.81 ms.
  title "GPU time per frame at 65,536 particles (ms)"
  x-axis ["WebGPU · worker · 3.22", "WebGL2 · worker · 3.72", "WebGPU · main · 3.20", "WebGL2 · main · 3.81"]
  y-axis "milliseconds, up to half the 60 Hz budget" 0 --> 8.4
  bar [3.22, 3.72, 3.20, 3.81]
```

<details>
<summary>Static fallback for this chart</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/four-paths-dark.svg"><img src="docs/media/diagrams/four-paths-light.svg" alt="Static bar chart of GPU time: WebGPU worker 3.22 ms, WebGL2 worker 3.72 ms, WebGPU main 3.20 ms, WebGL2 main 3.81 ms"></picture>

</details>

**Hot paths** (`npm run bench`: warm-up, then 30–40 batches; median and p10–p90; idle machine, three runs agreed within 5 %):

| Benchmark | Median | p10–p90 |
| :-- | --: | :-- |
| Compile the bouncy spring to `linear()`: solve, sample, simplify | 0.144 ms | 0.141–0.156 |
| Simplify a 1,000-point spring curve | 0.024 ms | 0.024–0.025 |
| Governor, 10,000 frame samples | 0.947 ms | 0.929–1.015 |
| Parse all 15 `/source` modules (2,703 lines by `wc -l`) | 1.760 ms | 1.717–1.831 |
| Fuzzy-rank 5 labels for 4 queries | 1.93 µs | 1.91–1.97 |

> [!TIP]
> Load matters. With a server and a browser running on the same machine, the same benchmark reads 3–4× slower (0.58 ms, 0.09 ms, 3.4 ms, 5.5 ms, 6.1 µs). Compare runs on an idle machine.

**Bundle** (`npm run build`):

| Item | Size |
| :-- | --: |
| Home route page JS | 5.52 kB (116 kB first load) |
| Shared first-load JS, all routes | 103 kB |
| Field code, both backends and shaders, fetched by the worker after first paint | 11.0 kB gzip (3.0 kB + 26.1 kB raw) |
| Prerendered routes | 55 in the prerender manifest: 29 pages, 21 social cards, the 404 page, feed, sitemap, robots and favicon (Next's progress counter says 58). `/api/contact` is dynamic |

Not measured: Lighthouse, other devices, Firefox and Safari. Lighthouse budgets in CI are on the [roadmap](#roadmap).

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## Quality

The decisions most likely to regress silently are each held in place by a test. One decision per row, with the exact test that fails if it is undone:

| Decision | Guarded by |
| :-- | :-- |
| The governor must converge, not oscillate | [`governor` · converges on the richest sustainable tier and stops oscillating](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/governor.test.ts#L34) |
| A slow device must not redefine its own budget | [`governor` · a steady 30 fps cannot redefine the budget as 30 Hz — unless the GPU proves it idle](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/governor.test.ts#L59) |
| A busy GPU vetoes upgrades | [`governor` · a busy GPU vetoes upgrades even while frames are on time](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/governor.test.ts#L84) |
| Messages before the backend exists are not lost | [`loop` · messages sent before the backend exists are queued and replayed in order](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/loop.test.ts#L96) |
| Reduced motion means no animation frames at all | [`loop` · reduced motion renders one still and never schedules a frame](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/loop.test.ts#L126) |
| A dispose race never leaks a GPU device | [`loop` · a dispose that arrives first still releases the GPU when it lands](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/loop.test.ts#L144) |
| Closed-form springs are correct | [`spring` · the closed form agrees with numerical integration in every damping regime](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/spring.test.ts#L31) |
| The compiled CSS is the motion, not an approximation of it | [`spring` · the compiled CSS, as a browser would evaluate it, tracks the true motion](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/spring.test.ts#L127) |
| Extreme springs stay finite | [`spring` · extreme springs stay finite: heavy overdamping and near-zero damping](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/spring.test.ts#L145) |
| `/source` never drops code | [`literate` · every listed module parses without losing a single code line](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/literate.test.ts#L82) |
| JSX does not break the lexer | [`literate` · JSX closing and self-closing tags are not mistaken for regular expressions](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/literate.test.ts#L117) |
| Dates never shift with the build machine's timezone | [`format` · formats date-only strings without shifting the day](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/format.test.ts#L8) |
| Shortcuts work on non-Latin layouts | [`keyboard` · falls back to the physical key on non-Latin layouts](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/keyboard.test.ts#L12) |
| Malformed requests never throw | [`contact` · treats malformed request bodies as missing fields instead of throwing](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/contact.test.ts#L11) |

### The check pipeline

`npm run check` runs the same four steps as CI; CI also sets `PROPERTY_RUNS=1000` ([`ci.yml`](.github/workflows/ci.yml)). Each step below was timed on its own with its npm script, on an idle Apple M4 with a warm cache; together they come to 12.0 s. `npm run check`, timed as one command, took 11.4 s:

```mermaid
%%{init: {'theme':'base','gantt':{'fontSize':14,'sectionFontSize':14,'barHeight':26,'barGap':8,'topPadding':60,'leftPadding':90},'themeVariables':{'fontSize':'13px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','textColor':'#78787e','titleColor':'#78787e','sectionBkgColor':'transparent','altSectionBkgColor':'transparent','sectionBkgColor2':'transparent','gridColor':'#8b8b92','taskBkgColor':'#ffe3d6','taskBorderColor':'#ff4f00','taskTextColor':'#111112','taskTextLightColor':'#111112','taskTextDarkColor':'#111112','taskTextOutsideColor':'#78787e','doneTaskBkgColor':'#f4f4f2','doneTaskBorderColor':'#8b8b92','activeTaskBkgColor':'#ffe3d6','activeTaskBorderColor':'#ff4f00','critBkgColor':'#ff4f00','critBorderColor':'#ff4f00','todayLineColor':'transparent'}}}%%
gantt
  accTitle: npm run check timeline
  accDescr: Each step timed on its own: ESLint 1.6 s, typecheck 1.1 s, tests 0.5 s, next build 8.9 s; 12.0 s in sequence. npm run check as one command took 11.4 s.
  title Steps of npm run check, each timed alone
  dateFormat x
  axisFormat %-S s
  tickInterval 2second
  section Static
    ESLint · 1.6 s             :done, lint, 0, 1560ms
    types · 1.1 s              :done, types, after lint, 1080ms
  section Tests
    0.5 s                      :active, test, after types, 470ms
  section Build
    next build · 8.9 s         :crit, build, after test, 8890ms
```

### Property tests without a framework

[`tests/support/property.ts`](tests/support/property.ts) is a 66-line harness on seeded mulberry32 generators[^mulberry]. When a property fails, the report names the run, the base seed and the input. Inputs are drawn in sequence, so replaying run n needs the same seed and at least n runs, and the input itself is printed too. One exception: the governor's spike property also draws frame jitter from a generator shared by its whole file ([`governor.test.ts:20-21`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/governor.test.ts#L20-L21)), so its failures replay only when that file runs in the same order:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#78787e','edgeLabelBackground':'#ffe3d6','textColor':'#111112'}}}%%
flowchart TB
  accTitle: Property-test loop
  accDescr: A seeded generator produces an input; if the property holds it repeats for PROPERTY_RUNS; a failure prints the run, the seed and the input so PROPERTY_SEED replays it.
  seed(["mulberry32(PROPERTY_SEED)"]):::sig --> gen["generate an input<br/>a spring · a curve · a label · a frame stream"]
  gen --> holds{{"does the property hold?"}}
  holds -- "yes, next of PROPERTY_RUNS" --> gen
  holds -- "every run passed" --> pass(["pass"])
  holds -- "no" --> fail["fail with a replayable report<br/>run n of N · PROPERTY_SEED · input · message"]:::soft
  fail -. "same PROPERTY_SEED, PROPERTY_RUNS ≥ n" .-> seed
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff4f00,color:#111112
```

The 55 tests by suite: literate 10, governor 9, loop 9, spring 9, fuzzy 5, color, contact and format 3 each, keyboard and vitals 2 each.

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## Accessibility

Accessibility is part of the definition of done. It is checked with axe-core on one route of every page template except the 404 page, in both themes ([procedure](docs/measurements.md#accessibility-audit)).

| Audit | Result |
| :-- | :-- |
| axe-core 4.11.0, injected into the production build | **0 violations** |
| Routes | 15, one or more per page template (404 not audited): `/`, `/work/halo`, `/work/flux`, `/work/axiom`, `/about`, `/blog`, three posts, `/contact`, `/colophon`, `/source`, `/source/spring`, `/privacy`, `/terms` |
| Themes | light and dark, 30 runs in total |

* **Motion.** Under `prefers-reduced-motion`, reveal animations, view transitions, artwork loops and the field stop; the field simulates 180 steps at once, shows that single still image and schedules no animation frames ([tested](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/loop.test.ts#L126)). Not yet gated: some hover, press and demonstration motions, among them the button press, icon and arrow nudges, the work-card zoom, the navigation icons, the scroll-progress bar and the colophon's easing-run and spring-run dots (the spring-run dot is a full 1 s spring; see for example [`_base.scss:264-293`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/styles/_base.scss#L264-L293)).
* **Keyboard.** The command menu, case-study stepping, the HUD and the grid all have shortcuts and visible focus. The theme switch is a radio group with arrow keys.
* **Semantics.** The command menu is a native `<dialog>` with an ARIA combobox and `aria-activedescendant` ([`CommandMenu.tsx`](src/components/CommandMenu.tsx)).
* **Contrast.** Code uses Shiki's high-contrast GitHub themes; the dark one replaced `github-dark` after the axe audit flagged its contrast (commit [`394eae0f`](https://github.com/667700996/Mk.02-React-WebStudio/commit/394eae0f)).
* **Progressive.** Content is never hidden without JavaScript: reveal animations apply only under a `.js` class ([`_base.scss:369`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/styles/_base.scss#L369)). Without a GPU API, nothing but the decoration is missing.

> [!IMPORTANT]
> axe runs locally, not in CI. Adding it to CI is on the [roadmap](#roadmap).

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## Design decisions

The choices that shape the code, the alternative each one rules out, and the reason.

| Decision | Instead of | Because |
| :-- | :-- | :-- |
| Simulate on the GPU; never read particles back | CPU particles in a canvas loop | 65,536 particles cost a few milliseconds of GPU time and nothing on the main thread |
| Run the loop in a worker through `OffscreenCanvas` | the main thread | input and layout never wait for a frame |
| Two complete backends behind one interface | WebGPU only, or WebGL2 only | WebGPU where it exists, the same picture everywhere else |
| Measure frames to pick quality | user-agent or device lists | it adapts to battery, thermals and other tabs, not just to the model |
| Exact spring solutions sampled at 1 ms | numerical integration | no step-size error; any instant can be evaluated directly |
| Render source pages from the files on disk | hand-written code excerpts | the pages cannot drift from the code |
| `node:test` with type stripping | Jest or Vitest | no test framework to install; tests run on the toolchain CI already has |
| A 66-line property harness | a property-testing library | seeds that replay exactly, no dependency |
| The contact route answers 501 until delivery exists | pretending to accept messages | never claim receipt of a message nobody will read |

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## Lineage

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

## Codebase

Measured at commit [`19121afd`](https://github.com/667700996/Mk.02-React-WebStudio/tree/19121afd75c7b293d6a5fd585e7f426bd23b4e5c), tracked source, style, test, content and config files (method below): 116 files and 12,725 lines. That is 10,477 lines of code, 659 of comments and 1,589 blank.

Inside `src/lib/field`, the two backends are the largest files, and their shaders add 448 lines more:

```mermaid
%%{init: {'theme':'base','treemap':{'valueFontSize':14,'labelFontSize':16},'themeVariables':{'fontSize':'13px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','textColor':'#111112','cScale0':'#ffc9b0','cScale1':'#ffe3d6','cScale2':'#f4f4f2','cScale3':'#e4e4e0','cScaleLabel0':'#111112','cScaleLabel1':'#111112','cScaleLabel2':'#111112','cScaleLabel3':'#111112'}}}%%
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
    "wiring": 201
```

<details>
<summary>Static fallback for this diagram</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/field-treemap-dark.svg"><img src="docs/media/diagrams/field-treemap-light.svg" alt="Static treemap of src/lib/field: backends webgpu.ts 389 and renderer.ts 376 lines, shaders 237 and 211, loop 285 and governor 181, and five small wiring files"></picture>

</details>

| Area | Files | Code | Comments | Blank |
| :-- | --: | --: | --: | --: |
| [`src/styles`](src/styles) | 8 | 3,132 | 78 | 654 |
| [`src/components`](src/components) | 30 | 2,169 | 80 | 275 |
| [`src/app`](src/app) | 22 | 1,584 | 6 | 137 |
| [`src/lib/field`](src/lib/field) | 11 | 1,384 | 262 | 234 |
| [`src/lib`](src/lib), other | 21 | 1,229 | 175 | 159 |
| [`tests`](tests) | 11 | 701 | 42 | 88 |
| config, content, hooks, scripts, CI | 13 | 278 | 16 | 42 |

<sub>Method: <code>git ls-files</code> for <code>.ts .tsx .scss .mdx .md .mjs .yml .json</code>, excluding <code>docs/</code>, READMEs and the lockfile. A line is blank if empty after trimming, and a comment if it starts with <code>//</code> or lies inside a block comment. Shader source inside template strings counts as code. Per-area totals equal <code>wc -l</code>.</sub>

The field is the most commented area, at 16 % of its non-blank lines against 6 % overall, because its comments carry the reasoning the math needs.

<details>
<summary><b>Repository layout</b></summary>

```text
.
├── .github/workflows/ci.yml   CI: lint, typecheck, test (1,000 runs), build
├── content/posts/             three posts (.md / .mdx)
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

## Development

What a change needs before it lands on `main`. Copy the list into the pull request:

- [ ] `npm run check` passes: lint, strict types, 55 tests and a production build
- [ ] `PROPERTY_RUNS=1000 npm test` passes, as CI will run it
- [ ] new behaviour comes with a test, as a property where the input space is large
- [ ] motion respects `prefers-reduced-motion`
- [ ] a module worth reading is listed in [`sourceIndex.ts`](src/lib/sourceIndex.ts); the round-trip test then covers it

Line-number links in this README are pinned to commit `19121afd`, so they keep pointing at the lines they describe. Update them when those lines change. The governor and spring chart data come from [`docs/scripts/readme-data.ts`](docs/scripts/readme-data.ts), which runs the real modules: `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON docs/scripts/readme-data.ts`. After a change, re-check by hand: the test counts (`npm test`), the codebase table (method above), the bench table (`npm run bench`) and the build sizes (`npm run build`).

[**CI**](.github/workflows/ci.yml) runs on every push to `main` and on every pull request. One job, on Ubuntu with Node 22 and a 15-minute timeout:

```bash
npm ci
npm run lint && npm run typecheck
PROPERTY_RUNS=1000 npm test
npm run build
```

Editor and sync duplicates such as `Field 2.tsx` are ignored by `.gitignore` (`* [2-9].*`), and the codebase statistics on `/source` skip them too ([`sourceFiles.ts`](src/lib/sourceFiles.ts)).

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## History

There are 187 commits up to `19121afd`, in a linear history with no merges. The milestones below come from the 15 that have a message:

| Date | Milestone | Commit |
| :-- | :-- | :-- |
| 2025-11-22 | First upload | [`5c9d8025`](https://github.com/667700996/Mk.02-React-WebStudio/commit/5c9d8025) |
| 2025-12-04 | Build output ignored | [`e896dd3c`](https://github.com/667700996/Mk.02-React-WebStudio/commit/e896dd3c) |
| 2026-10-08 | Redesign as a systematic, minimal portfolio | [`7a489a43`](https://github.com/667700996/Mk.02-React-WebStudio/commit/7a489a43) |
| 2026-10-08 | Proof-of-craft layer: live vitals, instruments, transitions, playground | [`bc328585`](https://github.com/667700996/Mk.02-React-WebStudio/commit/bc328585) |
| 2026-12-18 | Field and source surfaced in the interface | [`a390b3d2`](https://github.com/667700996/Mk.02-React-WebStudio/commit/a390b3d2) |
| 2026-12-18 | Proof-in-code links, RSS feed, CI enabled | [`33a1fcad`](https://github.com/667700996/Mk.02-React-WebStudio/commit/33a1fcad) |
| 2026-12-18 | WebGPU compute backend behind a shared renderer contract | [`2ee55be4`](https://github.com/667700996/Mk.02-React-WebStudio/commit/2ee55be4) |
| 2026-12-18 | Benchmark harness; a quadratic scan in the lexer fixed | [`a0ad22fe`](https://github.com/667700996/Mk.02-React-WebStudio/commit/a0ad22fe) |
| 2026-12-18 | Hardening across engines | [`394eae0f`](https://github.com/667700996/Mk.02-React-WebStudio/commit/394eae0f) |
| 2026-12-18 | The four rendering paths on the colophon | [`b1e146fa`](https://github.com/667700996/Mk.02-React-WebStudio/commit/b1e146fa) |

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## Roadmap

Only things that do not exist yet. Each card names what is missing today:

```mermaid
%%{init: {'theme':'base','themeVariables':{'fontSize':'13px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','textColor':'#111112','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2'}}}%%
kanban
  gates[Quality gates]
    g1[axe-core in CI, today a local audit]
    g2[Lighthouse budgets in CI, never measured]
    g3[Offline-safe social cards, the build needs Google Fonts]
    g4[Declare Node 22.18 in package.json engines]
    g5[Gate hover and press transitions under reduced motion]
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
    s2[Testimonials section, with media]
```

<details>
<summary>Static fallback for this diagram</summary>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/roadmap-dark.svg"><img src="docs/media/diagrams/roadmap-light.svg" alt="Static image of the roadmap board with four columns: quality gates, delivery, content engine and services"></picture>

</details>

<sub>A selection from <a href="docs/next-steps.md"><code>docs/next-steps.md</code></a>, which also lists larger ideas not shown here, minus what has shipped since it was written (RSS, generated social cards, JSON-LD, sitemap, CI with lint and type checks), plus gaps found while checking the code: the `engines` field and reduced-motion gating.</sub>

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## FAQ and troubleshooting

<details>
<summary><b><code>npm test</code> fails with <code>ERR_UNKNOWN_FILE_EXTENSION ".ts"</code></b></summary>

<br>

Your Node does not strip types by default; that needs 22.18+ or 23.6+. Install one of those (`node -v` to check). Next.js itself runs on older versions, so `npm run dev` may work while the tests do not.

</details>

<details>
<summary><b><code>npm run build</code> fails with <code>No fonts are loaded</code></b></summary>

<br>

The social-card routes fetch the Geist fonts from Google Fonts during the build ([`og.tsx`](src/lib/og.tsx)). With no network, or when the font host fails, `next/og` throws and the build stops, despite the "offline builds fall back" comment in that file. Build with network access, or retry if the failure was transient. A permanent fix, bundled fonts, is on the [roadmap](#roadmap).

</details>

<details>
<summary><b>I see no particle field</b></summary>

<br>

Check, in order:

* **Is reduced motion on?** Then the field shows one still frame by design.
* **Does the browser have WebGPU or WebGL2?** Without either, the field is absent and the rest of the page is unaffected.
* **Is the browser idle yet?** The field mounts after the browser goes idle, within 2.5 s.

The HUD (<kbd>P</kbd>) shows a Field section with the backend and thread when the field runs, and no Field section when it does not.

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

Machine load moves micro-benchmarks a lot (see the tip under [Performance](#performance)). Close other heavy processes and compare medians from repeated runs.

</details>

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## Glossary

| Term | Meaning here |
| :-- | :-- |
| **Curl noise** | A velocity field taken as the curl of a noise potential. It is divergence-free, so particles neither bunch up nor thin out |
| **Compute shader** | A GPU program that is not tied to drawing; here, the WebGPU pass that moves every particle |
| **Transform feedback** | WebGL2's way of writing vertex-shader outputs back into a buffer, used as a compute pass with rasterization off |
| **OffscreenCanvas** | A canvas whose drawing context lives in a worker |
| **Tier** | One of five quality levels (particles × resolution) the governor moves between |
| **p10 / p90** | 10th and 90th percentile of frame intervals: p90 per 30-frame window, p10 over the last 240 intervals |
| **Backoff** | The waiting time before a failed tier is retried; doubles on each failure |
| **Damping ratio, ζ** | $`c/(2\sqrt{km})`$: below 1 a spring overshoots, above 1 it creeps |
| **`linear()`** | A CSS easing function made of straight segments between stops |
| **RDP** | Ramer–Douglas–Peucker, which keeps the fewest points within a tolerance of a curve |
| **LCP · CLS · INP · TTFB** | Largest Contentful Paint · Cumulative Layout Shift · Interaction to Next Paint · Time to First Byte |
| **LoAF** | Long Animation Frames, a browser API reporting frames that took over 50 ms |
| **Property test** | A test that checks a rule on many generated inputs instead of a few examples |
| **Type stripping** | Node running `.ts` files by erasing type annotations, with no compile step |
| **Literate source** | Code rendered with its comments as prose beside it |

<p align="right"><sub><a href="#top">↑ Back to top</a></sub></p>

## The Mk series

Three studio projects, each in a different stack.

<table>
  <tr>
    <td width="33%" valign="top">
      <sub>MK.01</sub><br>
      <b><a href="https://github.com/667700996/Mk.01-SvelteKit-WebStudio">SvelteKit WebStudio</a></b><br>
      <sub>SvelteKit</sub><br><br>
      A design-engineering portfolio in which every interactive piece runs on an engine written for it.
    </td>
    <td width="33%" valign="top">
      <sub>MK.02 · ◉ YOU ARE HERE</sub><br>
      <b><a href="https://github.com/667700996/Mk.02-React-WebStudio">React WebStudio</a></b><br>
      <sub>Next.js · React · WebGPU</sub><br><br>
      A portfolio whose hero is a GPU particle field, whose motion is compiled from springs, and whose source is typeset on the site.
    </td>
    <td width="33%" valign="top">
      <sub>MK.03</sub><br>
      <b><a href="https://github.com/667700996/Mk.03-Rust-SystemMonitor">Rust SystemMonitor</a></b><br>
      <sub>Rust · terminal</sub><br><br>
      omni: a real-time system observatory for the terminal, with a memory.
    </td>
  </tr>
</table>

## License and credits

[MIT](LICENSE) © 2025 Hwan.

Built with [Next.js](https://nextjs.org), [React](https://react.dev), [Sass](https://sass-lang.com), [Shiki](https://shiki.style), [gray-matter](https://www.npmjs.com/package/gray-matter), [next-mdx-remote](https://www.npmjs.com/package/next-mdx-remote) and [rehype-pretty-code](https://rehype-pretty.pages.dev). Typeset in [Geist](https://vercel.com/font). The accessibility audit used [axe-core](https://www.deque.com/axe/).

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/divider-dark.svg"><img src="docs/media/divider-light.svg" width="100%" alt=""></picture>

<div align="center">

<sub><b>Commonline Studio</b> · Mk.02 React WebStudio · Seoul</sub>

<sub><a href="#top">↑ Back to top</a> · <a href="https://github.com/667700996/Mk.02-React-WebStudio/issues">Issues</a> · <a href="https://github.com/667700996/Mk.02-React-WebStudio/actions/workflows/ci.yml">CI</a></sub>

</div>

[^gustavson]: Stefan Gustavson and Ashima Arts, 3D simplex noise (MIT), ported line for line to WGSL in [`wgsl.ts:31`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/wgsl.ts#L31) and condensed in GLSL in [`shaders.ts:30`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/shaders.ts#L30).
[^pcg]: PCG integer hashing, [`wgsl.ts:14`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/wgsl.ts#L14) and [`shaders.ts:12-16`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/shaders.ts#L12-L16), chosen over the classic `fract(sin(x) * 43758.5453)` trick for its precision on mobile GPUs.
[^rdp]: Ramer–Douglas–Peucker simplification with vertical error, [`spring.ts:140`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/spring.ts#L140).
[^vieta]: Vieta's formula r₁r₂ = ω₀² for the slow overdamped root, [`spring.ts:86-89`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/spring.ts#L86-L89).
[^rk4]: Classical fourth-order Runge–Kutta as an independent oracle, [`tests/spring.test.ts:14`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/spring.test.ts#L14).
[^mulberry]: mulberry32, "a tiny, fast, well-distributed 32-bit PRNG", [`tests/support/property.ts:9-10`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/support/property.ts#L9-L10).
[^tcp]: "The same idea as TCP congestion control", [`governor.ts:9-12`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/governor.ts#L9-L12).
[^cls]: "Largest session window (gaps < 1s, window < 5s), per the metric definition", [`vitals.ts:103`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L103).
