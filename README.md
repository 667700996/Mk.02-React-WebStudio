<a id="top"></a>

<div align="center">

<h1>
<picture>
  <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/media/hero-mobile-dark.svg">
  <source media="(max-width: 600px)" srcset="docs/media/hero-mobile-light.svg">
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/hero-dark.svg">
  <img src="docs/media/hero-light.svg" width="100%" alt="Commonline · Mk.02 React WebStudio. Make complexity feel inevitable.">
</picture>
</h1>

**A design-engineering portfolio with a GPU particle field, springs compiled to CSS and source code you&nbsp;can&nbsp;read&nbsp;as&nbsp;prose.**

<sub>By [Hwan](https://github.com/667700996) · Mk.02 of the three-part [Mk&nbsp;series](#-the-mk-series)</sub>

[![CI status](https://github.com/667700996/Mk.02-React-WebStudio/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/667700996/Mk.02-React-WebStudio/actions/workflows/ci.yml) [![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-30363d?logo=typescript&logoColor=white)](tsconfig.json) [![Next.js 15.5](https://img.shields.io/badge/Next.js-15.5-30363d?logo=nextdotjs&logoColor=white)](package.json) [![React 19.1](https://img.shields.io/badge/React-19.1-30363d?logo=react&logoColor=white)](package.json) [![Licence: MIT](https://img.shields.io/badge/licence-MIT-30363d)](LICENSE)

**[Contents](#-contents)**&nbsp;· **[Why](#-why)**&nbsp;· **[Gallery](#-gallery)**&nbsp;· **[Quick&nbsp;start](#-quick-start)**&nbsp;· **[Architecture](#-architecture)**&nbsp;· **[Deep&nbsp;dives](#-deep-dives)**&nbsp;· **[Performance](#-performance)**&nbsp;· **[Quality](#-quality-and-correctness)**&nbsp;· **[Mk&nbsp;series](#-the-mk-series)**

</div>

**Commonline** runs its particle shader twice: on the GPU, to draw up to 65,536 particles, and on the CPU, to explain one of them. A compiler written for this site turns its own GLSL and WGSL into WebAssembly. It foretells where a particle will be in two seconds, tells whose ink a pixel holds, and lets the GPU judge both. It also writes shaders of its own: choose any number in the source, and the GPU draws what that line would give everywhere at once. It proves, instead of testing, that the GLSL and the WGSL move every particle alike. It differentiates the simulation by itself, which uncovers the hidden lines along which the flow tears. And it takes a flow that you write, checks, translates and proves it, puts it in force while the field runs, and packs it into a link.

It is the portfolio of Hwan. It holds three interface concepts, and it typesets 35 of its own source files as pages to read. Its motion is spring physics, solved at build time and shipped as plain CSS. Four commands run it locally, the [Roadmap](#-roadmap) covers deployment, and questions go to the [issues](https://github.com/667700996/Mk.02-React-WebStudio/issues).

```sh
git clone https://github.com/667700996/Mk.02-React-WebStudio.git
cd Mk.02-React-WebStudio
npm ci
npm run dev
```

Use Node 22.18+ or 23.6+, which the tests need ([Installation](#-installation)).

## ◆ Demo

_The clip shows the site foretell where one particle will be, score the forecast against the GPU and name the values behind one number._

<div align="center">
<a href="docs/media/trace-demo-light.webp"><picture>
  <source media="(prefers-reduced-motion: reduce) and (max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/media/trace-still-mobile-dark.webp">
  <source media="(prefers-reduced-motion: reduce) and (max-width: 600px)" srcset="docs/media/trace-still-mobile-light.webp">
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/media/trace-still-dark.webp">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/trace-still-light.webp">
  <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/media/trace-demo-mobile-dark.webp">
  <source media="(max-width: 600px)" srcset="docs/media/trace-demo-mobile-light.webp">
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/trace-demo-dark.webp">
  <img src="docs/media/trace-demo-light.webp" width="100%" alt="The shader debugger: a dashed ring counts down to where one particle should be, the particle reaches it, the miss reads in ten-thousandths of a pixel, and a click on a value dims every line that value does not depend on">
</picture></a>
</div>

<p align="center"><sub>This is the page <code>/trace</code>, and the empty orange ring over the code marks the pointer. The clip plays once; open it, or reload the page, to see it again.</sub></p>

<details>
<summary><b>How the clip was made</b></summary>

<br>

The clip was recorded on 2026-12-29 from a production build in Chrome 159 on an Apple M4. The page is as visitors see it, cropped to the debugger; only the ring at the pointer was added. The version for phones stops at the landing, because the code sits further down that page.

The frames and the figures in them are as recorded. A young particle well inside the frame was chosen, because one near the edge or the end of its life leaves before the two seconds are up. [Demo recording](docs/measurements.md#demo-recording) gives every step.

</details>

<p align="center">
<a href="#four-paths"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/particles-dark.svg"><img src="docs/media/metrics/particles-light.svg" width="134" alt="65,536 particles at the top quality tier, simulated on the GPU each frame"></picture></a>
<a href="#agreement"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/twin-dark.svg"><img src="docs/media/metrics/twin-light.svg" width="134" alt="0.001 px median distance between the GPU's particles and the CPU's, after 600 frames on an Apple M4"></picture></a>
<a href="#-quality-and-correctness"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/tests-dark.svg"><img src="docs/media/metrics/tests-light.svg" width="134" alt="139 tests, with 1,000 runs per property in CI"></picture></a>
<a href="#-accessibility"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/axe-dark.svg"><img src="docs/media/metrics/axe-light.svg" width="134" alt="0 accessibility violations found by an automated axe-core audit of 13 routes in both themes, at a 1440×900 viewport"></picture></a>
<a href="#bundle"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/js-dark.svg"><img src="docs/media/metrics/js-light.svg" width="134" alt="132.8 kB of gzipped JavaScript that the home page of the production build loads before the field starts; the field loads up to 11.7 kB more after first paint"></picture></a>
<a href="package.json"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/deps-dark.svg"><img src="docs/media/metrics/deps-light.svg" width="134" alt="8 npm runtime dependencies, dev dependencies aside, with no UI kit and no animation library"></picture></a>
</p>

<details>
<summary><b>Where each number comes from</b></summary>

<br>

- **65,536 particles.** The top tier of the [quality governor](#a-quality-governor-not-a-guess), simulated on the GPU each frame ([Four paths](#four-paths)).
- **0.001&nbsp;px from the GPU.** The median distance between the GPU's particles and the CPU's, after 600 frames from the same start on an Apple M4 ([Agreement](#agreement)).
- **139 tests.** `npm test` runs them all, and CI sets 1,000 runs per property ([Quality and correctness](#-quality-and-correctness)).
- **0 axe violations.** An automated axe-core audit covered 13 routes in both themes, at a 1440×900 viewport ([procedure](docs/measurements.md#accessibility-audit)).
- **132.8&nbsp;kB of home page JavaScript.** The gzip size of what the production build loads before the field starts; the field loads up to 11.7&nbsp;kB more after first paint ([Bundle](#bundle)).
- **8 dependencies.** The npm runtime dependencies in [`package.json`](package.json), dev dependencies aside, with no UI kit and no animation library.

</details>

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

<picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/media/divider-mobile-dark.svg"><source media="(max-width: 600px)" srcset="docs/media/divider-mobile-light.svg"><source media="(prefers-color-scheme: dark)" srcset="docs/media/divider-dark.svg"><img src="docs/media/divider-light.svg" width="100%" alt=""></picture>

## ◆ Contents

_Every section, grouped by what you came for._

◆&nbsp;**See it**<br>
[Demo](#-demo)&nbsp;· [At&nbsp;a&nbsp;glance](#-at-a-glance)&nbsp;· [Why](#-why)&nbsp;· [Gallery](#-gallery)

◆&nbsp;**Use it**<br>
[Quick&nbsp;start](#-quick-start)&nbsp;· [Installation](#-installation)&nbsp;· [Usage](#-usage)&nbsp;· [Reference](#-reference)&nbsp;· [FAQ](#-faq-and-troubleshooting)&nbsp;· [Glossary](#-glossary)

◆&nbsp;**Understand it**<br>
[Architecture](#-architecture)&nbsp;· [Deep&nbsp;dives](#-deep-dives)&nbsp;· [Data&nbsp;model&nbsp;and&nbsp;formats](#-data-model-and-formats)<br>
<sub>[GPU&nbsp;particle&nbsp;field](#a-gpu-particle-field-off-the-main-thread)&nbsp;· [Shader&nbsp;debugger](#a-shader-debugger-on-the-cpu)&nbsp;· [Quality&nbsp;governor](#a-quality-governor-not-a-guess)&nbsp;· [Springs&nbsp;compiled&nbsp;to&nbsp;CSS](#springs-compiled-to-css)&nbsp;· [Literate&nbsp;source](#literate-source)&nbsp;· [Instruments](#instruments)</sub>

◆&nbsp;**Check it**<br>
[Performance](#-performance)&nbsp;· [Quality&nbsp;and&nbsp;correctness](#-quality-and-correctness)&nbsp;· [Accessibility](#-accessibility)

◆&nbsp;**Behind it**<br>
[Design&nbsp;decisions](#-design-decisions)&nbsp;· [Lineage](#-lineage)&nbsp;· [Codebase](#-codebase)&nbsp;· [Development](#-development)&nbsp;· [History](#-history)&nbsp;· [Roadmap](#-roadmap)&nbsp;· [The&nbsp;Mk&nbsp;series](#-the-mk-series)&nbsp;· [Licence](#-licence-and-credits)

## ◆ At a glance

_Six systems written for this site do the work, from the particle field to the debugger that explains it._

| Part | What it does |
| :-- | :-- |
| **GPU particle field** | Simulates up to 65,536 curl-noise particles by WebGPU compute or WebGL2 transform feedback, in a worker where the browser allows it.<br><sub>Source: [`src/lib/field`](src/lib/field) · Tests: [`loop.test.ts`](tests/loop.test.ts)</sub> |
| **Shader debugger** | Compiles the field's own GLSL and WGSL for the CPU, runs them in step with the GPU, foretells one particle's path, explains one pixel's colour, shows what any value was computed from, maps any value over the whole canvas, proves that both languages compute the same differentiates the flow to show where it tears, and puts a flow of the visitor's own in force.<br><sub>Source: [`src/lib/shader`](src/lib/shader), [`src/lib/trace`](src/lib/trace) · Tests: [`shader.test.ts`](tests/shader.test.ts), [`trace.test.ts`](tests/trace.test.ts), [`picture.test.ts`](tests/picture.test.ts), [`faults.test.ts`](tests/faults.test.ts), [`write.test.ts`](tests/write.test.ts), [`prove.test.ts`](tests/prove.test.ts), [`derive.test.ts`](tests/derive.test.ts), [`folds.test.ts`](tests/folds.test.ts), [`law.test.ts`](tests/law.test.ts)</sub> |
| **Quality governor** | Chooses the particle count by timing real frames: it learns a frame budget from the fastest recent frames and backs off from a tier that failed.<br><sub>Source: [`governor.ts`](src/lib/field/governor.ts) · Tests: [`governor.test.ts`](tests/governor.test.ts)</sub> |
| **Springs → CSS** | Solves damped springs in closed form at build time and prints them as CSS `linear()` easings, so no animation JavaScript runs per frame.<br><sub>Source: [`spring.ts`](src/lib/spring.ts) · Tests: [`spring.test.ts`](tests/spring.test.ts)</sub> |
| **Literate source** | Reads 35 modules from disk at build time and typesets them as prose beside code, so the pages cannot drift from the files.<br><sub>Source: [`literate.ts`](src/lib/literate.ts) · Tests: [`literate.test.ts`](tests/literate.test.ts)</sub> |
| **Instruments** | Shows a HUD with the Web Vitals and a frame histogram of your own visit, a fuzzy command menu and a layout grid.<br><sub>Source: [`vitals.ts`](src/lib/vitals.ts) · Tests: [`vitals.test.ts`](tests/vitals.test.ts), [`fuzzy.test.ts`](tests/fuzzy.test.ts)</sub> |

The site also holds three concept case studies. It can publish posts with an RSS feed too, but it has none, so its Insights page stays out of the menus. Unfamiliar terms are in the [Glossary](#-glossary).

### Hard problems, and what solved them

The code had to solve seven problems; each entry gives the fix and where to check it. The [Deep dives](#-deep-dives) tell the longer story.

- **A port of a shader is a different program.** The noise multiplies by 0.142857142857, which is just above one seventh in 32 bits and just below it in 64. A port in ordinary JavaScript numbers therefore strays by 74&nbsp;px in 300 frames, so the shader itself is compiled. Code: [`interpret.ts`](src/lib/shader/interpret.ts) · [A shader debugger on the CPU](#a-shader-debugger-on-the-cpu)
- **A canvas keeps the first kind of context it gives out.** WebGPU claims the canvas only after a device and every pipeline exist, so a refusal before then still leaves the canvas free for WebGL2. One gap remains, a throw after the claim, which only the worker paths can recover from. Code: [`webgpu.ts`](src/lib/field/webgpu.ts) · [A GPU particle field, off the main thread](#a-gpu-particle-field-off-the-main-thread)
- **An 8-bit texel (one pixel of the trail texture) multiplied by 0.962 each frame never reaches zero.** 1/255&nbsp;×&nbsp;0.962 rounds back to 1/255, so a fixed floor is subtracted each frame as well. Code: [`backend.ts`](src/lib/field/backend.ts) · [A GPU particle field, off the main thread](#a-gpu-particle-field-off-the-main-thread)
- **A slow device looks like a slow display.** A steady 30&nbsp;fps counts as a 30&nbsp;Hz display only while the GPU is idle. Test: [a steady 30&nbsp;fps cannot redefine the budget](tests/governor.test.ts) · [A quality governor, not a guess](#a-quality-governor-not-a-guess)
- **The textbook overdamped root cancels to zero at large damping ratios.** Vieta's formula gives it without the cancellation. Code: [`spring.ts:86-89`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/spring.ts#L86-L89) · [Springs compiled to CSS](#springs-compiled-to-css)
- **Two decimals of a percentage in `linear()` cannot resolve 1&nbsp;ms on a long curve.** A property run found a 17.7&nbsp;s spring whose progress was 0.0066 off; precision now scales with duration. Commit: [`394eae0`](https://github.com/667700996/Mk.02-React-WebStudio/commit/394eae0f) · [Springs compiled to CSS](#springs-compiled-to-css)
- **A `//` inside a shader string is code, not a comment.** The lexer tracks template literals across lines, and [a test](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/literate.test.ts#L33-L42) pins it. A keyword look-behind on every character once made it quadratic; it now runs only on a slash. Commit: [`a0ad22f`](https://github.com/667700996/Mk.02-React-WebStudio/commit/a0ad22fe) · [Literate source](#literate-source)

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Why

_You do not have to believe this portfolio: you can measure it, read it and test it while it runs._

Each reason names the place to check it, on a local copy ([Quick start](#-quick-start)).

- **It shows its working.** `/trace` follows one particle through the shader, value by value, and draws where it will go. The GPU's memory is read back twice a second, and the page prints by how much the forecast missed on your machine. Ask about a pixel instead, and it lists the particles whose ink is in it ([A shader debugger on the CPU](#a-shader-debugger-on-the-cpu)).
- **It sizes itself to your machine.** The home page carries from 4,096 to 65,536 particles, and the count follows the frames your machine delivers. Press <kbd>P</kbd> and watch it change ([A quality governor, not a guess](#a-quality-governor-not-a-guess)).
- **Its source is part of the site.** `/source` typesets 35 modules, shaders included, from the files on disk. A test fails if a single code line is lost ([Literate source](#literate-source)).
- **You can try to break it.** `/source/trace-faults` lets you change the simulation's WGSL and looks for a particle that moves differently than in the GLSL. It then cuts that particle down to the simplest one that still does ([Property tests without a framework](#property-tests-without-a-framework)).
- **Its motion is solved, not scripted.** Each spring has an exact solution, compiled to a CSS `linear()` easing, and an independent RK4 integrator checks it. The colophon at `/colophon` plots every curve beside its stops ([Springs compiled to CSS](#springs-compiled-to-css)).
- **Its renderer can be swapped while you watch.** Two complete GPU backends sit behind one interface. Open `/?field=webgl2` or `/?field=main`, then compare the HUD's GPU and frame p95 rows ([Usage](#-usage)).
- **It stays light, and its claims come with their checks.** The site has 8 runtime dependencies, no UI kit and no animation library ([`package.json`](package.json), [Performance](#-performance)). `npm test` runs 139 tests, and a failing property prints the seed that replays it.

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Gallery

_These are the pages a visitor sees, captured from the production build in both themes._

The screenshots are 1440×900 at 2× density, and GitHub shows the set that matches your theme. Select a screenshot to open it at full size, in the light theme.

<table>
  <tr>
    <td colspan="2" valign="top"><a href="docs/media/trace-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/trace-dark.webp"><img src="docs/media/trace-light.webp" width="100%" alt="Shader debugger: the particle field with one particle's path in orange on the left, the WGSL source on the right with the value of each line, and the lines that one value does not depend on dimmed"></picture></a><br><sub><b>Trace.</b> <code>/trace</code>, paused on one value: the marked lines are what it was computed from, and the others are dimmed.</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><a href="docs/media/trace-pixel-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/trace-pixel-dark.webp"><img src="docs/media/trace-pixel-light.webp" alt="Shader debugger asked about a pixel: two enlarged windows of 11 by 11 pixels, one from the GPU and one redrawn on the CPU, 121 of 121 identical, above a list of the particles whose ink the pixel holds; on the right the shader that coloured it, with its values"></picture></a><br><sub><b>One pixel.</b> The GPU’s pixels beside the same ones drawn again on the CPU, and whose ink the marked one holds.</sub></td>
    <td width="50%" valign="top"><a href="docs/media/source-break-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/source-break-dark.webp"><img src="docs/media/source-break-light.webp" alt="Break the shader: one changed number in the WGSL, the line where the first value differs, the simplest particle that shows it, and the source in an editor below"></picture></a><br><sub><b>Break the shader.</b> One changed number, the simplest particle that gives it away, and the editor to try your own.</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><a href="docs/media/home-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/home-dark.webp"><img src="docs/media/home-light.webp" alt="Home page: the headline “Make complexity feel inevitable.” over a faint particle field, a status row, and the field caption (65,536 particles, WebGPU compute, off main thread, GPU time) beside a Pause motion button"></picture></a><br><sub><b>Home.</b> The particle field runs behind the headline, and its caption reports the backend, the thread and the GPU time. The button beside it pauses all motion.</sub></td>
    <td width="50%" valign="top"><a href="docs/media/hud-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/hud-dark.webp"><img src="docs/media/hud-light.webp" alt="Home page with the performance HUD open: frame interval p50 16.7 ms and p99 16.8 ms, LCP about 100 ms, CLS 0.000, JS 139 kB; field: WebGPU in the worker, 65,536 particles, a 2880×1654 buffer, GPU about 3 ms, p95 16.8 ms"></picture></a><br><sub><b>HUD (<kbd>P</kbd>).</b> Frame histogram, Web Vitals for this visit, and field telemetry.</sub></td>
  </tr>
  <tr>
    <td valign="top"><a href="docs/media/command-menu-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/command-menu-dark.webp"><img src="docs/media/command-menu-light.webp" alt="Command menu open with the query “gov”, showing the source module “Quality governor”, the action “Toggle layout grid” and the page “Colophon”, grouped by Source, Actions and Navigate"></picture></a><br><sub><b>Command menu (<kbd>⌘</kbd>+<kbd>K</kbd>).</b> Fuzzy ranking across source modules, actions and pages.</sub></td>
    <td valign="top"><a href="docs/media/home-work-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/home-work-dark.webp"><img src="docs/media/home-work-light.webp" alt="Selected work section: “Three systems. Three kinds of complexity.” with the HALO orbital artwork and its case-study summary"></picture></a><br><sub><b>Selected work.</b> Three concept case studies, each with its own generative artwork.</sub></td>
  </tr>
  <tr>
    <td valign="top"><a href="docs/media/case-study-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/case-study-dark.webp"><img src="docs/media/case-study-light.webp" alt="HALO case study: a spatial mission interface with orbits drawn around a central body and a labelled object OBJ-07"></picture></a><br><sub><b>Case study.</b> <kbd>←</kbd> / <kbd>→</kbd> step between cases with shared-element view transitions.</sub></td>
    <td valign="top"><a href="docs/media/source-module-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/source-module-dark.webp"><img src="docs/media/source-module-light.webp" alt="Literate source page for the WebGPU renderer: prose on the left, highlighted TypeScript on the right with line numbers"></picture></a><br><sub><b>Literate source.</b> <code>/source/field-webgpu</code>, rendered from the file on disk at build time.</sub></td>
  </tr>
  <tr>
    <td valign="top"><a href="docs/media/colophon-springs-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/colophon-springs-dark.webp"><img src="docs/media/colophon-springs-light.webp" alt="Colophon section “Springs, compiled to CSS” with three plotted springs, Snappy, Gentle and Bouncy, each with stiffness, damping, mass, damping ratio, settling time, overshoot and stop count"></picture></a><br><sub><b>Colophon: springs.</b> Each token plotted from its closed form, with its <code>linear()</code> stops.</sub></td>
    <td valign="top"><a href="docs/media/colophon-field-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/colophon-field-dark.webp"><img src="docs/media/colophon-field-light.webp" alt="Colophon section “Four ways to draw, one picture.”: a table of the four paths, WebGPU or WebGL2 in a worker or on the main thread, with the simulation each uses, when each is taken, and a Run link for each"></picture></a><br><sub><b>Colophon: field.</b> Four rendering paths, each one link away.</sub></td>
  </tr>
</table>

<details>
<summary><b>Four more: the source index, the System section, About and the contact page</b></summary>

<br>

<table>
  <tr>
    <td width="50%" valign="top"><a href="docs/media/source-index-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/source-index-dark.webp"><img src="docs/media/source-index-light.webp" alt="Source index listing the modules in reading order with summaries and sizes"></picture></a><br><sub><b>Source index.</b> 35 modules in reading order.</sub></td>
    <td width="50%" valign="top"><a href="docs/media/home-system-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/home-system-dark.webp"><img src="docs/media/home-system-light.webp" alt="Home page, System section: the headline “Beauty should survive production.” beside a six-row quality model of rendering, interaction, motion, accessibility, content and quality"></picture></a><br><sub><b>System.</b> The quality model the site is built against, as the home page shows it.</sub></td>
  </tr>
  <tr>
    <td valign="top"><a href="docs/media/about-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/about-dark.webp"><img src="docs/media/about-light.webp" alt="About page headline “I design systems you can feel.” with three principles below"></picture></a><br><sub><b>About.</b> Who made the site, and the three principles behind it.</sub></td>
    <td valign="top"><a href="docs/media/contact-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/contact-dark.webp"><img src="docs/media/contact-light.webp" alt="Contact page: “Tell me what you’re building.” beside a form for name, email, company, reason and message, with an Open in email button"></picture></a><br><sub><b>Contact.</b> The form drafts the message in the visitor's email app; it does not use the API route, which answers 501 (<a href="#contact-api">Contact API</a>).</sub></td>
  </tr>
</table>

</details>

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Quick start

_Four commands put the same site on your machine._

The tests need Node 22.18+ or 23.6+, and the particle field needs a browser with WebGPU or WebGL2 ([Installation](#-installation)).

```sh
git clone https://github.com/667700996/Mk.02-React-WebStudio.git
cd Mk.02-React-WebStudio
npm ci
npm run dev
```

Then:

1. Open <http://localhost:3000>.
2. Press <kbd>P</kbd> for the HUD.
3. Press <kbd>⌘</kbd>+<kbd>K</kbd> or <kbd>Ctrl</kbd>+<kbd>K</kbd> for the command menu.
4. Press <kbd>G</kbd> for the grid.

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Installation

_Those commands need Node, npm and a network; the field needs a browser with WebGPU or WebGL2._

- **Node 22.18+ or 23.6+.** `npm test` and `npm run bench` run TypeScript directly through Node's type stripping (the commands are under [Reference](#-reference)). Next.js 15.5 itself needs only Node 18.18+, so `npm run dev` may work on older versions while the tests do not. CI uses Node 22, and `package.json` declares the same range in its `engines` field.
- **npm.** The lockfile is `package-lock.json`, and `npm ci` reproduces its exact tree, as CI does.
- **No network during `next build`.** The Geist fonts of the pages and the social cards are files in [`src/assets/fonts/`](src/assets/fonts), so the build fetches nothing. On 2026-12-29 a build with an empty `.next/` and outgoing web traffic blocked ran to the end.
- **For the field, a browser with WebGPU or WebGL2.** Without either, the page is complete and the field is absent.

For the production build:

```sh
npm ci
npm run build
npm start
```

`npm start` serves the build on <http://localhost:3000>.

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Usage

_Once the site runs, keyboard shortcuts open its instruments and one query parameter switches its renderer._

| Keys | Action |
| :-- | :-- |
| <kbd>⌘</kbd>+<kbd>K</kbd>, <kbd>Ctrl</kbd>+<kbd>K</kbd> or <kbd>/</kbd> | Open the command menu, on any page |
| <kbd>↑</kbd> / <kbd>↓</kbd> | In the menu: move between results |
| <kbd>Alt</kbd>+<kbd>Home</kbd>, <kbd>Alt</kbd>+<kbd>End</kbd> | In the menu: jump to the first or last result |
| <kbd>Enter</kbd>, <kbd>Esc</kbd> | In the menu: open the result, or close the menu |
| <kbd>P</kbd> | Toggle the performance HUD, on any page |
| <kbd>G</kbd> | Toggle the 12-column grid and 8pt rhythm overlay, on any page |
| <kbd>←</kbd> / <kbd>→</kbd> | On a case study: go to the previous or next case |
| Arrow keys, <kbd>Home</kbd>, <kbd>End</kbd> | On the slider of `/trace`: step through the shader's statements, or jump to the first or last |
| Arrow keys | In the theme switch, the artwork playground or the language switch of `/trace`: move within the group |
| <kbd>Esc</kbd> | In the mobile navigation: close the menu |

<kbd>/</kbd>, <kbd>P</kbd>, <kbd>G</kbd> and the case-study arrows stay quiet while you type, while a dialog is open, and inside a radio group, listbox or slider ([`isTypingContext`](src/lib/keyboard.ts)); <kbd>⌘</kbd>+<kbd>K</kbd> and <kbd>Ctrl</kbd>+<kbd>K</kbd> work everywhere, and close the menu when it is open. Letter shortcuts also work on non-Latin keyboard layouts, because they fall back to the physical key ([`keyboard.test.ts`](tests/keyboard.test.ts)).

Two actions in the command menu change how the site behaves, and both choices last until they are undone:

- **Pause motion.** It stops everything that moves by itself, as the button under the hero and in every footer does ([Accessibility](#-accessibility)).
- **Turn off single-key shortcuts.** It silences <kbd>/</kbd>, <kbd>P</kbd> and <kbd>G</kbd>; <kbd>⌘</kbd>+<kbd>K</kbd> and <kbd>Ctrl</kbd>+<kbd>K</kbd> still open the menu.

The query string chooses the field's path:

- **`/`.** WebGPU if available, else WebGL2; in a worker if the canvas can be transferred to one, else on the main thread.
- **`/?field=webgpu`.** WebGPU first, the default order.
- **`/?field=webgl2`.** WebGL2, in the worker.
- **`/?field=main`.** The default API, on the main thread.
- **`/?field=webgl2,main`.** WebGL2, on the main thread.
- **`/trace`.** The shader debugger. `/trace?field=webgl2` compares with WebGL2, and `/trace?field=cpu` leaves the GPU out and draws what the CPU computes.

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Architecture

_Behind the page, four places share the work: the build, the main thread, a worker and the GPU._

Each piece of state has exactly one of them as its owner.

- **Build.** `next build` owns the pages, posts, literate source, social cards and spring easings, and nothing per visit.
- **Main thread.** It owns the DOM, React state, input events and the HUD. In the worker path it holds no particle state and makes no GPU calls.
- **Worker.** [`field.worker.ts`](src/lib/field/field.worker.ts) owns the frame loop, the governor and the GPU context, and never touches the DOM.
- **GPU.** It owns every particle: 65,536&nbsp;×&nbsp;16&nbsp;B&nbsp;=&nbsp;1&nbsp;MiB, or 2&nbsp;MiB on WebGL2, which ping-pongs two buffers. The buffers are allocated once at that capacity, whatever the tier ([what a tier change does change](docs/field-uniforms.md#particle-record)), and on the home page the CPU never reads them back.

> [!TIP]
> On GitHub, the ↔ button at the top right of a diagram opens it full size, which helps on a phone. In the flowcharts and the frame diagram, solid orange marks the part the diagram is about; in the charts, orange is data.

`/trace` is the exception to this split. There a second, smaller field of 4,096 particles runs on the main thread, which copies them back from the GPU twice a second ([A shader debugger on the CPU](#a-shader-debugger-on-the-cpu)).

The diagram shows what crosses between the four owners on the home page:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart TB
  accTitle: What crosses between the four owners
  accDescr: The build hands the main thread static HTML and the spring easings as CSS. The main thread sends the worker typed messages, the last of them dispose; the worker answers with ready, stats every 500 ms and tier changes, or with unsupported or failed. The worker sends the GPU uniforms and draw commands every frame; only GPU timings come back, never particles.
  build(["Build"])
  main["Main thread"]
  worker["Worker"]
  gpu["GPU"]:::sig
  build -- "static HTML · CSS easings" --> main
  main -- "init · resize · pointer ·<br/>theme · motion ·<br/>visible · dispose" --> worker
  worker -- "ready · stats every 500 ms ·<br/>tier changes ·<br/>unsupported · failed" --> main
  worker -- "uniforms and draw<br/>commands, every frame" --> gpu
  gpu -. "GPU time only,<br/>never the particles" .-> worker
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
```

The messages are typed in [`protocol.ts`](src/lib/field/protocol.ts). At boot the field waits until the browser is idle, so it does not compete with first paint; a worker that finds no GPU context reports unsupported, and the page retries once on the main thread. A renderer that fails later reports failed ([Failure handling](#failure-handling)).

<details>
<summary><b>Boot sequence, step by step</b></summary>

<br>

The sequence follows one boot, from the hydrated page to the first frames, with the fallback to the main thread:

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/boot-sequence-dark.svg"><img src="docs/media/diagrams/boot-sequence-light.svg" width="100%" alt="Boot sequence: the page waits for idle and transfers an OffscreenCanvas to the worker, which starts WebGPU or WebGL2 and reports ready, stats and tiers. If it reports unsupported, the page retries once on the main thread"></picture>

</details>

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Deep dives

_Each of the six systems is taken apart in the same order: why it exists, how it works, what it costs and where it stops._

- [**A GPU particle field, off the main thread**](#a-gpu-particle-field-off-the-main-thread): up to 65,536 particles, simulated and drawn on the GPU.
- [**A shader debugger on the CPU**](#a-shader-debugger-on-the-cpu): the same shader, compiled again to foretell and explain one particle.
- [**A quality governor, not a guess**](#a-quality-governor-not-a-guess): the particle count, set by timing real frames.
- [**Springs compiled to CSS**](#springs-compiled-to-css): exact spring physics, shipped as `linear()` easings.
- [**Literate source**](#literate-source): the site's own code, typeset as prose beside code.
- [**Instruments**](#instruments): a HUD, a command menu and a layout grid.

### A GPU particle field, off the main thread

_Up to 65,536 particles are simulated and drawn entirely on the GPU, by WebGPU or WebGL2, in a worker where the browser allows one._

**Source.** [`wgsl.ts`](src/lib/field/wgsl.ts) · [`webgpu.ts`](src/lib/field/webgpu.ts) · [`shaders.ts`](src/lib/field/shaders.ts) · [`renderer.ts`](src/lib/field/renderer.ts) · [`loop.ts`](src/lib/field/loop.ts) · [`select.ts`](src/lib/field/select.ts) · [`Field.tsx`](src/components/Field.tsx) · [`field-uniforms.md`](docs/field-uniforms.md)<br>
**Tests.** [`loop.test.ts`](tests/loop.test.ts)

The flowchart shows how the field chooses a thread and an API:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart TD
  accTitle: How the field chooses a thread and an API
  accDescr: After idle, use a worker if OffscreenCanvas transfer is available, then try WebGPU unless WebGL2 is forced; any WebGPU refusal falls back to WebGL2; a worker with no GPU context, or one that fails, retries once on the main thread; otherwise the field is absent.
  idle(["browser idle"]) --> transfer{{"OffscreenCanvas<br/>+ Worker, main<br/>not forced?"}}
  transfer -- yes --> worker["worker thread"]
  transfer -- no --> main["main thread"]
  worker --> pick
  main --> pick
  pick{{"?field=webgl2 ?"}} -- no --> gpu["WebGPU, in turn:<br/>adapter, device,<br/>async pipelines,<br/>context"]
  pick -- yes --> gl["WebGL2, in turn:<br/>context,<br/>programs,<br/>feedback buffers"]
  gpu -- "refused anywhere" --> gl
  gpu -- ok --> run(["running"]):::sig
  gl -- ok --> run
  gl -- "no context or failed" --> retry{{"in the worker<br/>and not yet<br/>retried?"}}
  retry -- no --> none(["field absent,<br/>page complete"]):::soft
  retry -- yes --> main
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff4f00,color:#111112
```

<details>
<summary><b>How it works</b></summary>

<br>

**Why.** A hero animation is usually a video or a canvas loop on the main thread, and both cost the page something: bytes, or input latency. This one is computed where pixels are made, and in the worker path it keeps the main thread free.

**Principle.** Each particle is advected by the curl of a scalar potential built from two octaves of 3D simplex noise[^gustavson], with time as the third axis. A curl field is divergence-free, so the noise alone neither bunches particles up nor thins them out:

```math
\begin{aligned}
\psi(\vec{p},t) &= \mathrm{snoise}(0.62\,\vec{p},\;0.05\,t) \\
&\quad +0.28\,\mathrm{snoise}(1.7\,\vec{p}+17,\;0.09\,t) \\
\vec{v} &= 0.06\left(\frac{\partial\psi}{\partial y},\;-\frac{\partial\psi}{\partial x}\right)
\end{aligned}
```

Positions are stored in unit space, 0 to 1 on each axis. The flow is computed in field space, where _x_ runs from −aspect to aspect and _y_ from −1 to 1, so one unit is half the canvas height ([`wgsl.ts:123-124`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/wgsl.ts#L123-L124)). The derivatives are central differences with a step of 0.0035. The pointer adds a vortex whose strength _f_ falls off as a Gaussian. Here _d_ is the offset from the pointer and _s_ its eased-in strength:

```math
\begin{aligned}
f &= e^{-\lvert\vec{d}\rvert^{2}/0.045}\,s \\
\vec{v} &\leftarrow \vec{v}+f\,(2.4\,\vec{d}^{\,\perp}+0.6\,\vec{d}+0.35\,\vec{v}_{\text{pointer}})
\end{aligned}
```

The 0.6&nbsp;_d_ term is a deliberate outward push, so near the pointer the flow is not divergence-free: particles part around it. Only a mouse or a pen stirs the field; touch input is ignored, so scrolling on a phone does not stir it ([`Field.tsx`](src/components/Field.tsx)).

**Lifetime, respawn and accent particles.** A particle lives at most 5 to 11&nbsp;seconds; one that drifts out of the frame respawns sooner. Each particle lives `mix(5, 11, fract(seed * 7.31))` seconds, then respawns at a PCG-hashed position[^pcg]; so does any particle that drifts more than 2% outside the frame ([`wgsl.ts:105-145`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/wgsl.ts#L105-L145), [`shaders.ts:117-157`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/shaders.ts#L117-L157)).

About 0.6% of particles are drawn in the accent colour, 1.6 times the size and three times the ink, and every particle fades in over the first 12% of its life and out over the last 22% ([`wgsl.ts:175-192`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/wgsl.ts#L175-L192)).

**Trails.** They come from persistence, not geometry. Every frame dims the previous one by a per-second factor _p_&nbsp;=&nbsp;0.1 and subtracts a floor ([`backend.ts`](src/lib/field/backend.ts); the GLSL repeats the literal, [`shaders.ts:235`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/shaders.ts#L235)):

```math
c'=\max\!\left(c\cdot p^{\,\Delta t}-\tfrac{1.5}{255},\;0\right)
```

Raising _p_ to Δt makes the multiplicative part the same per second at any frame rate down to 20&nbsp;fps, below which the loop caps Δt at 1/20&nbsp;s. Multiplication alone, though, stalls in an 8-bit target: one 60&nbsp;Hz frame multiplies by 0.1^(1/60)&nbsp;≈&nbsp;0.962. Here 1/255&nbsp;×&nbsp;0.962 rounds back to 1/255, so ghosts would never clear. The floor fixes that.

**Ink.** The ink per particle is scaled by on-screen density _ρ_, particles per CSS pixel, so a field with more particles per CSS pixel gives each one less ink. The law leaves out point size, which grows with the drawing buffer, so it does not equalise darkness across screens. The cap of 0.2 stops very sparse fields from getting heavy ink:

```math
\begin{aligned}
\text{opacity} &= \min\!\left(0.2,\;0.11\left(\frac{\rho_{\text{ref}}}{\rho}\right)^{0.75}\right) \\
\rho_{\text{ref}} &= \frac{16{,}384}{1440\times 900}
\end{aligned}
```

**Structure.** Both backends draw the same picture, with different GPU work per frame. WebGPU updates the particles **in place** in one storage buffer, 256 per compute workgroup, and draws them as instanced quads, because WebGPU has no point size. WebGL2 ping-pongs two buffers through transform feedback, with rasterisation switched off. Per frame, WebGPU makes three queue writes, 144&nbsp;B of uniforms in all, runs a compute pass and a render pass between two timestamps, and copies the result to the canvas; WebGL2 runs four passes: simulate, persist, deposit and present.

The flowchart follows one frame from uniforms to the canvas, first on WebGPU and then on WebGL2:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .cluster-label span p { background-color: #f4f4f2; border-radius: 3px; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart TB
  accTitle: One frame on each GPU API
  accDescr: WebGPU makes three queue writes, 144 bytes of uniforms, then runs a compute pass that simulates in place, a render pass that fades the previous trail and draws instanced quads between two timestamps, and a copy to the canvas. WebGL2 sets uniforms, then simulates by transform feedback, persists the trail, deposits points and presents with a blit.
  subgraph gpu["WebGPU: one frame"]
    direction LR
    a1["3 queue writes,<br/>144 B of<br/>uniforms"] --> a2["compute pass:<br/>simulate in place,<br/>timestamp 0"]:::sig --> a3["render pass:<br/>fade the<br/>previous trail"] --> a4["same pass:<br/>instanced quads,<br/>timestamp 1"] --> a5["copy to<br/>the canvas"]
  end
  subgraph gl["WebGL2: four passes"]
    direction LR
    b1["set uniforms"] --> b2["simulate:<br/>transform<br/>feedback"]:::sig --> b3["persist:<br/>fade into the<br/>other framebuffer"] --> b4["deposit:<br/>points,<br/>premultiplied"] --> b5["present:<br/>blit to<br/>the canvas"]
  end
  gpu ~~~ gl
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
```

**Uniforms.** Uniform blocks are laid out by hand to WGSL's alignment rules, where a `vec4f` must start on a 16-byte boundary. The `Simulation` block, which holds two integers, is written through one `ArrayBuffer` with `Float32Array` and `Uint32Array` views, so the integers keep their bit patterns. The block is declared in [`wgsl.ts:86-98`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/wgsl.ts#L86-L98); the other blocks are in [`field-uniforms.md`](docs/field-uniforms.md).

The packet diagram draws the 64 bytes of the `Simulation` block, one `vec4f` slot of 16 bytes to a row:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.packetBlock { stroke: #8b8b92 !important; fill: #f4f4f2 !important; }','packet':{'bitsPerRow':16,'showBits':false},'themeVariables':{'fontSize':'14px','primaryTextColor':'#111112','textColor':'#111112','packet':{'blockFillColor':'#f4f4f2','blockStrokeColor':'#8b8b92','labelColor':'#111112','titleColor':'#5c5c62','startByteColor':'#8b8b92','endByteColor':'#8b8b92'}}}}%%
packet-beta
  accTitle: Simulation uniform layout
  accDescr: 64 bytes: time, dt, aspect, count in the first 16; pointer vec4f at 16; velocity vec4f at 32; frame u32 at 48; padding to 64.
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
<summary><b>Static image of this diagram</b></summary>

<br>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/simulation-packet-dark.svg"><img src="docs/media/diagrams/simulation-packet-light.svg" alt="Static image of the 64-byte Simulation uniform: time, dt, aspect and count in bytes 0 to 15, pointer at 16, velocity at 32, frame at 48, padding to 64"></picture>

</details>

**One interface.** The loop draws through one interface, so nothing above it knows which GPU API is underneath: the choice is made once at boot, not spread through the code ([`backend.ts`](src/lib/field/backend.ts)). The implementations are factory functions that close over their GPU state, not classes: `createWebGPURenderer` and `createWebGLRenderer` both return a `FieldRenderer`, which `runField` draws through while the governor from `createGovernor` picks the tier. The interface holds the API, capacity, timer, loss and size state, and the calls that set the count, colours and ink, resize, draw a frame, hand out the particle buffer and dispose.

The class diagram shows that contract and who uses it:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.relation { stroke-width: 3px !important; } marker.classDiagram path { stroke-width: 2 !important; } .edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','textColor':'#111112','classText':'#111112','edgeLabelBackground':'#ffffff'}}}%%
classDiagram
  accTitle: The renderer contract
  accDescr: The FieldRenderer interface, returned by the factories createWebGPURenderer and createWebGLRenderer; runField draws through it and asks the Governor from createGovernor for a tier.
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
    +particles() buffer or null
    +watch(listener) void
    +dispose() void
  }
  class createWebGPURenderer {
    webgpu.ts
    compute 256 · storage buffer
    timestamp-query · device.lost
  }
  class createWebGLRenderer {
    renderer.ts
    transform feedback ping-pong
    EXT_disjoint_timer_query_webgl2
  }
  class runField {
    loop.ts
    +handle(ToField) void
    emits FromField
  }
  class Governor {
    governor.ts · createGovernor()
    +tier number
    +refresh number
    +sample(interval, now, gpuMs) decision
  }
  FieldRenderer <|.. createWebGPURenderer : returns
  FieldRenderer <|.. createWebGLRenderer : returns
  runField --> FieldRenderer : draws through
  runField --> Governor : asks for a tier
```

**The frame loop.** It is a small state machine ([`loop.ts`](src/lib/field/loop.ts)). Inside Ready, unlabelled arrows into Still mean reduced motion or the pause control. If either is on at the start, the loop renders one picture; turned on later, it holds the last frame. A still is redrawn after a resize, a theme change or a rebuilt GPU context.

The state diagram shows the loop's states and transitions:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; } .statediagram-cluster rect { fill: transparent !important; } .cluster-label span p { background-color: #f4f4f2; border-radius: 3px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#78787e','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','textColor':'#111112','edgeLabelBackground':'#ffffff','compositeBackground':'transparent','compositeTitleBackground':'#f4f4f2','compositeBorder':'#8b8b92','stateLabelColor':'#111112','transitionColor':'#78787e','transitionLabelColor':'#111112'}}}%%
stateDiagram-v2
  accTitle: Loop lifecycle
  accDescr: Booting becomes Ready, Unsupported or Released. Ready starts in Still under reduced motion or the pause control, and in Paused otherwise. Paused and Running swap as the field enters and leaves the view; turning either setting on holds the last frame as a still, and turning it off runs again only when the field is in view. A still is redrawn after a resize, a theme change or a rebuilt GPU context. Messages queued during boot are replayed in order; a missing GPU API is reported, not thrown; a dispose that arrives during boot frees the GPU when the renderer lands; after dispose nothing reaches the renderer. Dispose always ends in Released, and a renderer that is lost for good in Failed.
  direction TB
  [*] --> Booting: init
  Booting --> Ready: renderer ready,<br/>queue replayed
  Booting --> Unsupported: no GPU API, or it failed
  Booting --> Released: dispose first
  state Ready {
    direction TB
    [*] --> Paused: motion allowed
    [*] --> Still
    Paused --> Running: in view
    Running --> Paused: off screen, hidden
    Running --> Still
    Paused --> Still
    Still --> Running: motion, in view
    Still --> Paused: motion, off screen
  }
  Ready --> Released: dispose
  Ready --> Failed: GPU lost for good
  Released --> [*]
  Unsupported --> [*]
  Failed --> [*]
```

**Choosing a path.** A canvas accepts one kind of context for its whole life, so WebGPU claims the canvas only once a device and every pipeline exist, and any refusal before then falls back to WebGL2. The one gap is a throw after the claim, while configuring the WebGPU context or filling the first buffer. On the worker paths the page retries once on a fresh main-thread canvas ([`Field.tsx`](src/components/Field.tsx)), which tries WebGPU first again, so a failure that repeats is not recovered; the main-thread paths have no retry. With neither API present the field never boots ([`Field.tsx`](src/components/Field.tsx)). The order of attempts is in [`select.ts`](src/lib/field/select.ts).

<a id="failure-handling"></a>**Failure handling.** A lost WebGPU device is replaced: a new one is requested and every resource rebuilt ([`webgpu.ts`](src/lib/field/webgpu.ts)). The WebGL2 renderer asks for a restore of a lost context and rebuilds after it ([`renderer.ts`](src/lib/field/renderer.ts)). The drawing buffer is also clamped to the largest size each API allows.

A rebuild counts only once frames keep arriving, because in headless Chrome&nbsp;159 a WebGPU canvas in a worker stopped a few frames after a crash of the GPU process, with no error. If they stop, if no replacement device is granted, or on any other WebGPU runtime error, the loop ends and reports `failed`. The page then starts the field again on WebGL2, once, on a fresh canvas in the same thread ([`Field.tsx`](src/components/Field.tsx)). This was checked in Chrome by crashing the GPU process, with and without a replacement device, and by injecting an error.

**Cost.** On an Apple M4, each of the four paths held 65,536 particles at a frame p95 of 16.7–16.8&nbsp;ms, with GPU times of 3.20–3.81&nbsp;ms. Each path was read once, in its own load; the three HUD loads of the default path read GPU times of 3.20–4.19&nbsp;ms ([Performance](#-performance)). After first paint the field loads up to 11.4&nbsp;kB gzip more: two chunks on either path ([Bundle](#bundle)).

**Tests.** [`loop.test.ts`](tests/loop.test.ts) drives the real loop with a fake renderer and a fake clock. It covers:

- **Boot and end.** Messages queued before the backend exists, no backend at all, a dispose that arrives first, and nothing after dispose.
- **Motion.** Frames only while visible, one still and no frames under reduced motion, and the last frame held when motion is turned off mid-visit.
- **Change.** Tier steps, pointer easing, and one still per burst of resizes.
- **Failure.** A renderer that fails for good, reported once. A rebuilt context is redrawn when no frame is coming, and given up when its frames stop.

What the simulation shader computes is tested too, on the CPU ([A shader debugger on the CPU](#a-shader-debugger-on-the-cpu)).

**Limits.** [Not tested](#not-tested) lists what the tests leave open. The field itself has three limits:

- **Frame rate.** Neither the fade nor the ink is the same per second at 60&nbsp;Hz and 120&nbsp;Hz. The floor is subtracted per&nbsp;frame, not per second. Ink is per frame too: each particle deposits the same amount every frame, whatever the frame interval ([`loop.ts`](src/lib/field/loop.ts)). At 120&nbsp;Hz a texel under a moving particle therefore receives about twice as many deposits. How long a single deposit lasts depends on the tier and the field's size ([Decay](docs/field-uniforms.md#decay-webgpu-group0-binding1-of-the-fade-pipeline)).
- **One restart.** The page restarts a failed field once, and only from WebGPU to WebGL2. If WebGL2 then fails too, or was the first choice, the field is removed and the page goes on without it.
- **Drawing buffer.** It is clamped on both APIs, to the largest size allowed. On WebGL2 that is the GPU's largest texture and viewport. On WebGPU it is the device's default of 8,192&nbsp;px, because the device is requested without raised limits ([`webgpu.ts`](src/lib/field/webgpu.ts), [`renderer.ts`](src/lib/field/renderer.ts)).

</details>

<p align="right"><a href="#-deep-dives">↑&nbsp;Deep&nbsp;dives</a> · <a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

### A shader debugger on the CPU

_The site compiles its own shaders a second time, runs them in step with the GPU, foretells where one particle will go, explains the colour of one pixel, shows what any value was computed from and maps it over the whole canvas._

**Source.** [`expressions.ts`](src/lib/shader/expressions.ts) · [`statements.ts`](src/lib/shader/statements.ts) · [`interpret.ts`](src/lib/shader/interpret.ts) · [`wasm.ts`](src/lib/shader/wasm.ts) · [`slice.ts`](src/lib/shader/slice.ts) · [`write.ts`](src/lib/shader/write.ts) · [`probe.ts`](src/lib/shader/probe.ts) · [`graph.ts`](src/lib/shader/graph.ts) · [`symbolic.ts`](src/lib/shader/symbolic.ts) · [`derive.ts`](src/lib/shader/derive.ts) · [`twin.ts`](src/lib/trace/twin.ts) · [`picture.ts`](src/lib/trace/picture.ts) · [`session.ts`](src/lib/trace/session.ts) · [`map.ts`](src/lib/trace/map.ts) · [`prove.ts`](src/lib/trace/prove.ts) · [`folds.ts`](src/lib/trace/folds.ts) · [`ring.ts`](src/lib/trace/ring.ts) · [`law.ts`](src/lib/trace/law.ts) · [`faults.ts`](src/lib/trace/faults.ts) · [`onPage.ts`](src/lib/trace/onPage.ts) · [`TraceLab.tsx`](src/components/trace/TraceLab.tsx)<br>
**Tests.** [`shader.test.ts`](tests/shader.test.ts) · [`trace.test.ts`](tests/trace.test.ts) · [`picture.test.ts`](tests/picture.test.ts) · [`faults.test.ts`](tests/faults.test.ts) · [`write.test.ts`](tests/write.test.ts) · [`prove.test.ts`](tests/prove.test.ts) · [`derive.test.ts`](tests/derive.test.ts) · [`folds.test.ts`](tests/folds.test.ts) · [`law.test.ts`](tests/law.test.ts) · [`mutants.ts`](scripts/mutants.ts)

The flowchart follows the two shader strings to the answers that the site gives:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart TB
  accTitle: From the shader strings to a forecast, a score, a map and two explanations
  accDescr: The GLSL and the WGSL string each pass a front end into one typed tree. An interpreter runs the tree for one particle and keeps every value, which answers why a value is what it is. Cut at one statement and written out as a new shader, it runs on the GPU for every pixel, which answers what that value is everywhere. A WebAssembly generator runs it for four particles at a time, which gives the twin of the field and the forecast. The twin's last 96 frames are drawn again for a few pixels, which answers whose ink a pixel holds. Particles read back from the GPU twice a second score both.
  src["the GLSL and the<br/>WGSL string the<br/>GPU is given"] --> tree["one typed tree"]
  tree --> int["interpreter:<br/>one particle,<br/>every value kept"]
  tree --> wasm["WebAssembly:<br/>four particles<br/>in lockstep"]:::sig
  int --> why(["why this value?"]):::soft
  tree -- "cut at one<br/>statement,<br/>written out" --> map(["what is it<br/>everywhere?"]):::soft
  wasm -- "every frame" --> twin["a twin of<br/>the field"]
  wasm -- "600 frames<br/>ahead" --> path["the rest of<br/>one path"]
  twin -- "last 96<br/>frames" --> pix(["whose ink is<br/>this pixel?"]):::soft
  gpu["particles read back<br/>from the GPU"] --> score(["missed by how<br/>many pixels?"]):::soft
  twin --> score
  path --> score
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff4f00,color:#111112
```

<details>
<summary><b>How it works</b></summary>

<br>

**Why.** A GPU shows pixels and keeps its numbers to itself, and a browser has no debugger for a shader. A port by hand explains the port. One written for comparison in ordinary 64-bit JavaScript was 74&nbsp;px away after 300 frames, in the median. A single literal caused it: rounding 0.142857142857 to 32 bits brought the port back to 0.0007&nbsp;px.

**Principle.** Both languages are parsed from the very strings the GPU receives, into one typed tree. Two engines run that tree with 32-bit rounding at every step. They must agree to the last bit, so the slow one can explain what the fast one did. The explanation is a dynamic slice: from one value, the recorded run is walked backwards, component by component and through each `if` that let a statement run.

**Structure.** Ten parts, with no shader tool and no library:

- **Front ends.** They accept the part of each language that the site's own shaders use. Anything else stops with its line and column, because a compiler that is compared bit by bit may refuse but not guess.
- **Interpreter.** It records about 3,700 values for one particle and one frame, each with the values it came from.
- **Generator.** It writes the WebAssembly module byte by byte. Each lane of a vector belongs to another particle, and a mask decides whose results count when lanes disagree at an `if`.
- **Session.** It feeds the GPU and the twin the same input. It scores a forecast only if the pointer kept still, restarts the twin from the GPU's numbers every 600 frames, and follows fewer particles on a slow processor.
- **Picture.** Each frame dims the last and lays its particles on top, so a pixel is a history. For 11×11 pixels the last 96 frames are drawn again with the site's vertex and fragment shaders. The steps that no shader describes are written out: which pixels a point covers, the blending, and the rounding to a byte.
- **Writer, probe and map.** The way back out of the tree, described [below](#value-map).
- **Proof.** Both shaders as one expression graph, described [below](#proof).
- **Derivative and folds.** A second shader that tells how the first one's result moves, described [below](#folds).
- **Law.** Any other flow, described [below](#own-flow).
- **Faults and pages.** One module breaks the WGSL and looks for a particle that shows it. The other runs one particle through the shaders on `/source/field-wgsl` and `/source/field-shaders`, and writes each line's value beside it.

<a id="agreement"></a>**Agreement.** The distance between twin and GPU on a 1440×900 field, for 4,096 particles from the same start at 123&nbsp;s of field time. WebGPU and WebGL2 gave identical buffers:

| GPU, frames | Median,&nbsp;px | p99,&nbsp;px | Other life |
| :-- | --: | --: | --: |
| Apple M4, 60 | 0.0004 | 0.0015 | 0 |
| Apple M4, 600 | 0.0011 | 0.028 | 6 |
| SwiftShader, 600 | 0.0006 | 0.0096 | 0 |

The last column counts particles that died a frame apart on the two sides and were reborn elsewhere, often hundreds of pixels away.

<a id="pixels"></a>**Pixels.** The share of pixels with ink that came out the same, byte for byte, after the CPU had moved 4,096 particles for 300 frames by itself and then drawn the last 96:

| GPU | 560×460 | 1120×920 |
| :-- | --: | --: |
| M4, WebGL2 | 99.10% | 99.01% |
| M4, WebGPU | 99.66% | 99.44% |
| SwiftShader, WebGL2 | 99.48% | 99.51% |
| SwiftShader, WebGPU | 99.87% | 99.63% |

On `/trace` itself the twin is never that far from the GPU's numbers. There, 80 clicks on the M4 with WebGPU gave 9,678 identical pixels of 9,680, blank ones included.

**Cost.** A frame of 4,096 particles takes the twin 0.74&nbsp;ms, a path of 660 frames 0.65&nbsp;ms, and 11×11 pixels drawn again over 96 frames 8.8&nbsp;ms. Compiling takes 1.9&nbsp;ms once warm and about 8&nbsp;ms the first time. The generated module ran 15 to 26 times as fast as scalar JavaScript generated from the same tree with the same rounding. The home page pays 0.9&nbsp;kB of JavaScript and 0.8&nbsp;kB of CSS; the rest loads with `/trace` ([Bundle](#bundle)).

**Tests.** They compare languages, engines and GPUs with one another:

- **Same bits.** GLSL and WGSL agree on 102,400 random invocations in WebAssembly, and the interpreter agrees with both on a sample. Random programs written in both languages agree too.
- **Real GPUs.** Particle buffers recorded from an Apple M4 and from SwiftShader are the reference after 1, 60 and 600 frames.
- **Pictures.** A small canvas recorded from both APIs on both GPUs is the reference for the drawing. At most 3% of its pixels with ink may differ. The history of a pixel must end in its colour, and the shares of its ink must add up to one.
- **Proofs.** The graph, run on numbers, gives the interpreter's bits for the field and for random programs. The two languages of a random program always meet in the same nodes. No seeded fault that a particle shows is proved harmless.
- **Derivatives.** The slope of the field, and of random programs, is compared with the difference of two runs in double precision. A step must keep the area of whatever it moves. The folds are compared with those that both GPUs drew, and a ring must grow as foretold, to within 3% after eight seconds.
- **Flows of one's own.** Each example is written in the other language and back, and both versions move particles to the same bits. Texts that reach past the function, name what they may not know or cost too much must be refused, at the place where they go wrong. A GPU that refuses a flow must leave the old one running.
- **Slices.** Changing anything outside a slice never changes the value it explains.
- **Written shaders.** Random programs and the field itself are written in both languages, read again and must compute the same bits. The probe of every statement of the field must give the number that the trace shows, or say that the statement was passed by.
- **Seeded faults.** [`mutants.ts`](scripts/mutants.ts) changes the WGSL in one place at a time. Comparing it with the GLSL caught 389 of the 395 faults that compiled and changed a number. With up to 20,000 random particles, as on `/source/trace-faults`, the count is 390.

<a id="value-map"></a>**The map of a value.** A trace says what a line gave for one particle. The map says what it would give everywhere, and the GPU draws it while the field runs:

- **Principle.** A statement and the calls that led to it are cut out of the program. Each function on the way gets a copy that ends where the value is known, and hands the value up with a flag that says whether the program came that far. An `if`, an early `return` or an `&&` that led past the statement leaves the flag at zero, and the map shows ruled ground there.
- **Writing.** The cut is a tree like any other, so it is written out as GLSL and run once for each pixel, as if the followed particle stood there. The writer also gives WGSL. It keeps the grouping of every sum, because in 32 bits another grouping is another number. On the M4, 171,904 values from 2,686 cuts of the field came within 0.007% of the CPU's, and 79% were the same to the last bit. It renames what the other language reserves, and prints each constant as the shortest decimal that reads back to the same bits.
- **Drawing.** Twelve contours lie between the lowest and highest value, which the CPU finds by running the same cut on a 32×32 grid. One line is in colour: on it a particle would get the followed one's number. A jump that merely passes that number is told from a place that has it: each pixel of the line goes where its slope points and looks again.
- **What it shows.** The first map is of the potential. The flow is its curl, so the particles run along the contours.

<a id="proof"></a>**The proof.** Random particles can show that two shaders differ, never that they do not. [`/source/trace-faults`](src/components/trace/BreakIt.tsx) settles it for every particle there could be, in about 13&nbsp;ms, and lets its reader try to break it:

- **Principle.** Both shaders are run on names instead of numbers. Every operation becomes a node of one graph, and a node that exists already is used again. If the two runs end at the same four nodes, they compute the same four numbers in the same way, whatever the inputs are. They do: the GLSL goes through 3,806 nodes, inputs and constants included, and the WGSL through the same 3,806.
- **Rules.** Two spellings of one computation must arrive at one node, so each node is first brought into a chosen form. Only rules that hold to the last bit are allowed. _a_&nbsp;+&nbsp;_b_ is _b_&nbsp;+&nbsp;_a_ in 32&nbsp;bits, but a sum of three is not regrouped, _x_&nbsp;+&nbsp;0 is not _x_ when _x_ is −0, and "not less" is not "greater or equal" when one side is NaN.
- **Branches.** Where the condition is not known, both ways are run and each variable becomes a choice between its two values. That includes the early `return` of the WGSL, which must equal WebGL never having drawn the particle.
- **Try it.** The page swaps two sides of a product, and the proof still holds. It moves one bracket or breaks one token, and the graph shows in orange every number that is no longer computed. Random particles then look for a difference: of the 7 ways to move a bracket, 3 were caught within 20,000 particles. The other 4 are neither proved nor refuted, and the page says that too. The struct, the bindings and the head of `main` may not be changed, because the site's code relies on them and the proof does not look at it.

<a id="folds"></a>**The folds.** Two particles a hair apart mostly stay together. Along some lines the flow takes one to the left and the other to the right. These lines are its skeleton, and no single particle shows them:

- **Principle.** The compiler writes the derivative of the simulation, as source. Beside every statement comes one that says how its value moves when the particle does: the product rule for a product, the chain rule for a call, zero for a `floor`. A particle then carries two short ways, one to its right and one up. Each step multiplies them by the derivative of that step, **J**&nbsp;←&nbsp;∂step/∂_p_&nbsp;·&nbsp;**J**.
- **Drawing.** The GPU does this for up to 260,000 pixels, 160 steps and so eight seconds ahead, in batches of eight steps with a fence after each. The shade is the logarithm of the most that **J** stretches any direction. Fluid dynamics knows it as the finite-time Lyapunov exponent. A 48×48 sample is read back for the figures and the scale. On the M4 the page kept 60&nbsp;fps meanwhile.
- **The test of it.** A click drops a ring of 512 particles. The derivative foretells how long the ring will be, by adding up what becomes of the way from each particle to the next. The simulation then carries the particles along without any derivative. At 60 places that tear most, rings were foretold to grow 7 to 29 times in eight seconds. Half of them came within 0.02% of the forecast, nine in ten within 1.7%, and all within 2.9%.
- **Two GPUs, one CPU.** The same picture from the CPU engine differs by 0.00003 in the exponent, in the median, and by 0.0012 at most, on the M4 as on SwiftShader.

<a id="own-flow"></a>**A flow of your own.** The whole field follows from one function, the potential ψ(_p_, _t_). "Edit flow" on `/trace` opens its body, in either language, and what is typed there runs a moment later:

- **Principle.** The flow is the curl of ψ, and where ψ is smooth a curl neither bunches particles nor thins them. So almost any formula gives a field that works. The example "Two gyres" is the double gyre, a common test of folds in fluid dynamics.
- **On the way in.** The text is put into the site's shader and compiled there. An error is reported at the reader's own line and column. The compiler then writes the body in the other language and compiles that, too. Only if the [proof](#proof) holds for the two do they come into force. That takes 10 to 25&nbsp;ms for the examples.
- **In force.** The GPU gets the new program between two frames and keeps its particles. The twin changes over at the same frame, so the forecast, the score, the pixels, the map and the folds all speak of the new flow. For the four examples the twin stayed within 0.012&nbsp;px of the M4 for 99% of particles over some 560 frames. A program that the GPU's own compiler refuses changes nothing.
- **By link.** The flow travels after the `#` of a link, which browsers do not send to the server, and it can also run on the home page. The home page loads the compiler only for such a link, and says there that the flow came with it.
- **From a stranger.** The language has no loops, and a potential may know its place, the time and nothing else. Brackets may not close the function early. Neither may a line end in a way that one language sees and the other does not, because a comment could then hide code. The operations of one step and its derivative are counted beforehand, and more than eight times the site's own are refused. Without that count, twelve nested calls of `smoothstep` once made a derivative 218&nbsp;MB long.

**Limits.** The figures come from one GPU, one software renderer and Chrome:

- **Not the GPU's own bits.** Both languages let a GPU round the last bit its own way, and only 1.2% of particles stay identical for 600 frames. The error grows with field time: from a start at 10,000&nbsp;s the median is 0.016&nbsp;px, and 51 particles live another life.
- **One shared tree.** Both languages use it, so a fault in it would not show between them. The comparison with a GPU is what would catch that.
- **The site's shaders only.** A shader with loops, matrices or filtered textures is refused.
- **What is proved.** The equality of two computations in the arithmetic of the site's own engines: every operation exactly rounded to 32&nbsp;bits, and each built-in the same function in both languages. Both languages leave a GPU some freedom in the last bit, and the proof says nothing about what it does with it. A failed proof says only that the two are written differently.
- **What the map leaves out.** The lowest and highest values are the ones found on the grid, so a narrow peak can be higher. The map needs WebGL2 and at most 500,000 pixels, which it stretches over a larger canvas. WGSL refuses a constant expression that overflows, and the writer does not avoid one.
- **What the folds leave out.** The picture takes steps three times as long as the field's, and no particle in it dies or is born again. It needs WebGL2 with floating-point textures. The pointer has no force while the folds are shown, because nobody can foretell it. At twelve seconds a ring can miss its forecast by 22%, since 512 points no longer describe it.
- **What a flow of one's own can spoil.** A steady stream across the canvas leaves the side that it comes from emptier, because particles are born evenly. Where ψ has no value, as √_x_ left of the middle, particles are nowhere until they are born again. In a wild enough flow the smallest rounding grows into another path, and the twin and the GPU soon disagree: fourteen layers of noise were 220&nbsp;px apart, in the median, after ten seconds.
- **Pixels that differ.** Large accent points on WebGL2 with Metal follow a rule for their edges that was not found, which leaves a few pixels different. On a slow processor the ink of particles that the twin no longer follows is missing, and the page says so.

</details>

<p align="right"><a href="#-deep-dives">↑&nbsp;Deep&nbsp;dives</a> · <a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

### A quality governor, not a guess

_A controller times real frames and moves the particle count one tier at a time: down quickly, up slowly, with a backoff for any tier that failed._

**Source.** [`governor.ts`](src/lib/field/governor.ts) · [`loop.ts`](src/lib/field/loop.ts) · [`readme-data.ts`](docs/scripts/readme-data.ts)<br>
**Tests.** [`governor.test.ts`](tests/governor.test.ts)

The flowchart follows one full window of frame intervals through the governor's rules:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart TD
  accTitle: What the governor does with each window of frame intervals
  accDescr: An interval over 250 ms, or one that is not positive, counts as a pause and restarts the window; three in a row over 250 ms step the tier down. A full window of 30 intervals updates the learned refresh rate, the 10th percentile of the last 240 intervals. Within 1 s of the last change the tier is held. If the window's p90 is over 1.45 times refresh for the second window running, the tier steps down, and the failed tier's backoff starts at 2 s and doubles with each later failure. If p90 has been under 1.2 times refresh for 3 s, GPU time is at most half of refresh and the next tier's backoff is over, the tier steps up. Otherwise the tier is held.
  l("a full window of<br/>30 intervals:<br/>learn refresh,<br/>p10 of the last 240")
  l --> c{{"tier changed in<br/>the last 1 s?"}}
  c -- yes --> h1(["hold the tier"])
  c -- no --> o{{"p90 over<br/>1.45 × refresh,<br/>2 windows<br/>running?"}}
  o -- no --> u{{"p90 under<br/>1.2 × refresh<br/>for 3 s, GPU<br/>≤ ½ refresh,<br/>next tier's<br/>backoff over?"}}
  o -- yes --> d["down one tier;<br/>failed tier's<br/>backoff: 2 s,<br/>then doubles"]:::sig
  u -- yes --> up["up one tier"]:::sig
  u -- no --> h2(["hold the tier"])
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
```

<details>
<summary><b>How it works</b></summary>

<br>

**Why.** User-agent sniffing and device lists age badly, and they say nothing about a laptop on battery or a tab beside a video call. The field asks instead: _are frames arriving on time right now?_

**Principle.** Frame intervals are collected in windows of 30. A refresh rate is **learned** from the 10th percentile of the last 240 intervals and clamped to 60–240&nbsp;Hz (30&nbsp;Hz only when a steady 30&nbsp;fps comes with an idle GPU). _Refresh_ is its interval in milliseconds. The learned rate is the device's own fastest recent pace, which need not be the display's ([The learned rate on real displays](#the-learned-rate-on-real-displays)).

Quality then moves one tier at a time. A step down is quick, because a dropped frame is felt at once; a step up is slow. A tier that failed is retried only after a backoff that doubles with each further failure, the same idea as TCP congestion control[^tcp]. A pause, meaning an interval over 250&nbsp;ms or one that is not positive, empties the window; three long ones in a row step the tier down.

**Each rule in full.** All of them are in [`governor.ts`](src/lib/field/governor.ts).

- **Overrun**: p90 > 1.45&nbsp;×&nbsp;refresh in **2**&nbsp;windows with no on-time window between them; down one tier, and the overrun count starts again from zero.
- **Headroom**: p90 < 1.2&nbsp;×&nbsp;refresh for **3&nbsp;s** counted from the end of the first such window, and GPU time ≤&nbsp;½&nbsp;refresh; up one tier.
- **Cooldown**: no change within 1&nbsp;s of the last one.
- **Backoff**: 2&nbsp;s for a failed tier, doubling to a 60&nbsp;s cap.
- **Pause**: an interval over 250&nbsp;ms, or one that is not positive, restarts the window and the headroom wait, because a pause is not load. The loop stops while a tab is hidden, and its first interval on return is 0.
- **Stall**: **3**&nbsp;intervals over 250&nbsp;ms in a row are load, not a pause, so a tier that runs below 4&nbsp;fps steps down without waiting for a window. The cooldown still applies.
- **30&nbsp;Hz**: a steady 30&nbsp;fps counts as a 30&nbsp;Hz display only while the GPU is idle (under 8&nbsp;ms). Where there is no GPU timer, a real 30&nbsp;Hz cap is therefore held to the 60&nbsp;Hz budget, and the field settles at T0, the lowest tier ([`governor.test.ts`](tests/governor.test.ts)).

**The five tiers.** The table lists them, and where a device starts.

| Tier | Particles · resolution | Starts here when |
| :-- | :-- | :-- |
| T0 | 4,096 · ½ | — |
| T1 | 8,192 · ¾ | coarse pointer, ≤&nbsp;4&nbsp;GiB of memory or ≤&nbsp;4&nbsp;cores |
| T2 | 16,384 · full | neither T1 nor T3 applies |
| T3 | 32,768 · full | ≥&nbsp;10&nbsp;cores, unless T1 applies |
| T4 | 65,536 · full | — |

T0 and T4 are never chosen at start; the governor reaches them only by stepping down or up. Resolution scales the drawing buffer, which is the CSS size&nbsp;×&nbsp;min(device pixel ratio, 2)&nbsp;×&nbsp;that factor ([`loop.ts`](src/lib/field/loop.ts)).

<a id="the-learned-rate-on-real-displays"></a>**The learned rate on real displays.** On a 60–240&nbsp;Hz display that the device keeps up with, the governor learns the display's rate, so a 120&nbsp;Hz display gets a 120&nbsp;Hz budget. A slower device moves the budget only on variable refresh, or at a whole fraction of a fixed rate. Except when a steady 30&nbsp;fps comes with an idle GPU, the budget never goes below 60&nbsp;Hz. The four cases:

- **At the display's rate.** Once more than a tenth of recent frames arrive at the display's rate, the governor learns that rate, so a 120&nbsp;Hz display gets a 120&nbsp;Hz budget.
- **Slower, on variable refresh.** Frames arrive when ready, so the learned rate follows the device's pace.

  If a tier runs at 90&nbsp;fps, the governor can learn about 90&nbsp;Hz and does not step the tier down for it.

  After a step up that slows frames by clearly less than the overrun line of 1.45&nbsp;×&nbsp;refresh, it relearns the budget at the slower pace, never below 60&nbsp;Hz. It can then find headroom again and step up further, judging each later step against that budget. A larger slowdown is an overrun, and the governor undoes the step before the budget moves.

  The 60&nbsp;Hz floor limits the budget, not the frame rate. At 60&nbsp;Hz the overrun line is about 24&nbsp;ms, and the headroom line about 20&nbsp;ms. A tier that runs at about 41 to 50&nbsp;fps is therefore neither stepped down nor up, and the field can settle there.
- **At a lower vsync rate, on fixed refresh.** Frames arrive only on vsyncs, so a steady pace is a _vsync rate_, the display's rate divided by a whole number; the learned rate is one of these, then clamped. If a device never passes 60&nbsp;fps on 120&nbsp;Hz, the governor learns 60&nbsp;Hz.

  At a steady 72&nbsp;fps on 144&nbsp;Hz it learns 72&nbsp;Hz and does not step the tier down. The exception is when more than a tenth of the last 240 are still faster frames, as after stepping up from a tier that ran at 144&nbsp;fps. Then the budget stays at 144&nbsp;Hz, and the tier's 72&nbsp;fps frames overrun it.
- **Between vsync rates, on fixed refresh.** At 90&nbsp;fps on 120&nbsp;Hz, frames come one or two vsyncs apart, and more than a tenth still come one apart, so the budget stays at 120&nbsp;Hz. The two-vsync frames overrun it, and the governor steps the tier down one at a time until a tier keeps up, or to T0.

**Structure.** The governor is pure and clock-free. Time is passed in, so every policy can be tested frame by frame. The first guess comes from what the platform reveals ([`initialTier`](src/lib/field/governor.ts)) and is corrected within seconds.

**A simulated run.** The real `createGovernor` was run on the simulated device from the repository's own convergence test ([`governor.test.ts`](tests/governor.test.ts)). On that device, tiers up to T2 fit a 60&nbsp;Hz budget, and T3 and above drop to 38&nbsp;fps.

The chart shows the highest tier reached in each second ([`readme-data.ts`](docs/scripts/readme-data.ts)):

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/governor-run-dark.svg"><img src="docs/media/diagrams/governor-run-light.svg" width="100%" alt="Governor on the test device over 90 seconds: it holds 16,384 particles and probes 32,768 at 3.5, 9.9, 16.3, 27.1, 46.0 and 80.8 seconds; every probe fails and falls back, and the gaps between probes never shrink"></picture>

In that run the field holds 16,384 particles and probes 32,768 at 3.5, 9.9, 16.3, 27.1, 46.0 and 80.8&nbsp;s; every probe fails. The gaps between probes never shrink (about 6, 6, 11, 19 and 35&nbsp;s), because each later failure doubles the tier's backoff.

**The simulated device.** It is `noisy(tier <= 2 ? 1000 / 60 : 1000 / 38)` with jitter from `mulberry32(7)`. It is fed to `createGovernor({ tierCount: 5, initial: 2 })` one interval at a time, as `simulate()` does in [`governor.test.ts`](tests/governor.test.ts), but with a fresh `mulberry32(7)`. Inside the test file the generator is shared with earlier tests, so its probes fall about a second later.

**Cost.** About 0.1&nbsp;µs per frame sample: 10,000 samples take a median of 0.947&nbsp;ms ([Hot paths](#hot-paths)).

**Tests.** In [`governor.test.ts`](tests/governor.test.ts), the governor climbs when frames are on time and falls when they are not. The other tests pin these rules:

- **Rates.** It settles on the richest tier that holds, with each retry gap at least 95% of the last, and holds a 120&nbsp;Hz display to its own budget.
- **False alarms.** It ignores isolated spikes, reads two long frames in a row as a pause, and does not take an overloaded 30&nbsp;fps for a 30&nbsp;Hz display.
- **Bounds.** It steps a tier below 4&nbsp;fps down to T0, lets a busy GPU veto upgrades, never leaves the tier range (a property test) and starts low on constrained hardware.

**Limits.** [Not tested](#not-tested) lists what the tests leave open. The rules themselves have two limits:

- **Isolated stalls.** One or two long frames look like a pause. A tier that stalls past 250&nbsp;ms at least once in every 30&nbsp;frames, but never three times in a row, completes no window and is not stepped down.
- **Hopeless tiers.** The backoff stops at 60&nbsp;s, so a tier that never fits is still probed about once a minute.

</details>

<p align="right"><a href="#-deep-dives">↑&nbsp;Deep&nbsp;dives</a> · <a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

### Springs compiled to CSS

_Each spring is solved exactly at build time and shipped as a CSS `linear()` easing, so no animation JavaScript runs per frame._

**Source.** [`spring.ts`](src/lib/spring.ts) · [`motionTokens.ts`](src/lib/motionTokens.ts) · [`readme-data.ts`](docs/scripts/readme-data.ts)<br>
**Tests.** [`spring.test.ts`](tests/spring.test.ts)

The chart shows progress over time for the three shipped springs: snappy (black, or white on a dark page) settles first, gentle (grey) barely overshoots, and bouncy (orange) rings:

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/spring-curves-dark.svg"><img src="docs/media/diagrams/spring-curves-light.svg" width="100%" alt="Progress of the three springs over 1,100 ms: bouncy overshoots to 1.25 and rings until about 1 s, gentle peaks at 1.035 near 350 ms, and snappy reaches 1 by about 300 ms with 0.3% overshoot"></picture>

<details>
<summary><b>How it works</b></summary>

<br>

**Why.** Spring physics usually means a JavaScript animation library running every frame. Here the physics runs once, at build time. The browser receives plain CSS that its compositor can run on its own.

**Principle.** Each spring is a damped harmonic oscillator with stiffness _k_, damping _c_ and mass _m_. Its natural frequency is ω₀ and its damping ratio _ζ_:

```math
m\ddot{x}+c\dot{x}+kx=0,\quad \omega_0=\sqrt{k/m},\quad \zeta=\frac{c}{2\sqrt{km}}
```

Each regime is solved exactly ([`spring.ts:48-100`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/spring.ts#L48-L100)), so sampling has no integration error. The displacement from the target has one form for an underdamped spring, one for a critical one and one for an overdamped one, in that order:

```math
x(t)=\begin{cases}
e^{-\zeta\omega_0 t}(A\cos\omega_d t+B\sin\omega_d t) & \zeta\lt 1 \\
(A+Bt)\,e^{-\omega_0 t} & \lvert\zeta-1\rvert\lt 10^{-6} \\
C_1e^{r_1t}+C_2e^{r_2t} & \zeta\gt 1
\end{cases}
```

The damped frequency and the two overdamped roots are:

```math
\begin{aligned}
\omega_d &= \omega_0\sqrt{1-\zeta^2} \\
r_2 &= -\zeta\omega_0-\omega_0\sqrt{\zeta^2-1} \\
r_1 &= \omega_0^2/r_2
\end{aligned}
```

The slow root r₁ comes from Vieta's formula[^vieta], r₁r₂&nbsp;=&nbsp;ω₀². The textbook form subtracts two nearly equal numbers, so it cancels to zero for large _ζ_:

```math
r_1=-\zeta\omega_0+\omega_0\sqrt{\zeta^2-1}
```

**Structure.** The pipeline has five steps, each with its threshold.

The flowchart follows the bouncy spring through them:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .cluster-label span p { background-color: #f4f4f2; border-radius: 3px; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart TB
  accTitle: From a spring to a CSS easing
  accDescr: At build time the bouncy spring, with stiffness 260, damping 13 and mass 1, is solved in closed form, its settling time of 1,015 ms is found, it is sampled at 1,016 points and simplified to 46 stops. The stops are printed as a CSS linear() easing in the custom property --spring-bouncy, which the browser interpolates with no animation JavaScript per frame.
  subgraph build["Build time"]
    spring(["bouncy spring:<br/>k 260, c 13, m 1"]) --> solve["solve in<br/>closed form"] --> settle["settling time:<br/>1,015 ms"] --> sample["sample each ms:<br/>1,016 points"] --> simplify["simplify:<br/>46 stops"]:::sig --> css["print linear() in<br/>--spring-bouncy"]:::soft
  end
  css --> interp(["in the browser:<br/>interpolated, no<br/>animation JS<br/>per frame"])
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff4f00,color:#111112
```

The steps in full:

1. Solve the spring in closed form.
2. Find the settling time: the first moment after which the displacement stays under 0.001 and the speed under 0.001&nbsp;ω₀ for good.
3. Sample every millisecond.
4. Simplify with a vertical-error Ramer–Douglas–Peucker pass[^rdp]: keep the endpoints, then keep adding the sample farthest from the line between neighbouring stops until none is more than 0.002 off.
5. Print a CSS `linear()` easing whose percentages carry as many digits as the duration needs.

[`motionTokens.ts`](src/lib/motionTokens.ts) compiles the three shipped springs into custom properties:

- **`--spring-snappy`.** Button presses and the `/source` arrows.
- **`--spring-gentle`.** The command menu and view transitions.
- **`--spring-bouncy`.** Toasts and button icons.

Browsers without `linear()` fall back to `cubic-bezier(0.16, 1, 0.3, 1)`: over 480&nbsp;ms for snappy, 760&nbsp;ms for gentle and 1,000&nbsp;ms for bouncy ([`_tokens.scss:101-107`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/styles/_tokens.scss#L101-L107)).

| Spring | snappy | gentle | bouncy |
| :-- | --: | --: | --: |
| _k_ | 420 | 170 | 260 |
| _c_ | 36 | 19 | 13 |
| _m_ | 1 | 1 | 1 |
| _ζ_ | 0.878 | 0.729 | 0.403 |
| ms to settle | 425 | 763 | 1,015 |
| Overshoot | 0.3% | 3.5% | 25.1% |
| Stops | 22 | 24 | 46 |

**View transitions.** The case-study navigations use the same gentle spring through the View Transitions API: opening a case study from the home page, following the link to the next case study, and stepping with <kbd>←</kbd> and <kbd>→</kbd> ([`TransitionLink`](src/components/ViewTransitions.tsx), [`CaseKeyboard.tsx`](src/components/work/CaseKeyboard.tsx)). Other links are plain `next/link` navigations. `ViewTransitions.tsx` holds the transition's update callback open until the next route has rendered, so shared elements morph from page to page. A navigation that stalls is released after 1.2&nbsp;s, and under reduced motion the page changes without a transition ([`ViewTransitions.tsx:20-48`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/components/ViewTransitions.tsx#L20-L48)).

**The chart's data.** The curves in the chart above are sampled from `solveSpring` every 25&nbsp;ms ([`readme-data.ts`](docs/scripts/readme-data.ts)). Bouncy peaks at 1.25 and gentle at 1.035.

**Cost.** Compiling the bouncy spring (solve, sample 1,016 points over 1,015 one-millisecond steps, simplify to 46&nbsp;stops) takes a median of 0.144&nbsp;ms ([Hot paths](#hot-paths)). It runs once per token, at build time.

**Tests.** In [`spring.test.ts`](tests/spring.test.ts), the headline tests are two oracles and a stress test:

- [The closed form must match a classical RK4 integrator](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/spring.test.ts#L31)[^rk4] on 60 random springs (1,000 in CI), to within 0.000001 in position. The draws cover the underdamped and overdamped regimes; critical damping is checked only [at&nbsp;_t_&nbsp;=&nbsp;0](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/spring.test.ts#L40), because a random draw does not land within 0.000001 of _ζ_&nbsp;=&nbsp;1.
- [The emitted CSS, evaluated the way a browser interpolates `linear()`, must track the true motion](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/spring.test.ts#L127) within the 0.002 tolerance plus a slack for stop values printed to four decimals and the duration rounded to the millisecond ([`spring.test.ts:137-138`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/spring.test.ts#L137-L138)).
- [Extreme springs stay finite](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/spring.test.ts#L145): heavy overdamping and near-zero damping.

At 1,000 property runs this harness found the 17.7&nbsp;s spring listed under [Hard problems, and what solved them](#hard-problems-and-what-solved-them) (commit [`394eae0`](https://github.com/667700996/Mk.02-React-WebStudio/commit/394eae0f)).

**Limits.** [Not tested](#not-tested) lists what the tests leave open. The approach itself has three limits:

- **Linear springs only.** Any extra force would need a new closed form.
- **No carried velocity.** A shipped easing is fixed, so an interrupted transition starts again from rest.
- **Length.** Springs longer than 20&nbsp;s are refused instead of exhausting memory.

</details>

<p align="right"><a href="#-deep-dives">↑&nbsp;Deep&nbsp;dives</a> · <a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

### Literate source

_The site typesets 35 of its own source files as prose beside code, read from disk at build time._

**Source.** [`literate.ts`](src/lib/literate.ts) · [`sourceIndex.ts`](src/lib/sourceIndex.ts) · [`highlight.ts`](src/lib/highlight.ts) · [`src/app/source`](src/app/source)<br>
**Tests.** [`literate.test.ts`](tests/literate.test.ts)

The flowchart shows the states of the lexer that tells a comment from a line of embedded code, with what leads in and what leads out:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart LR
  accTitle: The literate lexer's states
  accDescr: The lexer starts in code. A quote enters a string and the matching quote returns; a backtick enters a template literal and the next backtick returns, while dollar-brace enters a substitution, which is code again until its matching brace; slash-star enters a block comment and star-slash returns; a slash after an operator, an opening bracket or parenthesis, either brace, a semicolon or a keyword, and not in a JSX tag, enters a regex literal, and a slash outside a character class returns; slash-slash enters a line comment and the end of the line returns.
  code(["code"]):::sig
  code <-- "in: a quote<br/>out: the same quote" --> str["string"]
  code <-- "in: a backtick<br/>out: the next backtick" --> tpl["template literal"]
  tpl <-- "in: dollar brace<br/>out: its closing brace" --> sub["substitution,<br/>code again"]
  code <-- "in: slash star<br/>out: star slash" --> blk["block comment"]
  code <-- "in: slash after an operator<br/>out: the closing slash" --> rgx["regex literal"]
  code <-- "in: slash slash<br/>out: the end of the line" --> eol["line comment"]
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
```

<details>
<summary><b>How it works</b></summary>

<br>

**Why.** A portfolio that asks to be judged on its code should let you read that code without leaving the site, and the pages must never drift from the repository.

**Principle.** The 35 modules listed, in reading order, in [`sourceIndex.ts`](src/lib/sourceIndex.ts) are read from disk at build time and split into prose and code ([`literate.ts:225-264`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/literate.ts#L225-L264)). A comment that starts in column 0, `//` or `/*`, opens a section and becomes its prose, parsed as a small Markdown subset: headings, lists, preformatted blocks, inline code and emphasis. Indented comments and `//` lint or compiler directives stay with the code, so a function is never split mid-body. The code keeps its original line numbers, and Shiki highlights it with the high-contrast GitHub themes.

**Structure.** The hard part is knowing whether a `//` in column 0 is a comment or a line of an embedded shader. The parser has to know, at the end of every line, whether it is still inside a template literal, and a small lexer tracks exactly that much of JavaScript ([`literate.ts:111-205`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/literate.ts#L111-L205)).

The regex rule is the classic one. A `/` starts a regex when it follows an operator, an opening bracket or parenthesis, either brace, a semicolon or a keyword such as `return`, unless it is plainly a JSX tag (`</tag>` or `/>`). After `)`, `]`, an identifier or a number it is division.

**Cost.** Parsing the 15 modules listed at the measured commit, 2,703&nbsp;lines by `wc -l`, takes a median of 1.76&nbsp;ms ([Hot paths](#hot-paths)). The list has since grown to 35 modules and 7,535&nbsp;lines. The commit that fixed the quadratic look-behind, [`a0ad22f`](https://github.com/667700996/Mk.02-React-WebStudio/commit/a0ad22fe), recorded 42&nbsp;ms → 5&nbsp;ms on that day's modules.

**Tests.** In [`literate.test.ts`](tests/literate.test.ts):

- [The round-trip test](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/literate.test.ts#L82) parses **every** listed module and fails if a single code line is lost. It skips comment-shaped lines; the last test in this list covers those.
- [Backticks inside strings, regexes and nested substitutions](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/literate.test.ts#L101) and [JSX closing and self-closing tags](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/literate.test.ts#L117) are fed to the lexer. They pin a regex after `}` or `return`; the round-trip test pins one after `=`.
- [Lint directives stay with the code](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/literate.test.ts#L76), and [line numbers survive the split, with a `//` inside a shader template kept as code](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/literate.test.ts#L33).

**Limits.** [Not tested](#not-tested) lists the lexer rules that no test pins. The method itself has two limits:

- **Column 0 only.** A comment inside a function stays in the listing, however much it explains.
- **Not a parser.** The lexer knows strings, templates, comments and regexes. It judges a slash by the token before it, so unusual syntax could still mislead it.

</details>

<p align="right"><a href="#-deep-dives">↑&nbsp;Deep&nbsp;dives</a> · <a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

### Instruments

_A HUD shows the visit you are in (its Web Vitals, a frame histogram and the field's telemetry), with a fuzzy command menu and a layout grid beside it._

**Source.** [`vitals.ts`](src/lib/vitals.ts) · [`stats.ts`](src/lib/field/stats.ts) · [`DevOverlays.tsx`](src/components/DevOverlays.tsx) · [`fuzzy.ts`](src/lib/fuzzy.ts) · [`CommandMenu.tsx`](src/components/CommandMenu.tsx)<br>
**Tests.** [`vitals.test.ts`](tests/vitals.test.ts) · [`fuzzy.test.ts`](tests/fuzzy.test.ts)

The flowchart shows which signals feed each store and which views read it:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart LR
  accTitle: Signals, stores and views of the instruments
  accDescr: PerformanceObserver entries, navigation timing and long frames feed vitals.ts; the field loop's stats feed field/stats.ts; the HUD, LiveVitals and FieldCaption read those stores; frame intervals go straight to the HUD.
  po["PerformanceObserver<br/>LCP · CLS · INP · JS"]
  nav["navigation timing<br/>long frames:<br/>LoAF or longtask"]
  raf["rAF intervals"]
  wk["field loop stats<br/>every 500 ms"]
  vit["vitals.ts<br/>store"]:::soft
  fst["field/stats.ts<br/>store"]:::soft
  hud["HUD<br/>DevOverlays"]:::sig
  live["LiveVitals"]
  cap["FieldCaption"]
  po & nav --> vit
  wk --> fst
  vit --> hud & live
  fst --> hud & cap
  raf --> hud
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff4f00,color:#111112
```

<details>
<summary><b>How it works</b></summary>

<br>

**Why.** "Fast" is a claim. A frame histogram for the visit you are in is evidence.

**Principle.** `vitals.ts` reads raw browser signals through `PerformanceObserver`, with no analytics script and no library, and `field/stats.ts` keeps the field loop's stats. Both are small external stores that React reads with `useSyncExternalStore`, so a new value re-renders only the subscribing components and their children, nothing above them. The HUD reads both stores and the frame intervals; `LiveVitals` reads `vitals.ts`, and `FieldCaption` reads `field/stats.ts`.

**Structure.** Five rules shape the instruments:

- **CLS.** It uses the metric's session-window definition: gaps under 1&nbsp;s, windows under 5&nbsp;s, the largest window wins ([`vitals.ts:103-120`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L103-L120)).
- **INP.** Here it is the longest event duration of the worst interaction. That is a simplification of the Web Vitals definition, which drops outliers on long visits ([`vitals.ts:124-135`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L124-L135)).
- **Long animation frames.** They come from the LoAF API where it exists, and from `longtask` elsewhere.
- **Frame intervals.** They are recorded, one `requestAnimationFrame` callback per frame, only while the HUD is open. They live in component state, not a store, because nothing else needs them ([`DevOverlays.tsx`](src/components/DevOverlays.tsx)).
- **Ranking.** The command menu ranks with a subsequence matcher ([`fuzzy.ts`](src/lib/fuzzy.ts)): word starts beat inner matches, and substrings beat scattered letters.

**Cost.** Matching five labels against four queries takes a median of 1.93&nbsp;µs ([Hot paths](#hot-paths)). The observers only read entries the browser already records ([`vitals.ts:65-68`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L65-L68)).

**Tests.** [`vitals.test.ts`](tests/vitals.test.ts) [checks the ratings](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/vitals.test.ts#L5) against the published Web Vitals thresholds: a good and a poor limit each for LCP, CLS, INP and TTFB (Time to First Byte). Of those eight limits it pins three: LCP's good limit on both sides, and the poor limits of LCP and INP against loosening. [`fuzzy.test.ts`](tests/fuzzy.test.ts) checks that [word starts rank above inner matches](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/fuzzy.test.ts#L14) and that [highlight indices always point at the query's characters](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/fuzzy.test.ts#L24).

**Limits.** The panel describes one visit on one machine, and [Not tested](#not-tested) lists what the tests leave open. It has three limits of its own:

- **Late start.** Frame intervals are recorded only while the HUD is open, so a stutter before that is not in the histogram.
- **INP.** On a long visit it can read higher than the official metric, which drops outliers.
- **GPU time.** It reads `n/a` where the browser offers no GPU timer.

</details>

<p align="right"><a href="#-deep-dives">↑&nbsp;Deep&nbsp;dives</a> · <a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Data model and formats

_The pages around those systems come from plain files and TypeScript modules, with no CMS and no database._

Case studies, posts, source pages and their social cards come from four kinds of record:

- **Projects.** Three case studies (halo, flux, axiom), defined in [`portfolioProjects.ts`](src/lib/portfolioProjects.ts), keyed by `slug`, with `title`, `type`, `year`, `role`, `tags`, `study` and `principles`. These are 8 of its 15 fields, and most of the rest hold the case-study text. Route: `/work/[slug]`.
- **Posts.** None at present. A post is an `.md` or `.mdx` file with front matter in `content/posts/`, read by [`posts.ts`](src/lib/posts.ts). It is keyed by `id`, its file name without the extension, and carries its front matter, its `content` and a computed `readingTimeMinutes`; `description` only feeds the excerpt. Routes: `/blog/[slug]` and `/feed.xml`. Without posts the menus and the sitemap leave `/blog` out, and the feed answers 404.
- **Source modules.** 35 modules, listed in [`sourceIndex.ts`](src/lib/sourceIndex.ts), keyed by `slug`, with `path`, `title`, `summary` and `topics`. Each is parsed into sections, each holding its starting `line`, its `prose` blocks and its `code`. Route: `/source/[slug]`.
- **Social cards.** One per project, post and source module page, drawn by [`og.tsx`](src/lib/og.tsx). Route: `…/opengraph-image`. Pages name their card only when `SITE_URL` is set ([Reference](#-reference)).

<details>
<summary><b>Selected fields of each collection</b></summary>

<br>

The diagram shows three separate collections, with the social cards left out:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.relationshipLine { stroke-width: 1.5px !important; } marker.er path, marker.er circle { stroke-width: 1.5 !important; } .edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .labelBkg { background-color: #ffffff !important; } .relationshipLabelBox, .relationshipLabelBox rect { opacity: 1 !important; fill: #ffffff !important; }','themeVariables':{'fontSize':'13px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#78787e','secondaryColor':'#ffe3d6','tertiaryColor':'#ffe3d6','textColor':'#111112','edgeLabelBackground':'#ffffff','labelBackground':'#ffffff','relationLabelBackground':'#ffffff','relationLabelColor':'#111112','rowOdd':'#f4f4f2','rowEven':'#ffffff','attributeBackgroundColorOdd':'#f4f4f2','attributeBackgroundColorEven':'#ffffff'}}}%%
erDiagram
  accTitle: Content model
  accDescr: Selected fields only. Projects, posts and source modules are separate collections; a source module is parsed into one or more sections. The bullets in this section describe the entities, sections within source modules, and the social cards.
  SOURCE_MODULE ||--|{ SECTION : "parsed into<br/>one or more"
  SOURCE_MODULE {
    string slug PK
    string path "file path"
    string title
    string summary
    string[] topics
  }
  SECTION {
    number line
    Block[] prose
    string code
  }
  PROJECT {
    string slug PK
    string title
    string type
    string year
    string role
    string[] tags
    string study "what exists"
    object[] principles
  }
  POST {
    string id PK "file name, no extension"
    boolean featured
    string title
    string date "ISO date"
    string excerpt
    string category
    string[] tags
    number readingTimeMinutes
  }
```

</details>

In a post's front matter, `title` and `date` are expected and the rest are optional. YAML dates are normalised to ISO strings, and `featured` defaults to `false` ([`posts.ts:62-66`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/posts.ts#L62-L66)):

```yaml
---
title: "Post title"
date: 2026-01-31
excerpt: "One line."
category: "Engineering"
tags: [webgpu, motion]
featured: true
---
```

The excerpt rule: `excerpt` if set, else `description`, else the body cut to 157 characters plus an ellipsis when it is longer than 160 ([`posts.ts:40-45`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/posts.ts#L40-L45)).

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Reference

_Every script, variable, site setting and endpoint is listed here._

There is no `.env` file, and the site builds without one.

<details open>
<summary><b>npm scripts</b></summary>

<br>

Each script runs with `npm run <name>`; `npm start` and `npm test` also work without `run`.

| Name | What it does |
| :-- | :-- |
| `dev` | Runs `next dev` |
| `build` | Runs `next build`: every route prerendered except `/api/contact` |
| `start` | Runs `next start` |
| `lint` | Runs `eslint` with<br>`next/core-web-vitals`<br>and `next/typescript` |
| `typecheck` | Runs `next typegen &&`<br>`tsc --noEmit` (strict) |
| `test` | Runs `node --test "tests/**/*.test.ts"`, with a warning flag |
| `check` | Runs lint&nbsp;→ typecheck&nbsp;→ test&nbsp;→ build ([The check pipeline](#the-check-pipeline)) |
| `bench` | Runs `node scripts/bench.ts`, with the same flag ([Hot paths](#hot-paths)) |

One more script has no npm name: `node scripts/mutants.ts` seeds faults into the WGSL simulation and lists the ones that the comparison with the GLSL misses.

The flag, `--disable-warning`, silences Node's `MODULE_TYPELESS_PACKAGE_JSON` warning in `test` and `bench`. The warning says that files written as ES modules sit in a package without a `"type"` field.

</details>

<details>
<summary><b>Environment variables</b></summary>

<br>

The build reads the first two, and the tests the others:

| Name | Default | What it does |
| :-- | :-- | :-- |
| `SITE_URL` | Empty | Gives the full address of the deployment ([`deployment.ts`](src/lib/deployment.ts)). Without it the build leaves out canonical links, social cards and the feed link, and `/sitemap.xml` and `/feed.xml` answer 404 |
| `CONTACT_WEBHOOK_URL` | Empty | Gives the address that takes the contact form's messages ([Contact API](#contact-api)) |
| `PROPERTY_RUNS` | Each property's own count: 200 in the harness, 40 to 400 where a test sets one | Sets the number of runs for every property; CI sets `1000` |
| `PROPERTY_SEED` | `24301` (`0x5eed`) | Sets the base seed of each property's generator; a failure prints the seed with the run number and the input |

```sh
# search harder
PROPERTY_RUNS=5000 npm test
# replay a failure by its seed
# and runs ≥ its run number
PROPERTY_SEED=<seed> \
  PROPERTY_RUNS=<N> npm test
```

A replay runs the whole suite; see [Property tests without a framework](#property-tests-without-a-framework) for the one test whose failures replay only in file order.

</details>

<details>
<summary><b>Site configuration</b></summary>

<br>

[`siteConfig.ts`](src/lib/siteConfig.ts) holds the name, tagline, description, author, email address, repository, navigation and social links. The only social link is the author's GitHub account. The address of the deployment is not in it: that is `SITE_URL`, above.

Three choices are kept in `localStorage`; removing a key restores the default:

- **`theme`.** `light` or `dark`; without it the site follows the system.
- **`motion`.** `paused` while the pause control is on ([`motion.ts`](src/lib/motion.ts)).
- **`single-key-shortcuts`.** `off` while <kbd>/</kbd>, <kbd>P</kbd> and <kbd>G</kbd> are turned off ([`shortcuts.ts`](src/lib/shortcuts.ts)).

An inline script applies the theme and the pause before first paint, so the page never flashes ([`themeScript.ts`](src/lib/themeScript.ts)).

[`next.config.ts`](next.config.ts) turns on React strict mode, removes `X-Powered-By`, and sends four security headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, and a `Permissions-Policy` that disables camera, microphone and geolocation.

</details>

<a id="contact-api"></a>

<details>
<summary><b>Contact API</b></summary>

<br>

`POST /api/contact` takes a JSON body. The same validator runs in the form and on the server ([`contact.ts`](src/lib/contact.ts)). Set `CONTACT_WEBHOOK_URL` before the build, and the form sends its message to the route, which passes it on to that address. Without it the form opens a draft in the visitor's email app ([`ContactForm.tsx`](src/components/contact/ContactForm.tsx)). The fields:

| Name | What it does |
| :-- | :-- |
| `name` | Required |
| `email` | Required, matched against `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$` |
| `company` | Optional |
| `reason` | Optional; if given, one of `Opportunity`, `Project`, `Collaboration`, `Something else` |
| `message` | Holds the message, 10 to 2,000 characters |

The status codes:

| Name | What it does |
| :-- | :-- |
| `400` | Reports a body that is not JSON |
| `422` | Reports failed validation; `errors` names each field |
| `202` | Answers a valid message that the webhook took ([`contact/route.ts`](src/app/api/contact/route.ts)) |
| `501` | Answers a valid message when **no webhook is configured** |
| `502` | Answers a valid message that the webhook refused, or did not take within 8 seconds |

The webhook gets the five fields above as JSON and nothing else the caller sent; it can be a form service, a chat hook or a script of your own. The route stores nothing and never logs personal data. The [privacy page](src/app/privacy/page.tsx) says which of the two ways the build uses. The site collects no analytics: the analytics component only dispatches a DOM event.

</details>

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Performance

_On an Apple M4 all 65,536 particles take 3.2–4.2&nbsp;ms of GPU time, and the field's 95th-percentile frame stays at 16.7–16.8&nbsp;ms._

All figures were measured on 2026-12-21, on the code at commit [`19121af`](https://github.com/667700996/Mk.02-React-WebStudio/tree/19121afd75c7b293d6a5fd585e7f426bd23b4e5c), on an **Apple M4 (Mac16,12), Node 22.18.0, Google Chrome 159 headless**. Browser runs were made against `npm start`, at a 1440×900 viewport and 2× density. Headless Chrome has no physical display, so its frame clock is 60&nbsp;Hz. The field element measured 1440×859, a 2880×1718 drawing buffer.

Each procedure is written down in [`measurements.md`](docs/measurements.md). The figures show what the code does on capable hardware; the governor exists for the rest.

**The page, from the live HUD.** Three loads of `/` were read 16&nbsp;s after load. The frame rate and interval percentiles come from the main thread's `requestAnimationFrame`, so they measure the page's smoothness while the field runs in the worker. GPU time is the field's, on the WebGPU worker path:

| Metric, by load | 1 | 2 | 3 |
| :-- | --: | --: | --: |
| Frame rate,&nbsp;fps | 60 | 60 | 60 |
| Interval p50,&nbsp;ms | 16.7 | 16.7 | 16.7 |
| Interval p99,&nbsp;ms | 16.8 | 16.8 | 16.8 |
| GPU time,&nbsp;ms | 4.06 | 4.19 | 3.20 |
| LCP,&nbsp;ms | 128 | 80 | 72 |
| CLS | 0.000 | 0.000 | 0.000 |
| Long animation frames | 1 | 0 | 0 |

The one long animation frame, 92&nbsp;ms, came in the first of the three loads.

<a id="four-paths"></a>**Four paths, one picture.** All four paths held all 65,536 particles, each at a frame p95 of 16.7–16.8&nbsp;ms at 60&nbsp;Hz. GPU time was 3.22&nbsp;ms (WebGPU, worker), 3.72&nbsp;ms (WebGL2, worker), 3.20&nbsp;ms (WebGPU, main thread) and 3.81&nbsp;ms (WebGL2, main thread). That is near a fifth of the 16.7&nbsp;ms budget; the governor's busy veto would start at half. These are single readings and do not rank the paths.

<details>
<summary><b>How the four readings were taken, and what they do not show</b></summary>

<br>

Each path was read once, in its own load, separate from the three HUD loads. The frame p95 is the field's own, over the HUD's latest half-second window, measured where the field renders (in the worker for the worker paths).

Each GPU time is one frame's timer result, and the default path alone read 3.20–4.19&nbsp;ms across the three HUD loads. These single readings therefore do not separate the paths; they show that each one runs the full field well inside the budget.

The two APIs time slightly different work. WebGPU's timestamps run from the compute pass to the end of the render pass and leave out the copy to the canvas ([`webgpu.ts`](src/lib/field/webgpu.ts)). WebGL2's timer query spans all four passes, the blit included ([`renderer.ts`](src/lib/field/renderer.ts)).

</details>

<a id="hot-paths"></a>**Hot paths.** `npm run bench` warms up, then runs 30–40 batches. Each entry gives the median, then p10–p90 in the median's unit. The machine was idle, and three runs agreed within 5%.

- **Compile the bouncy spring to `linear()`.** Solve, sample and simplify: 0.144&nbsp;ms (0.141–0.156).
- **Simplify a 1,000-point spring curve.** 0.024&nbsp;ms (0.024–0.025).
- **Governor, 10,000 frame samples.** 0.947&nbsp;ms (0.929–1.015).
- **Parse the 15 `/source` modules of that commit.** 2,703&nbsp;lines by `wc -l`: 1.76&nbsp;ms (1.72–1.83).
- **Fuzzy-match five labels against four queries.** 1.93&nbsp;µs (1.91–1.97).
- **Shader debugger, added later.** On 2026-12-29, with other work on the machine: 4.5&nbsp;ms to compile the WGSL and 1.26&nbsp;ms to interpret one particle. In WebAssembly, 4,096 particles took 1.49&nbsp;ms, and four particles 660 frames ahead 1.45&nbsp;ms.

> [!TIP]
> Load matters. With a server and a browser running on the same machine, the first five benchmarks read 3–4× slower: 0.58&nbsp;ms, 0.09&nbsp;ms, 3.4&nbsp;ms, 5.5&nbsp;ms and 6.1&nbsp;µs, in list order. Compare runs on an idle machine.

<a id="bundle"></a>**Bundle.** These sizes were measured again on 2026-12-29, on the code as it is now. The first four rows come from the route table that `npm run build` prints, the last two from each file in `.next/` through gzip with `-9n`:

| Item | Size |
| :-- | --: |
| The home route's own JavaScript | 6.31&nbsp;kB |
| Home page first load, as Next.js reports it | 118&nbsp;kB |
| First load of `/trace`, 55.7&nbsp;kB of its own included | 162&nbsp;kB |
| Shared by all routes | 103&nbsp;kB |
| Home page JavaScript before the field starts, root layout included | 132.8&nbsp;kB |
| Field worker entry and loop, fetched after first paint | 11.7&nbsp;kB |

Sizes are gzip. The first-load figure from Next.js leaves out the 15.3&nbsp;kB root-layout chunk; counting it gives the 132.8&nbsp;kB row, polyfills for old browsers aside. The HUD's JS row (139 in the HUD screenshot) counts in KiB and includes scripts fetched later; the [HUD's JS breakdown](docs/measurements.md#hud-js) gives the parts.

The two chunks in the last row are 12.9&nbsp;kB and 17.9&nbsp;kB before compression: the worker's entry with the governor, the loop and the shaders, and both backends. The governor also ships in the home page's own chunk, about 0.7&nbsp;kB gzip, because `Field.tsx` imports its starting-tier function from it. On the main-thread path the page fetches the backends' chunk and one of 5.4&nbsp;kB gzip with the loop and the shaders, and uses the home page chunk's copy of the governor.

The build prerenders 90 routes, as listed in its prerender manifest: 47 pages, 38 social cards, the 404 page, `robots.txt`, the favicon, and the feed and the sitemap, which are 404 answers until they have something to list.

Not measured: Lighthouse, other devices, Firefox and Safari. Lighthouse budgets in CI are on the [Roadmap](#-roadmap).

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Quality and correctness

_104 tests hold the six systems and the code around them in place, and CI runs them all on every push to `main`._

By suite: `loop` and `shader` 14 each, `trace` 13, `governor` and `literate` 10 each, `prove` and `spring` 9 each, `law` and `picture` 8 each, `write` 7, `faults` 6, `folds` and `fuzzy` 5 each, `contact` and `derive` 4 each, `color`, `format` and `storedFlag` 3 each, `keyboard` and `vitals` 2 each. CI runs property tests at 1,000&nbsp;runs ([The check pipeline](#the-check-pipeline)); its triggers are under [Development](#-development).

Each of the [Deep dives](#-deep-dives) names what its suite pins, under **Tests**: [A GPU particle field, off the main thread](#a-gpu-particle-field-off-the-main-thread), [A shader debugger on the CPU](#a-shader-debugger-on-the-cpu), [A quality governor, not a guess](#a-quality-governor-not-a-guess), [Springs compiled to CSS](#springs-compiled-to-css), [Literate source](#literate-source) and [Instruments](#instruments). [Not tested](#not-tested) lists behaviours the tests are known to leave uncovered.

Four behaviours outside the deep dives that could regress silently are each held in place by a test:

- **Dates never shift with the build machine's time zone.** [`format` · formats date-only strings without shifting the day](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/format.test.ts#L8)
- **Shortcuts work on non-Latin layouts.** [`keyboard` · falls back to the physical key on non-Latin layouts](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/keyboard.test.ts#L12)
- **Malformed requests never throw.** [`contact` · treats malformed request bodies as missing fields instead of throwing](tests/contact.test.ts)
- **Colour tokens parse in every notation they use, and hex and `rgb()` agree.** [`color` · parses every notation the tokens use](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/color.test.ts#L11) · [hex and rgb() agree on every colour](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/color.test.ts#L26)

### The check pipeline

`npm run check` runs the same four steps as CI; CI also sets `PROPERTY_RUNS=1000` ([`ci.yml`](.github/workflows/ci.yml)). Each step was timed on its own with its npm script, on an idle Apple M4 with a warm cache: ESLint 1.6&nbsp;s, typecheck 1.1&nbsp;s, tests 0.5&nbsp;s and `next build` 8.9&nbsp;s. Timed as one command, `npm run check` took 11.4&nbsp;s. Those times are from before the shader tests, which generate and run many programs: on a busy machine on 2026-12-29 the tests took 19&nbsp;s, and 26&nbsp;s at CI's 1,000&nbsp;runs.

### Property tests without a framework

[`property.ts`](src/lib/property.ts) is a harness of about 110 lines on seeded mulberry32 generators[^mulberry]. Inputs are drawn in sequence, so replaying run n needs the same seed and at least n runs. A failing input is then shrunk: the harness remembers the random numbers it was made from, leaves some out, makes others smaller and builds the input anew, as long as it still fails. So no type of input needs shrinking rules of its own.

The same module runs in the browser. On `/source/trace-faults` a visitor changes the WGSL, and random particles go through it and through the GLSL until one ends up elsewhere, or 20,000 have agreed. `npm test` runs the same search on the shader as shipped.

One exception to the replay rule: the governor's spike property also draws frame jitter from a generator shared by its whole file ([`governor.test.ts`](tests/governor.test.ts)), so its failures replay only when that file runs in the same order.

The flowchart shows the loop, and what a failure prints:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart TB
  accTitle: Property-test loop
  accDescr: A seeded generator produces an input; if the property holds it repeats for PROPERTY_RUNS; a failure is shrunk, and prints the run, the seed, the input and the simplest input that fails, so PROPERTY_SEED replays it.
  seed(["mulberry32(PROPERTY_SEED)"]):::sig --> gen["generate one<br/>input: spring,<br/>curve, label or<br/>frame stream"]
  gen --> holds{{"does the<br/>property hold?"}}
  holds -- "yes, next of PROPERTY_RUNS" --> gen
  holds -- "every run passed" --> pass(["pass"])
  holds -- "no" --> fail["fail, with a<br/>report to replay:<br/>run n of N,<br/>PROPERTY_SEED,<br/>input, simplest<br/>input, message"]:::soft
  fail -. "same PROPERTY_SEED, PROPERTY_RUNS ≥ n" .-> seed
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff4f00,color:#111112
```

### Not tested

The 139 tests leave described behaviours uncovered in at least twelve areas, from the canvas claim and the shaders to the governor's constants. The index lists them, and it grows as more mutations are run. Each one can be removed or loosened without failing a test, at the default property runs and at CI's 1,000&nbsp;runs.

<details>
<summary><b>The index, by area</b></summary>

<br>

- **Canvas claim.** The order in which WebGPU claims the canvas ([Hard problems, and what solved them](#hard-problems-and-what-solved-them)); no measured run met a WebGPU refusal, so none of them exercised the fallback after one.
- **Shaders that draw.** Checked only by running each path in a browser ([Four paths](#four-paths)). What they compute is tested on the CPU, against buffers and pictures recorded from two GPUs, but no test runs a GPU ([A shader debugger on the CPU](#a-shader-debugger-on-the-cpu)).
- **Field.** Touch input being ignored, the wait for idle before boot, the early exit when neither API exists, the WebGPU-first order and its `?field=webgl2` override. The renderers' side of a device loss, a runtime error and a context restore. The page's off-screen and hidden-tab signals, its retry on the main thread, its restart on WebGL2 after a failure and its reaction to the pause control. The drawing-buffer clamp, the ink-density law, the point size, the fade's per-second multiplier and its per-frame 1.5/255 floor ([Hard problems, and what solved them](#hard-problems-and-what-solved-them), [A GPU particle field, off the main thread](#a-gpu-particle-field-off-the-main-thread)).
- **Loop.** Still to Paused, the theme redraw, the replay order, a renderer that throws (only one that returns nothing is tested). The tier's resolution scale and the pointer velocity ([A GPU particle field, off the main thread](#a-gpu-particle-field-off-the-main-thread)).
- **Governor.** The half of the pause rule for intervals that are not positive. The cooldown, also after a stall, the restart of the overrun count after a step down, the 3&nbsp;s headroom wait and its restart on any window without headroom. The choice of the 10th percentile for the learned refresh, the near-30&nbsp;fps and steadiness conditions of the 30&nbsp;Hz rule. The start rule for four&nbsp;cores or fewer and whether failed probes keep coming ([A quality governor, not a guess](#a-quality-governor-not-a-guess)).
- **Springs and transitions.** The velocity half of the settling rule, the 0.002 tolerance of the shipped easings, the width of the critical band, the `cubic-bezier` fallback where `linear()` is missing. The view-transition skip under reduced motion and the 1.2&nbsp;s release of a stalled view transition ([Springs compiled to CSS](#springs-compiled-to-css)).
- **Lexer.** String skipping, substitution nesting, brace counting inside substitutions, block and line comments, regex character classes. Regex starts after `(`, `[`, `{`, `;`, operators other than `=` and keywords other than `return`, the division rule, the JSX rule and the `@ts-`, `prettier` and `#region` directives ([Literate source](#literate-source)).
- **Instruments.** The CLS and INP rules; the fallback to `longtask` where long-animation-frame entries are missing; the HUD recording frames only while it is open. In the command menu, substrings ranking above scattered letters and the word-start bonus within scattered matches ([Instruments](#instruments)).
- **Elsewhere.** The post loader's rules, the theme script that prevents a flash, the contact route's status codes, the security headers, `isTypingContext` and the single-key switch in the menu and the overlays (only its stored value is tested).
- **Loop constants and start state.** The device-pixel-ratio cap of&nbsp;2, the 500&nbsp;ms stats cadence, the 1/20&nbsp;s step cap and the random start time ([A GPU particle field, off the main thread](#a-gpu-particle-field-off-the-main-thread), [A quality governor, not a guess](#a-quality-governor-not-a-guess), [Architecture](#-architecture), [`field-uniforms.md`](docs/field-uniforms.md)).
- **Governor constants.** The ten-core threshold of the T3 start rule, the 240&nbsp;Hz clamp, the 250&nbsp;ms pause threshold and the run of 3 stalls. The backoff's 2&nbsp;s start, growth factor of&nbsp;2 and 60&nbsp;s cap, the idle-GPU limit of the 30&nbsp;Hz rule. The length of the 240-interval history, the 30-frame window, the 90th percentile its overrun and headroom rules read, and the overrun, busy-veto and headroom thresholds ([A quality governor, not a guess](#a-quality-governor-not-a-guess)). Each can be moved some way without failing a test; the [ranges that pass](docs/measurements.md#governor-ranges) are in the measurements doc.
- **Instruments constants.** Five of the eight rating limits: both of CLS's, INP's good one and both of TTFB's ([Instruments](#instruments)).

</details>

At least four changes pass at the default property runs and fail only at CI's 1,000&nbsp;runs. [Caught only at CI's scale](docs/measurements.md#ci-scale) lists them, and [Mutation checks](docs/measurements.md#mutation-checks) gives the procedure behind this index.

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Accessibility

_All motion stops under reduced motion, a button pauses the loops for everyone else, and an axe-core audit of 13 routes in both themes found 0 violations._

It covers at least one route of every page template except the 404 page ([procedure](docs/measurements.md#accessibility-audit)). It is automated, so it finds only what a rule can detect.

- **Result.** 0 violations from axe-core 4.11.0, injected into the production build, on 2026-12-30.
- **Routes.** 13: `/`, `/trace`, `/work/halo`, `/work/flux`, `/work/axiom`, `/about`, `/blog`, `/contact`, `/colophon`, `/source`, `/source/spring`, `/privacy`, `/terms`.
- **Conditions.** Light and dark, 26 runs in total, at 1440×900; the same 26 were also run at 390&nbsp;px, without the open phone navigation.

Beyond the audit, what the code does and does not do:

- **Motion.** Under `prefers-reduced-motion`, reveal animations, view transitions, artwork loops and every CSS transition stop, and the scroll-progress bar is hidden ([`_base.scss`](src/styles/_base.scss)). The field simulates 180 steps at once, shows the result as a still and schedules no animation frames. That is [tested](tests/loop.test.ts), as is turning it on mid-visit, when the field holds its last frame. `/trace` opens paused, and **One frame** moves it a step at a time.
- **Checked in Chrome.** On 11 pages, with reduced motion on, no element had a running animation or a transition with a duration, the command menu included. The colophon's play buttons, whose only job is to start a movement, are hidden.
- **Pause control.** **Pause motion** stops the field, the pulsing status dot and the artworks, which WCAG&nbsp;2.2.2 asks for. The button is under the hero and in every footer, and the command menu has the same action. The choice is stored and applied before first paint ([`MotionToggle.tsx`](src/components/MotionToggle.tsx)). Hover effects and page transitions still run.
- **Where the motion stops.** The field, the status dot and the artworks all stop under the system's reduced-motion setting and the pause control. The field and the HALO and FLUX artworks also stop out of view or in a hidden tab. The AXIOM artwork stops out of view or under the pointer, but keeps cycling in a hidden tab ([`AxiomArtwork.tsx:65-71`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/components/artwork/AxiomArtwork.tsx#L65-L71)).
- **Pause on the case-study pages.** There the playground can stop its artwork: AXIOM's Auto-trace checkbox, and HALO's Time scale and FLUX's Tempo sliders at 0 ([`ArtworkPlayground.tsx`](src/components/work/ArtworkPlayground.tsx)).
- **Keyboard.** The command menu, case-study stepping, the HUD and the grid all have shortcuts and visible focus ([`_base.scss`](src/styles/_base.scss)). The shortcuts <kbd>/</kbd>, <kbd>P</kbd> and <kbd>G</kbd> are single keys that work on any page outside text fields. The command menu turns them off, which is one of the ways to meet WCAG&nbsp;2.1.4 ([`shortcuts.ts`](src/lib/shortcuts.ts)). The theme switch is a radio group with arrow keys ([`ThemeSwitch.tsx`](src/components/ThemeSwitch.tsx)).
- **Semantics.** The command menu is a native `<dialog>` with an ARIA combobox and `aria-activedescendant` ([`CommandMenu.tsx`](src/components/CommandMenu.tsx)).
- **Contrast.** Code uses Shiki's high-contrast GitHub themes; the dark one replaced `github-dark` after the axe-core audit flagged its contrast (commit [`394eae0`](https://github.com/667700996/Mk.02-React-WebStudio/commit/394eae0f)).
- **Progressive enhancement.** Content is never hidden without JavaScript: reveal animations apply only under a `.js` class ([`_base.scss`](src/styles/_base.scss)).

> [!NOTE]
> axe-core runs locally, not in CI. Adding it to CI is on the [Roadmap](#-roadmap).

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Design decisions

_Eleven choices shaped this code; each one states its reason, its price and where it is held in place._

- **Simulate on the GPU, and read particles back only to check them.** _Why:_ 65,536 particles cost a few milliseconds of GPU time. In the worker path they cost the main thread nothing. _Cost:_ the home page cannot say where any particle is; only `/trace` can. _Held by:_ [A GPU particle field, off the main thread](#a-gpu-particle-field-off-the-main-thread).
- **Compile the shader again instead of porting it.** _Why:_ a port explains itself, not the shader, and it drifts away without a sound. _Cost:_ a compiler of about 1,750 lines that knows only the part of each language in use. _Held by:_ [A shader debugger on the CPU](#a-shader-debugger-on-the-cpu).
- **Run the loop in a worker through `OffscreenCanvas`.** _Why:_ input and layout never wait for the field's frames. _Cost:_ pointer, theme and size travel as messages. Where a canvas cannot be transferred, the same loop runs on the main thread, a second path to keep working. _Held by:_ [`field.worker.ts`](src/lib/field/field.worker.ts).
- **Ship two complete backends behind one interface.** _Why:_ WebGPU runs where it exists, and WebGL2 draws the same picture elsewhere. _Cost:_ every shader exists twice, in WGSL and GLSL. A test fails if the two simulations differ by a bit; the shaders that draw are kept in step by hand. _Held by:_ [`backend.ts`](src/lib/field/backend.ts).
- **Measure frames to choose quality.** _Why:_ it adapts to battery, heat and other tabs. A user agent or a device list reveals only the model. _Cost:_ the first seconds run at a guess, made from core count, memory and pointer type ([`initialTier`](src/lib/field/governor.ts)). _Held by:_ [A quality governor, not a guess](#a-quality-governor-not-a-guess).
- **Solve springs in closed form and sample them at 1&nbsp;ms.** _Why:_ there is no step-size error, unlike numerical integration. Any instant can be evaluated directly. _Cost:_ only linear springs fit. An extra force would need a new closed form. _Held by:_ [Springs compiled to CSS](#springs-compiled-to-css).
- **Compile springs to CSS `linear()` at build time.** _Why:_ no animation JavaScript runs per frame. _Cost:_ the easing is fixed. An interrupted transition does not carry its velocity into the next one. _Held by:_ [Springs compiled to CSS](#springs-compiled-to-css).
- **Render source pages from the files on disk.** _Why:_ the pages cannot drift from the code, as hand-written excerpts can. _Cost:_ comments are published as prose, so they have to be written to be read. _Held by:_ [Literate source](#literate-source).
- **Test with `node:test` and type stripping.** _Why:_ there is no test framework to install, unlike Jest or Vitest. Tests run on the toolchain CI already has. _Cost:_ they need Node 22.18+ or 23.6+ and syntax that can be erased, so no enums and no namespaces. Tested modules import each other by relative `.ts` paths, not `@/` aliases. _Held by:_ [`tests/`](tests).
- **Write the property harness by hand.** _Why:_ it gives replayable seeds and shrunk failures without a dependency, and runs in a browser as it does in the tests. _Cost:_ shrinking tries at most 500 cases in a test, so what it reports is simple, not always minimal. _Held by:_ [`faults.test.ts`](tests/faults.test.ts).
- **Answer 501 from the contact route until a webhook is set.** _Why:_ the caller learns that the message was not delivered. _Cost:_ until then the form can only open a draft in the visitor's email app. _Held by:_ [Contact API](#contact-api).

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Lineage

_The ideas underneath come from earlier work, credited here as the code's own comments credit it._

| Work | What this project takes from it |
| :-- | :-- |
| Stefan Gustavson and Ashima Arts, simplex noise[^gustavson] | The noise in both shader languages, as a port of their implementation |
| PCG hashing[^pcg] | Branch-free random numbers on the GPU |
| Ramer–Douglas–Peucker simplification[^rdp] | The stops of the spring curves, with the error measured vertically |
| Vieta's formula[^vieta] | A stable overdamped solution |
| Dynamic program slicing and precedence climbing | The answer to “why this value?”, and the parser of both shader languages |
| Runge–Kutta 4[^rk4] | The springs' independent oracle |
| mulberry32[^mulberry] | The seeds of the property tests |
| TCP congestion control[^tcp] | The model for the governor's probe and backoff |
| The CLS session window[^cls] | The CLS reading, as the metric defines it |

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Codebase

_All of it fits in 181 files and 23,445 lines, with the particle field as the most commented area._

The count covers the source, style, test and config files as they stood on 2026-12-30. Of those lines, 19,241 are code, 1,687 comments and 2,517 blank.

| Area (files) | Lines |
| :-- | :-- |
| [`src/styles`](src/styles) (9) | 3,559&nbsp;code, 101&nbsp;comments, 750&nbsp;blank |
| [`src/components`](src/components) (42) | 3,642&nbsp;code, 161&nbsp;comments, 413&nbsp;blank |
| [`src/app`](src/app) (23) | 1,730&nbsp;code, 13&nbsp;comments, 146&nbsp;blank |
| [`src/lib/field`](src/lib/field) (13) | 1,595&nbsp;code, 308&nbsp;comments, 261&nbsp;blank |
| [`src/lib/shader`](src/lib/shader) (16) | 2,416&nbsp;code, 377&nbsp;comments, 268&nbsp;blank |
| [`src/lib/trace`](src/lib/trace) (15) | 1,993&nbsp;code, 383&nbsp;comments, 226&nbsp;blank |
| [`src/lib`](src/lib), other (27) | 1,478&nbsp;code, 220&nbsp;comments, 182&nbsp;blank |
| [`tests`](tests) (25) | 2,511&nbsp;code, 97&nbsp;comments, 235&nbsp;blank |
| config, hooks, scripts, CI (11) | 317&nbsp;code, 27&nbsp;comments, 36&nbsp;blank |

**Method.** The count runs over `git ls-files` for `.ts .tsx .scss .mdx .md .mjs .yml .json`, excluding `docs/`, READMEs and the lockfile. A line is blank if empty after trimming, and a comment if it starts with `//` or lies inside a block comment. Shader code inside template strings counts as code, and its comment lines as comments. Per-area totals match `wc -l`.

The field is the most commented area, at 16% of its non-blank lines against 7% overall.

<details>
<summary><b>Lines per file in the particle field</b></summary>

<br>

Inside `src/lib/field`, the two backends are the largest files, and their shaders add 448 lines more.

The treemap shows the lines per file:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','treemap':{'valueFontSize':14,'labelFontSize':16},'themeVariables':{'fontSize':'13px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','textColor':'#111112','cScale0':'#ffc9b0','cScale1':'#ffe3d6','cScale2':'#f4f4f2','cScale3':'#e4e4e0','cScaleLabel0':'#111112','cScaleLabel1':'#111112','cScaleLabel2':'#111112','cScaleLabel3':'#111112'}}}%%
treemap-beta
  accTitle: Lines per file in src/lib/field, comments and blank lines included
  accDescr: 2,114 lines in all. Backends: webgpu.ts 410 and renderer.ts, the WebGL2 one, 391. Shaders: shaders.ts, GLSL, 237 and wgsl.ts, WGSL, 211. Control: loop.ts 313 and governor.ts 193. Wiring, seven small files: 359.
"src/lib/field · 2,114 lines":::root
    "Backends · WebGPU, WebGL2":::sec
        "webgpu.ts": 410:::leaf
        "renderer.ts": 391:::leaf
    "Shaders · GLSL, WGSL":::sec
        "shaders.ts": 237:::leaf
        "wgsl.ts": 211:::leaf
    "Control":::sec
        "loop.ts": 313:::leaf
        "governor.ts": 193:::leaf
    "wiring": 359:::leaf
  classDef sec fill:#ffe3d6,fill-opacity:1,stroke:#8b8b92,font-size:16px
  classDef root fill:#f4f4f2,fill-opacity:1,stroke:#8b8b92,font-size:16px
  classDef leaf fill:#ffc9b0,fill-opacity:1,stroke:#8b8b92,stroke-width:1px,font-size:18px
```

<details>
<summary><b>Static image of this diagram</b></summary>

<br>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/field-treemap-dark.svg"><img src="docs/media/diagrams/field-treemap-light.svg" alt="Static treemap of src/lib/field: backends webgpu.ts 410 and renderer.ts 391 lines, shaders 237 and 211, loop 313 and governor 193, and seven small wiring files"></picture>

</details>

</details>

<details>
<summary><b>Repository layout</b></summary>

<br>

```text
.
├── .github/workflows/ci.yml  CI: lint, typecheck, tests (1,000 runs) and build
├── docs/                     this README's assets, references and next steps
├── public/                   static files, including the default social-card image
├── scripts/                  micro-benchmarks, and seeded shader faults
├── src/
│   ├── app/                  routes (App Router), the API, feed, sitemap and social cards
│   ├── assets/fonts/         Geist, for the pages and the social cards
│   ├── components/           UI, HUD, command menu, field host, artwork
│   ├── hooks/                animation frame, in-view, reduced motion
│   ├── lib/
│   │   ├── field/            the GPU particle field (13 files)
│   │   ├── shader/           GLSL and WGSL → a trace, or WebAssembly
│   │   ├── trace/            the field's twin on the CPU, its picture and the score
│   │   ├── spring.ts         springs → CSS linear()
│   │   ├── literate.ts       source → prose and code
│   │   └── vitals.ts, …      Web Vitals, and the other modules
│   └── styles/               SCSS tokens, base, pages, instruments
└── tests/                    node:test suites, and recordings from two GPUs
```

Open [`ci.yml`](.github/workflows/ci.yml), [`docs/`](docs), [`public/`](public), [`scripts/`](scripts), [`src/`](src), [`src/hooks/`](src/hooks) or [`tests/`](tests).

</details>

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Development

_A change lands on `main` once it meets this checklist, which starts with the checks that CI runs._

Copy the list into the pull request:

- [ ] `npm run check` passes: lint, strict types, every test and a production build
- [ ] `PROPERTY_RUNS=1000 npm test` passes, as CI will run it
- [ ] new behaviour comes with a test, as a property where the input space is large
- [ ] motion respects `prefers-reduced-motion`
- [ ] a module worth reading is listed in [`sourceIndex.ts`](src/lib/sourceIndex.ts); the round-trip test then covers it

Keeping this README true after a change:

- **Line links.** Links with a line number are pinned to commit [`19121af`](https://github.com/667700996/Mk.02-React-WebStudio/tree/19121afd75c7b293d6a5fd585e7f426bd23b4e5c) and lead to files that have not changed since. Links to files that have changed carry no line number.
- **Charts.** Two charts and the boot sequence are drawn from the `.mmd` files in [`docs/media/diagrams/`](docs/media/diagrams), once for each theme. The figures for the governor and the springs come from [`readme-data.ts`](docs/scripts/readme-data.ts), which runs the real modules:

  ```sh
  node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON \
    docs/scripts/readme-data.ts
  ```

- **Other figures.** They are re-checked by hand: test counts with `npm test`, hot paths with `npm run bench`, bundle sizes with `npm run build` and `gzip -9n`, and the codebase table by the method under [Codebase](#-codebase).

  The rest, such as the HUD table, the four-path GPU times, the axe result, the check-pipeline timings and the route count, follow the procedures in [`measurements.md`](docs/measurements.md).

[**CI**](.github/workflows/ci.yml) runs on every push to `main` and on every pull request; a newer push to the same branch or pull request cancels a run still in progress (`cancel-in-progress`). One job, on Ubuntu with Node 22 and a 15-minute timeout:

```sh
npm ci
npm run lint && \
  npm run typecheck
PROPERTY_RUNS=1000 npm test
npm run build
```

`.gitignore` ignores editor and sync duplicates such as `Field 2.tsx` (pattern `* [2-9].*`), and the codebase statistics on `/source` skip them too ([`sourceFiles.ts`](src/lib/sourceFiles.ts)).

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ History

_It took 187 commits to reach [`19121af`](https://github.com/667700996/Mk.02-React-WebStudio/commit/19121afd75c7b293d6a5fd585e7f426bd23b4e5c), in one line with no merges._

The table lists ten milestones, chosen from the 15 commits that have a message.

| Date | Commit | What changed |
| :-- | :-- | :-- |
| 2025-11-22 | [`5c9d802`](https://github.com/667700996/Mk.02-React-WebStudio/commit/5c9d8025) | First upload |
| 2025-12-04 | [`e896dd3`](https://github.com/667700996/Mk.02-React-WebStudio/commit/e896dd3c) | Build output ignored |
| 2026-10-08 | [`7a489a4`](https://github.com/667700996/Mk.02-React-WebStudio/commit/7a489a43) | Redesign as a systematic, minimal portfolio |
| 2026-10-08 | [`bc32858`](https://github.com/667700996/Mk.02-React-WebStudio/commit/bc328585) | Proof-of-craft layer: live vitals, instruments, transitions, playground |
| 2026-12-18 | [`a390b3d`](https://github.com/667700996/Mk.02-React-WebStudio/commit/a390b3d2) | Field and source surfaced in the interface |
| 2026-12-18 | [`33a1fca`](https://github.com/667700996/Mk.02-React-WebStudio/commit/33a1fcad) | Proof-in-code links, RSS feed, CI enabled |
| 2026-12-18 | [`2ee55be`](https://github.com/667700996/Mk.02-React-WebStudio/commit/2ee55be4) | WebGPU compute backend behind a shared renderer contract |
| 2026-12-18 | [`a0ad22f`](https://github.com/667700996/Mk.02-React-WebStudio/commit/a0ad22fe) | Benchmark harness; a quadratic scan in the lexer fixed |
| 2026-12-18 | [`394eae0`](https://github.com/667700996/Mk.02-React-WebStudio/commit/394eae0f) | Hardening across engines |
| 2026-12-18 | [`b1e146f`](https://github.com/667700996/Mk.02-React-WebStudio/commit/b1e146fa) | The four rendering paths on the colophon |

The other 172 commits have only `-` as their message: 129 from November and December 2025, 13 from 2026-07-31, 15 from October 2026 and 15 from December 2026.

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Roadmap

_What the site does not do yet is written down, beside the three areas the next work falls into._

### Known limits

- **Deployment.** The site is not deployed yet, so it runs only on a local copy ([Quick start](#-quick-start)). `SITE_URL` is therefore empty, and canonical links, the sitemap and social cards are left out ([Reference](#-reference)).
- **Contact delivery.** No webhook is configured, so the form opens a draft in the visitor's email app and the route answers 501 ([Contact API](#contact-api)).
- **GPU failures.** A failed WebGPU field restarts once, on WebGL2; if that fails too, the page goes on without it ([Failure handling](#failure-handling)).
- **Isolated stalls.** A tier that keeps stalling past 250&nbsp;ms, but never three frames in a row, is not stepped down ([A quality governor, not a guess](#a-quality-governor-not-a-guess)).
- **Test coverage.** The tests leave described behaviours uncovered in at least twelve areas ([Not tested](#not-tested)).
- **Shader debugger.** It runs the site's own shaders only, and its agreement with the GPU has been measured on one GPU and one software renderer ([A shader debugger on the CPU](#a-shader-debugger-on-the-cpu)).
- **Measurements.** Lighthouse, other devices, Firefox and Safari have not been measured ([Performance](#-performance)).

### Next

These things do not exist yet, by area:

- **Quality gates.**
  - axe-core in CI (today: a local audit)
  - Lighthouse budgets in CI (today: never run)
- **Delivery.**
  - a contact webhook (today: none is set, and the route answers 501)
  - an analytics provider (today: a DOM event stub)
  - observability and error reporting
- **Content engine.**
  - a CMS or authoring workflow
  - a series taxonomy
  - MDX components for callouts, charts and media

<details>
<summary><b>The same list as a board</b></summary>

<br>

The board shows every item of the list as a card:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeVariables':{'fontSize':'13px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','textColor':'#111112','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','cScale0':'#f4f4f2','cScale1':'#f4f4f2','cScale2':'#f4f4f2','cScale3':'#f4f4f2','cScale4':'#f4f4f2','cScale5':'#f4f4f2','cScaleLabel0':'#111112','cScaleLabel1':'#111112','cScaleLabel2':'#111112','cScaleLabel3':'#111112'}}}%%
kanban
  gates[Quality gates]
    g1[axe-core in CI<br/>today: a local audit]
    g2[Lighthouse budgets in CI<br/>today: never run]
  delivery[Delivery]
    d1[Contact webhook<br/>today: none is set]
    d2[Analytics provider<br/>today: a DOM event stub]
    d3[Observability<br/>and error reporting]
  content[Content engine]
    c1[CMS or authoring workflow]
    c2[Series taxonomy]
    c3[MDX components for<br/>callouts, charts and media]
```

<details>
<summary><b>Static image of this diagram</b></summary>

<br>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/roadmap-dark.svg"><img src="docs/media/diagrams/roadmap-light.svg" alt="Static image of the roadmap board: three columns of cards, Quality gates, Delivery and Content engine. The list before the board holds every card with its note on today's state"></picture>

</details>

</details>

The list draws on [`next-steps.md`](docs/next-steps.md), which also holds larger ideas. One item comes from checking the code instead: the contact delivery provider.

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ FAQ and troubleshooting

_If something does not work, start here: first-run problems come first, then questions about the field._

<details>
<summary><b><code>npm test</code> fails with <code>ERR_UNKNOWN_FILE_EXTENSION ".ts"</code></b></summary>

<br>

Your Node does not strip types by default; that needs 22.18+ or 23.6+ ([Installation](#-installation)). Install one of those (`node -v` to check).

</details>

<details>
<summary><b>The particle field does not appear</b></summary>

<br>

Check, in order:

- **Are you on the home page?** The field runs there, and a smaller one on `/trace`.
- **Is reduced motion on, or motion paused?** Then the field shows one still frame by design. **Play motion**, under the hero, undoes a pause.
- **Does the browser have WebGPU or WebGL2?** Without either, there is no field; the rest of the page works.
- **Is the browser idle yet?** The field starts once the browser is idle, or after 2.5&nbsp;s at most; if idle callbacks are missing, after a fixed 0.9&nbsp;s ([`Field.tsx`](src/components/Field.tsx)).

The HUD (<kbd>P</kbd>) shows a Field section with the backend and thread when the field runs, and none when neither backend is available. After a WebGPU failure the field starts again on WebGL2, and the section names the new backend; if that fails too, the field and the section disappear ([Failure handling](#failure-handling)). Reloading the page starts over with WebGPU.

</details>

<details>
<summary><b>The field drops to fewer particles during a screen recording</b></summary>

<br>

That is the governor doing its job. A screen recorder adds its own load to the machine, frames miss their budget, and the tier steps down. It happened while making this README's demo: at 2× density, with the recorder and other processes loading the machine, some recordings stepped down as far as 4,096 particles. The demo was therefore recorded at 1×, where the governor had room to step up instead.

</details>

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Glossary

_Each term is defined as this README uses it, in alphabetical order._

| Term | Meaning here |
| :-- | :-- |
| **Backoff** | The waiting time before a failed tier is retried: 2&nbsp;s after the first failure, doubling on each later one, up to 60&nbsp;s. |
| **Colophon** | The site's page about how it is built (`/colophon`), which runs its springs live and links each of the field's four paths. |
| **Compute shader** | A GPU program that is not tied to drawing; here, the WebGPU pass that moves every particle. |
| **Contour map** | A picture of a number over an area, with lines along which it is the same. |
| **Curl noise** | A velocity field taken as the curl of a noise potential, and so divergence-free. |
| **Damping ratio, ζ** | _c_ ÷ (2√(_km_)). Below 1 a spring overshoots; above 1 it creeps. |
| **Dynamic slice** | The part of one recorded run that a chosen value depends on. |
| **Fold** | A line along which the flow parts neighbours; in the literature, a ridge of the finite-time Lyapunov exponent. |
| **Governor** | The code that chooses the field's quality tier from measured frame times ([A quality governor, not a guess](#a-quality-governor-not-a-guess)). |
| **HUD** | The performance overlay, opened with <kbd>P</kbd>. |
| **Lane** | One of the four slots of a WebAssembly vector; here each holds a different particle. |
| **LCP · CLS · INP · TTFB** | Largest Contentful Paint · Cumulative Layout Shift · Interaction to Next Paint · Time to First Byte. |
| **`linear()`** | A CSS easing function made of straight segments between stops. |
| **Literate source** | Code rendered with its comments as prose beside it. |
| **LoAF** | Long Animation Frames, a browser API reporting frames that took over 50&nbsp;ms. |
| **Look-behind** | A check of the characters before the current position; the lexer uses one to tell a regex literal from a division. |
| **OffscreenCanvas** | A canvas whose drawing context lives in a worker. |
| **Oracle** | An independent way of computing the right answer, used by a test to check the real code. |
| **p10, p50, p90, p95, p99** | Percentiles; p90 is the value 90% of samples fall below. The governor uses p90 per window of 30 intervals and p10 over the last 240; the HUD shows p50 and p99 for the page and p95 for the field's own frames. |
| **Property test** | A test that checks a rule on many generated inputs instead of a few examples. |
| **RDP** | Ramer–Douglas–Peucker, which keeps adding the point farthest from a simplified curve until every point is within a tolerance of it. |
| **RK4** | The classical fourth-order Runge–Kutta method of numerical integration. |
| **Settling time** | The moment after which a spring's displacement and velocity both stay inside a small band around rest. |
| **Social card** (also called an OG image) | The image a link preview shows. Next.js generates one for each project, post and source module from `opengraph-image` routes; the other pages share one static image, and all of them need `SITE_URL` ([Data model and formats](#-data-model-and-formats)). |
| **Stop** | One point of a CSS `linear()` easing: an output value at a time percentage. |
| **Texel** | One pixel of a texture; here, of the 8-bit trail texture the particles are drawn into. |
| **Tier** | One of five quality levels, each a particle count and a resolution scale, that the governor moves between. |
| **Transform feedback** | WebGL2's way of writing vertex-shader outputs back into a buffer, used as a compute pass with rasterisation off. |
| **Twin** | The particle field as the CPU computes it, fed the same input as the GPU's. |
| **Type stripping** | Node running `.ts` files by erasing type annotations, with no compile step. |

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ The Mk series

Three projects by [Hwan](https://github.com/667700996), each built in a different stack to show one kind of engineering end to end.

- **Mk.01** · [SvelteKit WebStudio](https://github.com/667700996/Mk.01-SvelteKit-WebStudio)<br>
  <sub>SvelteKit&nbsp;2 · Svelte&nbsp;5 · WebGL2</sub><br>
  A design-engineering portfolio whose every lab runs on an engine written from scratch.
- **Mk.02** · [React WebStudio](https://github.com/667700996/Mk.02-React-WebStudio)<br>
  <sub>Next.js&nbsp;15 · React&nbsp;19 · WebGPU&nbsp;/&nbsp;WebGL2</sub><br>
  A design-engineering portfolio with a GPU particle field, springs compiled to CSS and source code you can read as prose.<br>
  ◆&nbsp;**you&nbsp;are&nbsp;here**
- **Mk.03** · [Rust SystemMonitor](https://github.com/667700996/Mk.03-Rust-SystemMonitor)<br>
  <sub>Rust&nbsp;2024 · ratatui</sub><br>
  A real-time system observatory for the terminal, with a memory.

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Licence and credits

_The code is open source under the MIT License, so it can be read, run and reused._

Released under the [MIT License](LICENSE), © 2025 [Hwan](https://github.com/667700996).

- **Built with.** [Next.js](https://nextjs.org), [React](https://react.dev), [Sass](https://sass-lang.com), [Shiki](https://shiki.style), [gray-matter](https://www.jsdelivr.com/package/npm/gray-matter), [next-mdx-remote](https://www.jsdelivr.com/package/npm/next-mdx-remote) and [rehype-pretty-code](https://rehype-pretty.pages.dev). The accessibility audit used [axe-core](https://www.deque.com/axe/).
- **Fonts.** [Geist and Geist Mono](https://vercel.com/font), under the SIL Open Font License 1.1 ([`OFL.txt`](src/assets/fonts/OFL.txt)).
- **Contact.** [hwan@onnuripg.com](mailto:hwan@onnuripg.com)
- **README art.** The banner is a drawing made for this README after the particle field on the site's home page.

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

<picture><source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/media/divider-mobile-dark.svg"><source media="(max-width: 600px)" srcset="docs/media/divider-mobile-light.svg"><source media="(prefers-color-scheme: dark)" srcset="docs/media/divider-dark.svg"><img src="docs/media/divider-light.svg" width="100%" alt=""></picture>

<div align="center">

<sub><b>Commonline</b> · Mk.02&nbsp;React&nbsp;WebStudio<br>Mk&nbsp;series&nbsp;№&nbsp;2&nbsp;of&nbsp;3 · MIT</sub><br>
<sub><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></sub>

</div>

[^gustavson]: Stefan Gustavson and Ashima Arts, 3D simplex noise (MIT), ported line for line to WGSL in [`wgsl.ts:31`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/wgsl.ts#L31) and condensed in GLSL in [`shaders.ts:30`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/shaders.ts#L30).
[^pcg]: PCG integer hashing, [`wgsl.ts:14`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/wgsl.ts#L14) and [`shaders.ts:12-16`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/shaders.ts#L12-L16), chosen over the classic `fract(sin(x) * 43758.5453)` trick for its precision on mobile GPUs.
[^rdp]: Ramer–Douglas–Peucker simplification with vertical error, [`spring.ts:140`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/spring.ts#L140).
[^vieta]: Vieta's formula (the product of the two roots equals the natural frequency squared) for the slow overdamped root, [`spring.ts:86-89`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/spring.ts#L86-L89).
[^rk4]: Classical fourth-order Runge–Kutta as an independent oracle, [`spring.test.ts:14`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/spring.test.ts#L14).
[^mulberry]: mulberry32, "a tiny, fast, well-distributed 32-bit PRNG", [`property.ts`](src/lib/property.ts).
[^tcp]: "The same idea as TCP congestion control", [`governor.ts`](src/lib/field/governor.ts).
[^cls]: "Largest session window (gaps < 1s, window < 5s), per the metric definition", [`vitals.ts:103`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L103).
