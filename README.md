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

**Commonline** is the portfolio of Hwan, and its main exhibit is a debugger for shaders, the programs that a GPU draws with. Give it one of yours, take hold of an edge in the picture and pull: it finds the number in your code that puts the edge under your hand, and writes it there. It also shows the number on every line at any pixel, any line as a picture, and on each sharp edge the line that makes it. Where a GPU runs out of digits it writes the shader anew with longer numbers, and goes on enlarging.

All this rests on a compiler written for this site, which runs in the browser. Its first subject is the site's own field of up to 65,536 particles. That shader runs a second time on the CPU, and the page foretells where a particle will be in two seconds and lets the GPU judge. The field exists in GLSL and in WGSL, the shader languages of WebGL2 and WebGPU, and the compiler proves, instead of testing, that both move every particle alike.

The site also holds three interface concepts, and every file of its source is a page to read. Its motion is spring physics, solved at build time and shipped as plain CSS. It is not deployed yet, but [four commands](#-quick-start) run it locally. Questions go to the [issues](https://github.com/667700996/Mk.02-React-WebStudio/issues).

## ◆ Demo

_Pull at the picture, and the code follows: the page works out which number in the shader has to change, and to what._

<div align="center">
<a href="docs/media/shader-demo-light.webp"><picture>
  <source media="(prefers-reduced-motion: reduce) and (max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/media/shader-still-mobile-dark.webp">
  <source media="(prefers-reduced-motion: reduce) and (max-width: 600px)" srcset="docs/media/shader-still-mobile-light.webp">
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/media/shader-still-dark.webp">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/shader-still-light.webp">
  <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="docs/media/shader-demo-mobile-dark.webp">
  <source media="(max-width: 600px)" srcset="docs/media/shader-demo-mobile-light.webp">
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/shader-demo-dark.webp">
  <img src="docs/media/shader-demo-light.webp" width="100%" alt="The page Debug a shader, in the view Drag. A ring with a line through it is drawn by a shader whose source stands beside it. The ring's upper edge is taken hold of and pulled down and up again: the ring shrinks and grows, and on line 15 the number 1.0 changes with it and ends at 1.11. Then the end of the line is pulled down and up, the line turns, and on line 14 the angle grows from 0.25 to more than 0.35">
</picture></a>
</div>

<p align="center"><sub>This is the page <code>/shader</code>. Pulling at the ring changes its radius on line 15; pulling at the line's end changes the angle on line 14. The clip plays once; open it, or reload the page, to see it again.</sub></p>

<details>
<summary><b>How the clip was made</b></summary>

<br>

The clip was recorded on 2026-12-31 from a production build in Chrome 159 on an Apple M4. The page is as visitors see it, cropped to the debugger, and runs at its own speed. A script moves the hand, so that both pulls fit into five seconds. The frames and the figures in them are as recorded. [Demo recording](docs/measurements.md#demo-recording) gives every step.

</details>

<p align="center">
<a href="#four-paths"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/particles-dark.svg"><img src="docs/media/metrics/particles-light.svg" width="134" alt="65,536 particles at the top quality tier, simulated on the GPU each frame"></picture></a>
<a href="#agreement"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/twin-dark.svg"><img src="docs/media/metrics/twin-light.svg" width="134" alt="0.001 px median distance between the GPU's particles and the CPU's, after 600 frames on an Apple M4"></picture></a>
<a href="#-quality-and-correctness"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/tests-dark.svg"><img src="docs/media/metrics/tests-light.svg" width="134" alt="674 tests, with 1,000 runs per property in CI"></picture></a>
<a href="#-accessibility"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/axe-dark.svg"><img src="docs/media/metrics/axe-light.svg" width="134" alt="0 accessibility violations found by an automated axe-core audit of 18 routes in both themes, at a 1440×900 viewport"></picture></a>
<a href="#bundle"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/js-dark.svg"><img src="docs/media/metrics/js-light.svg" width="134" alt="128.0 kB of gzipped JavaScript that the home page of the production build loads before the field starts; the field loads up to 12.5 kB more after first paint"></picture></a>
<a href="package.json"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/metrics/deps-dark.svg"><img src="docs/media/metrics/deps-light.svg" width="134" alt="8 npm runtime dependencies, dev dependencies aside, with no UI kit and no animation library"></picture></a>
</p>

<details>
<summary><b>Where each number comes from</b></summary>

<br>

- **65,536 particles.** The top tier of the [quality governor](#a-quality-governor-not-a-guess), simulated on the GPU each frame ([Four paths](#four-paths)).
- **0.001&nbsp;px from the GPU.** The median distance between the GPU's particles and the CPU's, after 600 frames from the same start on an Apple M4 ([Agreement](#agreement)).
- **674 tests.** `npm test` runs them all, and CI sets 1,000 runs per property ([Quality and correctness](#-quality-and-correctness)).
- **0 axe violations.** An automated axe-core audit covered 18 routes in both themes, at a 1440×900 viewport ([procedure](docs/measurements.md#accessibility-audit)).
- **128.0&nbsp;kB of home page JavaScript.** The gzip size of what the production build loads before the field starts; the field loads up to 12.5&nbsp;kB more after first paint ([Bundle](#bundle)).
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
<sub>[GPU&nbsp;particle&nbsp;field](#a-gpu-particle-field-off-the-main-thread)&nbsp;· [Shader&nbsp;debugger](#a-shader-debugger-on-the-cpu)&nbsp;· [Your&nbsp;own&nbsp;shader](#a-debugger-for-your-own-shader)&nbsp;· [A&nbsp;machine&nbsp;that&nbsp;proves&nbsp;a&nbsp;no](#a-machine-that-proves-a-no)&nbsp;· [A&nbsp;chip&nbsp;that&nbsp;cannot&nbsp;fail](#a-chip-that-cannot-fail)&nbsp;· [An&nbsp;optimiser&nbsp;on&nbsp;trial](#an-optimiser-on-trial)&nbsp;· [A&nbsp;picture&nbsp;without&nbsp;guessing](#a-picture-without-guessing)&nbsp;· [Quality&nbsp;governor](#a-quality-governor-not-a-guess)&nbsp;· [Springs&nbsp;compiled&nbsp;to&nbsp;CSS](#springs-compiled-to-css)&nbsp;· [Literate&nbsp;source](#literate-source)&nbsp;· [Instruments](#instruments)</sub>

◆&nbsp;**Check it**<br>
[Performance](#-performance)&nbsp;· [Quality&nbsp;and&nbsp;correctness](#-quality-and-correctness)&nbsp;· [Accessibility](#-accessibility)

◆&nbsp;**Behind it**<br>
[Design&nbsp;decisions](#-design-decisions)&nbsp;· [Lineage](#-lineage)&nbsp;· [Codebase](#-codebase)&nbsp;· [Development](#-development)&nbsp;· [History](#-history)&nbsp;· [Roadmap](#-roadmap)&nbsp;· [The&nbsp;Mk&nbsp;series](#-the-mk-series)&nbsp;· [Licence](#-licence-and-credits)

## ◆ At a glance

_Ten systems written for this site do the work, from the particle field to a picture that is proven pixel by pixel._

| Part | What it does |
| :-- | :-- |
| **GPU particle field** | Simulates up to 65,536 curl-noise particles by WebGPU compute or WebGL2 transform feedback, in a worker where the browser allows it. Without a GPU API the site compiles the same shaders to WebAssembly and draws the same picture on the processor.<br><sub>Source: [`src/lib/field`](src/lib/field) · Tests: [`loop.test.ts`](tests/loop.test.ts), [`software.test.ts`](tests/software.test.ts)</sub> |
| **Shader debugger** | Compiles the field's own GLSL and WGSL for the CPU, runs them in step with the GPU, foretells one particle's path, stops at a condition and says beforehand when, explains one pixel's colour, shows what any value was computed from, maps any value over the whole canvas, proves that both languages compute the same, differentiates the flow to show where it tears, puts a flow of the visitor's own in force, proves for each line the limits that no value can pass, and rewrites the shader in whole numbers so that every GPU gives the same bits. On a page of its own it takes a fragment shader of the visitor's, loops and all, changes its numbers to match when the picture is pulled at, and draws it up to four billion times as large, where a GPU's own numbers have long run out.<br><sub>Source: [`src/lib/shader`](src/lib/shader), [`src/lib/trace`](src/lib/trace) · Tests: [`shader.test.ts`](tests/shader.test.ts), [`trace.test.ts`](tests/trace.test.ts), [`picture.test.ts`](tests/picture.test.ts), [`faults.test.ts`](tests/faults.test.ts), [`write.test.ts`](tests/write.test.ts), [`prove.test.ts`](tests/prove.test.ts), [`derive.test.ts`](tests/derive.test.ts), [`folds.test.ts`](tests/folds.test.ts), [`law.test.ts`](tests/law.test.ts), [`exact.test.ts`](tests/exact.test.ts), [`watch.test.ts`](tests/watch.test.ts), [`ranges.test.ts`](tests/ranges.test.ts), [`fragment.test.ts`](tests/fragment.test.ts), [`edges.test.ts`](tests/edges.test.ts), [`handles.test.ts`](tests/handles.test.ts), [`pairs.test.ts`](tests/pairs.test.ts), [`loupe.test.ts`](tests/loupe.test.ts)</sub> |
| **Decision machine** | Answers questions with too many cases to try, with an example or with a proof that there is none. It learns a rule from every contradiction, two separate programs check its proofs, and the page draws the web of the question while the search goes through it.<br><sub>Source: [`src/decide`](src/decide), [`src/ground`](src/ground) · Tests: [`tests/decide`](tests/decide), [`tests/ground`](tests/ground)</sub> |
| **Chip prover** | Builds a chip from its text, gate by gate, and settles what it claims about itself: with the shortest inputs that break it, or with a proof that none ever will. Any value on the page can be asked why it is what it is.<br><sub>Source: [`src/silicon`](src/silicon) · Tests: [`tests/silicon`](tests/silicon)</sub> |
| **Proven optimiser** | Takes work out of a function step by step, and proves after each step that nothing has changed, for every input and however often its loops go round. A rule of the visitor's is used as well, and if it is wrong, the page finds the number that shows it.<br><sub>Source: [`src/compile`](src/compile) · Tests: [`tests/compile`](tests/compile)</sub> |
| **Proven plotter** | Draws where a formula is true, and proves for every pixel that there is a point in it or that there is none. What can neither be proven nor ruled out is left open and marked. The proof holds at any depth, far below what a processor's own numbers can tell apart. For curves made of whole powers and their quotients it settles the whole plane as well, and names every point at which one turns, crosses itself or meets another.<br><sub>Source: [`src/exact`](src/exact) · Tests: [`tests/exact`](tests/exact)</sub> |
| **Quality governor** | Chooses the particle count by timing real frames: it learns a frame budget from the fastest recent frames and backs off from a tier that failed.<br><sub>Source: [`governor.ts`](src/lib/field/governor.ts) · Tests: [`governor.test.ts`](tests/governor.test.ts)</sub> |
| **Springs → CSS** | Solves damped springs in closed form at build time and prints them as CSS `linear()` easings, so no animation JavaScript runs per frame.<br><sub>Source: [`spring.ts`](src/lib/spring.ts) · Tests: [`spring.test.ts`](tests/spring.test.ts)</sub> |
| **Literate source** | Reads every file of the site with a TypeScript parser and a linker of its own, and typesets it as prose beside code. A name leads to its definition and says how often it is used. One press runs a real test of the file in a JavaScript machine of its own, and every line shows its value at any moment. Ask *Why?*, and it leads from there back to where the value began. Ask *What if?*, and the test runs again with something else in the place of a value, beside the run as it was.<br><sub>Source: [`src/mirror`](src/mirror), [`src/atlas`](src/atlas) · Tests: [`tests/mirror`](tests/mirror), [`tests/atlas`](tests/atlas)</sub> |
| **Instruments** | Shows a HUD with the Web Vitals and a frame histogram of your own visit, a fuzzy command menu and a layout grid.<br><sub>Source: [`vitals.ts`](src/lib/vitals.ts) · Tests: [`vitals.test.ts`](tests/vitals.test.ts), [`fuzzy.test.ts`](tests/fuzzy.test.ts)</sub> |

The site also holds three concept case studies. It can publish posts with an RSS feed too, but it has none, so its Insights page stays out of the menus. Unfamiliar terms are in the [Glossary](#-glossary).

### Hard problems, and what solved them

The code had to solve fifteen problems; each entry gives the fix and where to check it. The [Deep dives](#-deep-dives) tell the longer story.

- **A port of a shader is a different program.** The same formula in ordinary JavaScript numbers soon moves the particles elsewhere, because a GPU rounds to 32 bits. So the shader itself is compiled. Code: [`interpret.ts`](src/lib/shader/interpret.ts) · [A shader debugger on the CPU](#a-shader-debugger-on-the-cpu)
- **No two makes of GPU need to round alike.** So a result cannot be printed in advance, unless the shader has no floats. The compiler rewrites it in whole numbers, floating point included, and the run then ends at the same checksum on the GPU as on the processor. Code: [`exact.ts`](src/lib/shader/exact.ts) · [The same bits on every GPU](#exact)
- **An optimiser may be wrong for one number in four billion.** So none of its steps is believed. Somebody who knows nothing of the step compares the two programs, guesses what stays equal from one round of a loop to the next, and proves it for every input. Code: [`same.ts`](src/compile/proof/same.ts) · [An optimiser on trial](#an-optimiser-on-trial)
- **A year without an accident proves nothing.** So the shader is run once with everything it could be given, rounded as badly as WGSL allows. The limits that come out lead back to where they started, and hence no particle can get lost for 4.2 years. Programs written against the first version of that proof broke it in four ways, and now stand among its tests. Code: [`ranges.ts`](src/lib/shader/ranges.ts) · [What can never happen](#limits)
- **A GPU shows a colour and never how it came about.** So one call is put into the visitor's text, and the GPU's own compiler draws any line, in any round of its loop, over the whole picture. The interpreter gives every line at one pixel, and both must meet there. Code: [`overhear.ts`](src/lib/trace/overhear.ts) · [A debugger for your own shader](#a-debugger-for-your-own-shader)
- **Two pixels never differ in one thing alone.** Side by side, the runs of two pixels disagree in nearly every number, so a comparison does not say why there is an edge between them. The page moves the two together until all numbers agree except the decisions. Then it flips these one after the other and sees which one the edge hangs on. Code: [`edges.ts`](src/lib/trace/edges.ts) · [What makes an edge](#edges)
- **A picture does not say which number it is made of.** Someone who pulls at an edge wants it under the hand, and dozens of numbers in the text may have a part in it. So each is turned a little and the edge looked for again. Those that move it are compared by how much else they change, and the best is moved on until the edge lies under the hand, 60 pictures a second. Code: [`handles.ts`](src/lib/trace/handles.ts) · [Pull, and the code follows](#drag)
- **The compiler takes the correction for a mistake.** Two floats can stand for one number of 48 bits, and the second one is the first one's rounding error: `(a - (s - b)) + …`. By the rules of school that is zero, and Apple's compiler goes by them and drops it. So every result has its bits flipped by a number that comes from outside. It is always 0, but no compiler can know that. Code: [`pairs.ts`](src/lib/shader/pairs.ts) · [Past the end of a float](#zoom)
- **A machine without a GPU API has nothing to run a shader on.** So the site's compiler turns its shaders into WebAssembly, and what a GPU does between them is written out by hand. The result is held byte for byte to the interpreter. Code: [`software.ts`](src/lib/field/software.ts) · [Without a GPU](#without-a-gpu)
- **A canvas keeps the first kind of context it gives out.** WebGPU claims the canvas only after a device and every pipeline exist, so a refusal before then still leaves the canvas free for WebGL2. One gap remains, a throw after the claim, and then the page starts again on a fresh canvas. Code: [`webgpu.ts`](src/lib/field/webgpu.ts) · [A GPU particle field, off the main thread](#a-gpu-particle-field-off-the-main-thread)
- **An 8-bit texel (one pixel of the trail texture) multiplied by 0.962 each frame never reaches zero.** It rounds back to where it was, so a fixed floor is subtracted each frame as well. Code: [`backend.ts`](src/lib/field/backend.ts) · [A GPU particle field, off the main thread](#a-gpu-particle-field-off-the-main-thread)
- **A slow device looks like a slow display.** A steady 30&nbsp;fps counts as a 30&nbsp;Hz display only while the GPU is idle. Test: [a steady 30&nbsp;fps cannot redefine the budget](tests/governor.test.ts) · [A quality governor, not a guess](#a-quality-governor-not-a-guess)
- **The textbook overdamped root cancels to zero at large damping ratios.** Vieta's formula gives it without the cancellation. Code: [`spring.ts:86-89`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/spring.ts#L86-L89) · [Springs compiled to CSS](#springs-compiled-to-css)
- **Two decimals of a percentage in `linear()` cannot resolve 1&nbsp;ms on a long curve.** A property run found a 17.7&nbsp;s spring whose progress was 0.0066 off; precision now scales with duration. Commit: [`394eae0`](https://github.com/667700996/Mk.02-React-WebStudio/commit/394eae0f) · [Springs compiled to CSS](#springs-compiled-to-css)
- **A `//` inside a shader string is code, not a comment.** Only a parser can always tell the two apart, because a slash may also divide or begin a pattern. So the site has one of its own for TypeScript, and the tests hold every token of the repository against TypeScript's ([Literate source](#literate-source)).

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Why

_You do not have to believe this portfolio: you can measure it, read it and test it while it runs._

Each reason names the place to check it, on a local copy ([Quick start](#-quick-start)).

- **It shows its working.** `/trace` follows one particle through the shader, value by value, and draws where it will go. The GPU's memory is read back twice a second, and the page prints by how much the forecast missed on your machine. Name a condition, and it says when that will come true and stops there. Ask about a pixel instead, and it lists the particles whose ink is in it. Choose "Limits", and it proves which values no particle can ever reach. Write another flow, and all of this goes on with yours ([A shader debugger on the CPU](#a-shader-debugger-on-the-cpu)).
- **It works on your code too.** Paste a fragment shader into `/shader`, choose a pixel and read every line's value there, or ask the picture which line makes each of its edges ([A debugger for your own shader](#a-debugger-for-your-own-shader)).
- **It sizes itself to your machine.** The home page carries from 4,096 to 65,536 particles, and the count follows the frames your machine delivers. Press <kbd>P</kbd> and watch it change ([A quality governor, not a guess](#a-quality-governor-not-a-guess)).
- **Its source is part of the site.** `/source` has a page for every file, shaders included, made from the files on disk. Point at a name to see what it is, or follow it to its definition. Press *Run it*, and a test runs beside the code, with the value of every line. Press *Why?*, and the page shows where a value came from, step by step, across files. Press *What if?*, write down another value, and see what would have become of it ([Literate source](#literate-source)).
- **You can try to break it.** `/source/trace-faults` lets you change the simulation's WGSL and looks for a particle that moves differently than in the GLSL. It then cuts that particle down to the simplest one that still does ([Property tests without a framework](#property-tests-without-a-framework)).
- **Its motion is solved, not scripted.** Each spring has an exact solution, compiled to a CSS `linear()` easing, and an independent RK4 integrator checks it. The colophon at `/colophon` plots every curve beside its stops ([Springs compiled to CSS](#springs-compiled-to-css)).
- **Its renderer can be swapped while you watch.** Two complete GPU backends and one that needs no GPU sit behind one interface. Open `/?field=webgl2` or `/?field=wasm`, then compare the HUD's rows for GPU or CPU time and frame p95 ([Usage](#-usage)).
- **It stays light, and its claims come with their checks.** The site has 8 runtime dependencies, no UI kit and no animation library ([`package.json`](package.json), [Performance](#-performance)). `npm test` runs 674 tests, and a failing property prints the seed that replays it.

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Gallery

_These are the pages a visitor sees, captured from the production build in both themes._

The screenshots are 1440 pixels wide at 2× density, and GitHub shows the set that matches your theme. Select a screenshot to open it at full size, in the light theme.

<table>
  <tr>
    <td colspan="2" valign="top"><a href="docs/media/trace-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/trace-dark.webp"><img src="docs/media/trace-light.webp" width="100%" alt="Shader debugger: the particle field with one particle's path in orange on the left, the WGSL source on the right with the value of each line, and the lines that one value does not depend on dimmed"></picture></a><br><sub><b>Trace.</b> <code>/trace</code>, paused on one value: the marked lines are what it was computed from, and the others are dimmed.</sub></td>
  </tr>
  <tr>
    <td colspan="2" valign="top"><a href="docs/media/shader-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/shader-dark.webp"><img src="docs/media/shader-light.webp" width="100%" alt="Debug a shader: the mark, a ring with a line through it, coloured by its surface normals on the left, and the GLSL with the value of every line at one pixel on the right"></picture></a><br><sub><b>Debug a shader.</b> <code>/shader</code>, with one line of a visitor’s shader as the picture and every line’s value at the marked pixel.</sub></td>
  </tr>
  <tr>
    <td colspan="2" valign="top"><a href="docs/media/shader-zoom-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/shader-zoom-dark.webp"><img src="docs/media/shader-zoom-light.webp" width="100%" alt="The view Zoom, two million times as close to the edge of the Mandelbrot set. Left of a seam the picture consists of coarse squares of one colour, marked 32 bits; right of it, marked 48 bits, fine spirals and branches are sharp to the last pixel. Below stands: in 32 bits the 1,078 columns share 17 places; line 12 loses the digits"></picture></a><br><sub><b>Zoom.</b> One shader on one GPU, two million times as large. On the left it runs as written; on the right the page has rewritten it to use <a href="#zoom">two floats for each number</a>.</sub></td>
  </tr>
  <tr>
    <td colspan="2" valign="top"><a href="docs/media/decide-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/decide-dark.webp"><img src="docs/media/decide-light.webp" width="100%" alt="Is it possible? On the left the question whether the numbers from 1 to 44 can get four colours so that a + b = c is never of one colour, and the answer Yes. On the right its web: four balls of dots, one for each colour, tied to each other by bundles of lines"></picture></a><br><sub><b>Is it possible?</b> <code>/decide</code>, with a question that falls into four balls by itself, one for each colour. Nobody drew them: only the pulls of the clauses did.</sub></td>
  </tr>
  <tr>
    <td colspan="2" valign="top"><a href="docs/media/silicon-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/silicon-dark.webp"><img src="docs/media/silicon-light.webp" width="100%" alt="Can it fail? On the left the text of a lock as a chip, with the words that had a part in it lit, and the answer Yes, at tick 11. On the right eleven sheets of gates one behind the other, with everything that led to the open lock in orange, above a table of what each register held at every tick"></picture></a><br><sub><b>Can it fail?</b> <code>/silicon</code>, with a lock that says it never opens. One sheet is one tick, and orange is all that had to happen for the lock to open at the eleventh.</sub></td>
  </tr>
  <tr>
    <td colspan="2" valign="top"><a href="docs/media/compile-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/compile-dark.webp"><img src="docs/media/compile-light.webp" width="100%" alt="Is it still the same? On the left a function that adds up the shades of a picture in two loops, and the numbers it is run with. On the right the answer Yes, always, and a row of bars that go down like stairs from 5,682 to 2,238, one for each step of the optimiser. Below them the program after the second step: two lines have left the loops and are marked, and the line that they came from is struck through"></picture></a><br><sub><b>Is it still the same?</b> <code>/compile</code>, with a function after the second of five steps. A bar is the work that is left, and a full dot is a proof for all 2⁹⁶ inputs.</sub></td>
  </tr>
  <tr>
    <td colspan="2" valign="top"><a href="docs/media/exact-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/exact-dark.webp"><img src="docs/media/exact-light.webp" width="100%" alt="Where is it true? Above, the formula exp(sin(x) + cos(y)) = sin(exp(x + y)). Its picture: closed curves on the left that come closer and closer towards the upper right, until many of them run through every pixel and whole diamonds are filled. Their borders are orange, where the usual way of drawing leaves pixels out"></picture></a><br><sub><b>Where is it true?</b> <code>/exact</code>, with lines that crowd together until hundreds run through one pixel. Orange is what the usual way of drawing leaves out.</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><a href="docs/media/trace-pixel-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/trace-pixel-dark.webp"><img src="docs/media/trace-pixel-light.webp" alt="Shader debugger asked about a pixel: two enlarged windows of 11 by 11 pixels, one from the GPU and one redrawn on the CPU, 121 of 121 identical, above a list of the particles whose ink the pixel holds; on the right the shader that coloured it, with its values"></picture></a><br><sub><b>One pixel.</b> The GPU’s pixels beside the same ones drawn again on the CPU, and whose ink the marked one holds.</sub></td>
    <td width="50%" valign="top"><a href="docs/media/source-break-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/source-break-dark.webp"><img src="docs/media/source-break-light.webp" alt="Break the shader: one changed token in the WGSL, the line where the first value differs, the simplest particle that shows it, and below them the whole computation as a graph, with everything the change reaches in orange"></picture></a><br><sub><b>Break the shader.</b> One changed token, the simplest particle that gives it away, and every number it reaches in orange.</sub></td>
  </tr>
  <tr>
    <td width="50%" valign="top"><a href="docs/media/home-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/home-dark.webp"><img src="docs/media/home-light.webp" alt="Home page: the headline “Make complexity feel inevitable.” over a faint particle field, a status row, the field caption (65,536 particles, WebGPU compute, off main thread, GPU time) beside a Pause motion button, and below them the line of code that moves the particles, with its numbers underlined to be pulled"></picture></a><br><sub><b>Home.</b> The particle field runs behind the headline, and its caption reports the backend, the thread and the GPU time. The button beside it pauses all motion.</sub></td>
    <td width="50%" valign="top"><a href="docs/media/hud-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/hud-dark.webp"><img src="docs/media/hud-light.webp" alt="Home page with the performance HUD open: frame interval p50 16.7 ms and p99 16.8 ms, LCP about 200 ms or less, CLS below 0.01, JS 143 kB; field: WebGPU in the worker, 65,536 particles, a 2880×1686 buffer, a GPU time of a few milliseconds, p95 about 16.7 ms"></picture></a><br><sub><b>HUD (<kbd>P</kbd>).</b> Frame histogram, Web Vitals for this visit, and field telemetry.</sub></td>
  </tr>
  <tr>
    <td valign="top"><a href="docs/media/command-menu-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/command-menu-dark.webp"><img src="docs/media/command-menu-light.webp" alt="Command menu open with the query “gov”, showing the source module “Quality governor”, the action “Toggle layout grid” and the page “Colophon”, grouped by Source, Actions and Navigate"></picture></a><br><sub><b>Command menu (<kbd>⌘</kbd>+<kbd>K</kbd>).</b> Fuzzy ranking across source modules, actions and pages.</sub></td>
    <td valign="top"><a href="docs/media/home-work-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/home-work-dark.webp"><img src="docs/media/home-work-light.webp" alt="Selected work section: “Three systems. Three kinds of complexity.” with the HALO orbital artwork and its case-study summary"></picture></a><br><sub><b>Selected work.</b> Three concept case studies, each with its own generative artwork.</sub></td>
  </tr>
  <tr>
    <td valign="top"><a href="docs/media/case-study-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/case-study-dark.webp"><img src="docs/media/case-study-light.webp" alt="HALO case study: a spatial mission interface with orbits drawn around a central body and a labelled object OBJ-07"></picture></a><br><sub><b>Case study.</b> <kbd>←</kbd> / <kbd>→</kbd> step between cases with shared-element view transitions.</sub></td>
    <td valign="top"><a href="docs/media/source-module-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/source-module-dark.webp"><img src="docs/media/source-module-light.webp" alt="Source page of squares.ts after one of its tests has run: prose on the left, TypeScript on the right with the value of each line beside it. Line 78 is marked, with the new value 2 beside the old value 1 struck through. The panel below asks what if it had been it + 1, and answers that the test would fail"></picture></a><br><sub><b>Literate source.</b> <code>/source/exact-formula-squares</code>, rendered from the file on disk at build time. One of its tests has run in the page, and <i>What if?</i> has run it again with one value changed.</sub></td>
  </tr>
  <tr>
    <td valign="top"><a href="docs/media/colophon-springs-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/colophon-springs-dark.webp"><img src="docs/media/colophon-springs-light.webp" alt="Colophon section “Springs, compiled to CSS” with three plotted springs, Snappy, Gentle and Bouncy, each with stiffness, damping, mass, damping ratio, settling time, overshoot and stop count"></picture></a><br><sub><b>Colophon: springs.</b> Each token plotted from its closed form, with its <code>linear()</code> stops.</sub></td>
    <td valign="top"><a href="docs/media/colophon-field-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/colophon-field-dark.webp"><img src="docs/media/colophon-field-light.webp" alt="Colophon section “Five ways to draw, one picture.”: a table of the five paths, WebGPU or WebGL2 in a worker or on the main thread, and WebAssembly without a GPU, with the simulation each uses, when each is taken, and a Run link for each"></picture></a><br><sub><b>Colophon: field.</b> Five rendering paths, each one link away.</sub></td>
  </tr>
</table>

<details>
<summary><b>Four more: the source index, the System section, About and the contact page</b></summary>

<br>

<table>
  <tr>
    <td width="50%" valign="top"><a href="docs/media/source-index-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/source-index-dark.webp"><img src="docs/media/source-index-light.webp" alt="Source page: under the headline “Read the code like an essay.” and a search field stands the map, with every file a dot in the column of its system; the file under the pointer is ringed, the files it needs are orange, those that need it are black, and a card below says what it is"></picture></a><br><sub><b>Source map.</b> Every file is a dot and every import a line. What the pointed-at file needs is orange, and what needs it is black.</sub></td>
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

The tests need Node 22.18+ or 23.6+, and the particle field takes WebGPU, WebGL2 or, without a GPU, WebAssembly ([Installation](#-installation)).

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

_Those commands need Node, npm and a network; the field takes whatever the browser has to offer._

- **Node 22.18+ or 23.6+.** `npm test` and `npm run bench` run TypeScript directly through Node's type stripping (the commands are under [Reference](#-reference)). Next.js 15.5 itself needs only Node 18.18+, so `npm run dev` may work on older versions while the tests do not. CI uses Node 22, and `package.json` declares the same range in its `engines` field.
- **npm.** The lockfile is `package-lock.json`, and `npm ci` reproduces its exact tree, as CI does.
- **No network during `next build`.** The Geist fonts of the pages and the social cards are files in [`src/assets/fonts/`](src/assets/fonts), so the build fetches nothing. On 2026-12-29 a build with an empty `.next/` and outgoing web traffic blocked ran to the end.
- **For the field, a browser with WebGPU or WebGL2, or one with WebAssembly SIMD.** The last also has to let a worker draw on a canvas. Where none of these runs, the page is complete and the field is absent.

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
| Arrow keys, <kbd>Home</kbd>, <kbd>End</kbd> | On the sliders of `/trace` and `/shader`: step through the shader's statements or the rounds of a loop, or jump to the first or last |
| Arrow keys, further with <kbd>Shift</kbd> | On the picture of `/shader` or `/trace`: move on to another pixel or particle, or drop a ring elsewhere |
| <kbd>Enter</kbd>, arrow keys, <kbd>Esc</kbd> | On the picture of `/shader`, in "Drag": take hold of the nearest edge, pull it by a pixel or, with <kbd>Shift</kbd>, by ten, and let go |
| <kbd>Enter</kbd>, arrow keys, <kbd>Esc</kbd> | On the picture of `/shader`, in "Zoom": go eight times as close to the marked pixel, choose another, and step back |
| Arrow keys | In the theme switch, the artwork playground or the language switch of `/trace`: move within the group |
| <kbd>Esc</kbd> | In the mobile navigation: close the menu |

<kbd>/</kbd>, <kbd>P</kbd>, <kbd>G</kbd> and the case-study arrows stay quiet while you type, while a dialog is open, and inside a radio group, listbox or slider ([`isTypingContext`](src/lib/keyboard.ts)); <kbd>⌘</kbd>+<kbd>K</kbd> and <kbd>Ctrl</kbd>+<kbd>K</kbd> work everywhere, and close the menu when it is open. Letter shortcuts also work on non-Latin keyboard layouts, because they fall back to the physical key ([`keyboard.test.ts`](tests/keyboard.test.ts)).

Two actions in the command menu change how the site behaves, and both choices last until they are undone:

- **Pause motion.** It stops everything that moves by itself, as the button under the hero and in every footer does ([Accessibility](#-accessibility)).
- **Turn off single-key shortcuts.** It silences <kbd>/</kbd>, <kbd>P</kbd> and <kbd>G</kbd>; <kbd>⌘</kbd>+<kbd>K</kbd> and <kbd>Ctrl</kbd>+<kbd>K</kbd> still open the menu.

The query string chooses the field's path:

- **`/`.** WebGPU if available, else WebGL2; in a worker if the canvas can be transferred to one, else on the main thread. If neither API is there, WebAssembly in a worker.
- **`/?field=webgpu`.** WebGPU first, the default order.
- **`/?field=webgl2`.** WebGL2, in the worker.
- **`/?field=main`.** The default API, on the main thread.
- **`/?field=webgl2,main`.** WebGL2, on the main thread.
- **`/?field=wasm`.** No GPU at all: the same shaders as WebAssembly, always in a worker.

Six pages are workshops of their own:

- **`/trace`.** The debugger of the site's own shaders. `/trace?field=webgl2` compares with WebGL2, and `/trace?field=cpu` leaves the GPU out and draws what the CPU computes. Further down, "Run it here" compares your GPU with the processor, bit by bit ([The same bits on every GPU](#exact)).
- **`/shader`.** The debugger for a fragment shader of your own. "Edges" stops the picture and writes on each edge the number of the line that makes it. In "Drag" you pull at the picture, and the code changes to match. In "Zoom" a click goes closer, as do two fingers, and a drag moves the picture. "Copy link" puts the shader behind the `#`, which a browser does not send to a server ([A debugger for your own shader](#a-debugger-for-your-own-shader)).
- **`/decide`.** Questions with too many cases to try. Choose one, change its numbers, and turn its web while the search runs ([A machine that proves a no](#a-machine-that-proves-a-no)).
- **`/silicon`.** Chips as text. Change a word, and the claims are settled again. Click a number or a gate to see what made it so, and change what went in ([A chip that cannot fail](#a-chip-that-cannot-fail)).
- **`/compile`.** A function as text, and what an optimiser makes of it. Choose a step to see which lines changed and how that is proven, and give it numbers to run with. Below stands a rule of your own, with the types that it is true for. A link carries both ([An optimiser on trial](#an-optimiser-on-trial)).
- **`/exact`.** A formula in x and y, and where it is true. Click a pixel for its proof, drag the plane, or fall into a pixel until it is 10⁻⁴⁰ wide. Below, a curve made of whole powers, or of quotients of them, is settled in the whole plane ([A picture without guessing](#a-picture-without-guessing)).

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

The messages are typed in [`protocol.ts`](src/lib/field/protocol.ts). At boot the field waits until the browser is idle, so it does not compete with first paint; a worker that finds no GPU context reports unsupported, and the page tries the main thread, then a worker without a GPU. A renderer that fails later reports failed ([Failure handling](#failure-handling)).

<details>
<summary><b>Boot sequence, step by step</b></summary>

<br>

The sequence follows one boot, from the hydrated page to the first frames, with the fallback to the main thread:

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/boot-sequence-dark.svg"><img src="docs/media/diagrams/boot-sequence-light.svg" width="100%" alt="Boot sequence: the page waits for idle and transfers an OffscreenCanvas to the worker, which starts WebGPU or WebGL2 and reports ready, stats and tiers. If it reports unsupported, the page tries again on the main thread, and then in a worker without a GPU"></picture>

</details>

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Deep dives

_Each system is taken apart in the same order: why it exists, how it works, what it costs and where it stops._

- [**A GPU particle field, off the main thread**](#a-gpu-particle-field-off-the-main-thread): up to 65,536 particles, simulated and drawn on the GPU, or without one.
- [**A shader debugger on the CPU**](#a-shader-debugger-on-the-cpu): the same shader, compiled again to foretell and explain one particle.
- [**A debugger for your own shader**](#a-debugger-for-your-own-shader): any line of a pasted fragment shader, as a number and as a picture.
- [**A machine that proves a no**](#a-machine-that-proves-a-no): yes with an example, or no with a proof that two other programs check.
- [**A chip that cannot fail**](#a-chip-that-cannot-fail): a hardware language whose claims are broken or proven for ever.
- [**An optimiser on trial**](#an-optimiser-on-trial): an optimiser takes work out of a function, and each step is proven for every input.
- [**A picture without guessing**](#a-picture-without-guessing): a formula drawn with a proof for every pixel.
- [**A quality governor, not a guess**](#a-quality-governor-not-a-guess): the particle count, set by timing real frames.
- [**Springs compiled to CSS**](#springs-compiled-to-css): exact spring physics, shipped as `linear()` easings.
- [**Literate source**](#literate-source): the site's own code as pages, read and run by its own parser and machine, with a value beside every line.
- [**Instruments**](#instruments): a HUD, a command menu and a layout grid.

### A GPU particle field, off the main thread

_Up to 65,536 particles are simulated and drawn entirely on the GPU, by WebGPU or WebGL2, in a worker where the browser allows one; where there is no GPU, the same shaders run on the processor._

**Source.** [`wgsl.ts`](src/lib/field/wgsl.ts) · [`webgpu.ts`](src/lib/field/webgpu.ts) · [`shaders.ts`](src/lib/field/shaders.ts) · [`renderer.ts`](src/lib/field/renderer.ts) · [`loop.ts`](src/lib/field/loop.ts) · [`select.ts`](src/lib/field/select.ts) · [`attempts.ts`](src/lib/field/attempts.ts) · [`software.ts`](src/lib/field/software.ts) · [`Field.tsx`](src/components/Field.tsx) · [`field-uniforms.md`](docs/field-uniforms.md)<br>
**Tests.** [`loop.test.ts`](tests/loop.test.ts) · [`software.test.ts`](tests/software.test.ts)

The flowchart shows how the field chooses a thread and an API:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart TD
  accTitle: How the field chooses a thread and an API
  accDescr: After idle, use a worker if OffscreenCanvas transfer is available, then try WebGPU unless WebGL2 is forced; any WebGPU refusal falls back to WebGL2; a worker with no GPU context, or one that cannot start, hands over to the main thread; when no thread has a GPU, a worker runs the same shaders as WebAssembly; only if that is impossible too is the field absent.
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
  gl -- "no context" --> retry{{"in the<br/>worker?"}}
  retry -- yes --> main
  retry -- no --> wasm["no GPU: a worker,<br/>the shaders as<br/>WebAssembly"]:::soft
  wasm -- ok --> run
  wasm -- "cannot run" --> none(["field absent,<br/>page complete"])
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
\vec{v} &\leftarrow \vec{v}+f\,(2.4\,\vec{d}^{\,\perp}-0.6\,\vec{d}+0.35\,\vec{v}_{\text{pointer}})
\end{aligned}
```

The −0.6&nbsp;_d_ term is a deliberate pull inwards, so near the pointer the flow is not divergence-free: particles gather into the whirl and make it visible. A pointer that rests keeps three tenths of its strength. With all of it, every particle around would end up there after a while ([`pointer.ts`](src/lib/field/pointer.ts)). A finger on the field stirs it too, and scrolling stays the page's own ([`Field.tsx`](src/components/Field.tsx)).

**The line in your hands.** Under the field of the home page stands the line that it runs on, the potential _ψ_ of above, and its six numbers can be dragged. Each change is compiled on the page, written in WGSL and GLSL, proved the same in both and put in force between two frames, without a break in the picture. That takes about 31&nbsp;ms of processor time, and the proof 21&nbsp;ms of it. The simple way to compare two shaders, sending the same random particles through both, takes 182&nbsp;ms for 20,000 of them and proves nothing ([Measurements](docs/measurements.md#a-line-of-the-field)). The address of the page keeps the line ([`FieldLine.tsx`](src/components/FieldLine.tsx), [`flowLine.ts`](src/lib/flowLine.ts)). How a flow is checked before it runs stands under [A flow of your own](#own-flow).

**Lifetime, respawn and accent particles.** A particle lives at most 5 to 11&nbsp;seconds; one that drifts out of the frame respawns sooner. Each particle lives `mix(5, 11, fract(seed * 7.31))` seconds, then respawns at a PCG-hashed position[^pcg]; so does any particle that drifts more than 2% outside the frame ([`wgsl.ts:105-145`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/wgsl.ts#L105-L145), [`shaders.ts:117-157`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/shaders.ts#L117-L157)).

About 0.6% of particles are drawn in the accent colour, 1.6 times the size and three times the ink, and every particle fades in over the first 12% of its life and out over the last 22% ([`wgsl.ts:175-192`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/wgsl.ts#L175-L192)).

**Trails.** They come from persistence, not geometry. Every frame dims the previous one by a per-second factor _p_&nbsp;=&nbsp;0.1 and subtracts a floor ([`backend.ts`](src/lib/field/backend.ts); the GLSL repeats the literal, [`shaders.ts:235`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/shaders.ts#L235)):

```math
c'=\max\!\left(c\cdot p^{\,\Delta t}-\tfrac{1.5}{255},\;0\right)
```

Raising _p_ to Δt makes the multiplicative part the same per second at any frame rate down to 20&nbsp;fps, below which the loop caps Δt at 1/20&nbsp;s. Multiplication alone, though, stalls in an 8-bit target: one 60&nbsp;Hz frame multiplies by 0.1^(1/60)&nbsp;≈&nbsp;0.962. Here 1/255&nbsp;×&nbsp;0.962 rounds back to 1/255, so ghosts would never clear. The floor fixes that.

**Ink.** The ink per particle is scaled by on-screen density _ρ_, particles per CSS pixel, so a field with more particles per CSS pixel gives each one less ink. The law leaves out point size, which grows with the drawing buffer, so it does not equalise darkness across screens. The cap of 0.34 stops very sparse fields from getting heavy ink ([`loop.ts`](src/lib/field/loop.ts)):

```math
\begin{aligned}
\text{opacity} &= \min\!\left(0.34,\;0.2\left(\frac{\rho_{\text{ref}}}{\rho}\right)^{0.75}\right) \\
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

**Choosing a path.** A canvas accepts one kind of context for its whole life, so WebGPU claims the canvas only once a device and every pipeline exist, and any refusal before then falls back to WebGL2. The one gap is a throw after the claim, while configuring the WebGPU context or filling the first buffer. Then, as after any attempt that never got to run, the page goes on with a fresh canvas ([`Field.tsx`](src/components/Field.tsx)). The order of the two APIs is in [`select.ts`](src/lib/field/select.ts), and what follows a failure in [`attempts.ts`](src/lib/field/attempts.ts). That is a pure function, and a test walks every way through it: nothing is tried twice, and the last attempt is always the one without a GPU.

<a id="failure-handling"></a>**Failure handling.** A lost WebGPU device is replaced: a new one is requested and every resource rebuilt ([`webgpu.ts`](src/lib/field/webgpu.ts)). The WebGL2 renderer asks for a restore of a lost context and rebuilds after it ([`renderer.ts`](src/lib/field/renderer.ts)). The drawing buffer is also clamped to the largest size each API allows.

A rebuild counts only once frames keep arriving, because in headless Chrome&nbsp;159 a WebGPU canvas in a worker stopped a few frames after a crash of the GPU process, with no error. If they stop, if no replacement device is granted, or on any other WebGPU runtime error, the loop ends and reports `failed`. The page then starts the field again on WebGL2, on a fresh canvas in the same thread. A WebGL2 context that is not given back within 5&nbsp;s counts as lost too, because a browser that has seen too many crashes refuses without a word. After that the field goes on without a GPU.

This was checked in Chrome 159: with the GPU process crashed three times, the field went from WebGPU to WebGL2 and from there to WebAssembly. A crash with and without a replacement device was tried as well, and an injected error.

<a id="without-a-gpu"></a>**Without a GPU.** Graphics acceleration can be switched off, or the driver be on a blocklist. The browser then has neither API, and usually nothing would be left to draw with. This site has a compiler for its own shaders, built for the [debugger](#a-shader-debugger-on-the-cpu), so it can bring its own GPU: [`software.ts`](src/lib/field/software.ts) compiles the four GLSL shaders to one WebAssembly module and writes out by hand what a GPU does between them.

The flowchart follows one frame; the orange step is the only one that no shader describes:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart LR
  accTitle: One frame of the field without a GPU
  accDescr: The update shader moves four particles at a time. The fade shader dims the last picture, four pixels at a time. The vertex and fragment shaders give the place, size and ink of each point. Ordinary code finds the pixels that a point covers and blends its ink into them, by OpenGL's rules. A last shader divides colours by alpha, and the picture is copied to a 2D canvas.
  move["Move:<br/>update shader,<br/>4 particles<br/>at a time"] --> fade["Fade:<br/>last picture dimmed,<br/>4 pixels at a time"] --> place["Place:<br/>vertex and<br/>fragment shader,<br/>per point"] --> blend["Rasterise, blend:<br/>written out, by<br/>OpenGL's rules"]:::sig --> show["Show:<br/>colours ÷ alpha,<br/>to a 2D canvas"]
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
```

- **The same picture, not a simpler one.** Every shader is compiled from the text that the WebGL2 path uses. The picture equals the interpreter's byte for byte, also for tall canvases with larger points and for points on the edge. The interpreter in turn is held to pictures recorded from real GPUs ([A shader debugger on the CPU](#a-shader-debugger-on-the-cpu)).
- **Most of the paper is blank.** A group of four blank pixels stays blank under both shaders that paint, which a test checks by running them on zeros, so such groups are passed over.
- **A guest on the processor.** The field starts at the lowest tier and leaves the processor alone for at least half of the time: when a frame takes 20&nbsp;ms, the next one waits. A tier that would need more is not tried. Below about eight frames a second it is no longer motion, and the field rests on its last picture until the page is looked at again.
- **Never on the main thread.** There its work would hold up the page.
- **A flow from a link** is timed first. One that needs more than 8&nbsp;ms for 4,096 particles is refused, and the site's own runs instead.

<details>
<summary><b>The home page in a browser with every GPU API switched off</b></summary>

<br>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/field-wasm-dark.webp"><img src="docs/media/field-wasm-light.webp" width="100%" alt="Home page with the particle field running and the HUD open: the Field section names WebAssembly in a worker, the particle count, the buffer and the CPU time of a frame"></picture>

</details>

**Cost.** On an Apple M4, each of the four paths on a GPU held 65,536 particles at a frame p95 of 16.7–16.8&nbsp;ms, with GPU times of 3.20–3.81&nbsp;ms. Each path was read once, in its own load; the three HUD loads of the default path read GPU times of 3.20–4.19&nbsp;ms ([Performance](#-performance)). After first paint the field loads up to 12.5&nbsp;kB gzip more: two chunks on either path ([Bundle](#bundle)). Without a GPU the machine settled at 4,096 or 8,192 particles and 4.8–7.1&nbsp;ms of processor time a frame, in four loads while other programs kept it busy; the frame p95 was 16.7&nbsp;ms in two of them and 33&nbsp;ms in the others. A still was on the page 1.2–1.9&nbsp;s after the visit began ([procedure](docs/measurements.md#without-a-gpu)). That path loads 15.1&nbsp;kB gzip more, most of it the compiler.

**Tests.** [`loop.test.ts`](tests/loop.test.ts) drives the real loop with a fake renderer and a fake clock. It covers:

- **Boot and end.** Messages queued before the backend exists, no backend at all, a dispose that arrives first, and nothing after dispose.
- **Motion.** Frames only while visible, one still and no frames under reduced motion, and the last frame held when motion is turned off mid-visit.
- **Change.** Tier steps, pointer easing, and one still per burst of resizes.
- **Failure.** A renderer that fails for good, reported once. A rebuilt context is redrawn when no frame is coming, and given up when its frames stop.
- **The processor's share.** The lowest tier first, a pause as long as the work, the rest at a slide show's pace, and a still cut short after 1.5&nbsp;s.

[`software.test.ts`](tests/software.test.ts) runs the field without a GPU as it is, WebAssembly and all, on a canvas that only keeps what it is given. It compares each picture with the interpreter's and with one recorded from a GPU, and walks through every order of failures.

What the simulation shader computes is tested too, on the CPU ([A shader debugger on the CPU](#a-shader-debugger-on-the-cpu)).

**Limits.** [Not tested](#not-tested) lists what the tests leave open. The field itself has four limits:

- **Frame rate.** Neither the fade nor the ink is the same per second at 60&nbsp;Hz and 120&nbsp;Hz. The floor is subtracted per&nbsp;frame, not per second. Ink is per frame too: each particle deposits the same amount every frame, whatever the frame interval ([`loop.ts`](src/lib/field/loop.ts)). At 120&nbsp;Hz a texel under a moving particle therefore receives about twice as many deposits. How long a single deposit lasts depends on the tier and the field's size ([Decay](docs/field-uniforms.md#decay-webgpu-group0-binding1-of-the-fade-pipeline)).
- **One way down.** After a failure the page never goes back up: a field that has lost its GPU runs without one until the page is loaded again.
- **Without a GPU.** One core is busy for up to half of the time, and the HUD's CPU row leaves out what the browser spends on putting the canvas on the page. The path needs WebAssembly SIMD, a worker and a canvas that can be transferred to it. It was run in Chrome with every GPU API switched off, not on a machine without a GPU.
- **Drawing buffer.** It is clamped on both APIs, to the largest size allowed. On WebGL2 that is the GPU's largest texture and viewport. On WebGPU it is the device's default of 8,192&nbsp;px, because the device is requested without raised limits ([`webgpu.ts`](src/lib/field/webgpu.ts), [`renderer.ts`](src/lib/field/renderer.ts)).

</details>

<p align="right"><a href="#-deep-dives">↑&nbsp;Deep&nbsp;dives</a> · <a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

### A shader debugger on the CPU

_The site compiles its own shaders a second time, runs them in step with the GPU, foretells where one particle will go, stops the field at a moment that it named beforehand, explains the colour of one pixel, maps any value over the whole canvas, proves its two languages alike, shows where the flow tears, lets a visitor rewrite it, proves that no particle can get lost and can give every GPU the same bits._

**Source.** [`expressions.ts`](src/lib/shader/expressions.ts) · [`statements.ts`](src/lib/shader/statements.ts) · [`interpret.ts`](src/lib/shader/interpret.ts) · [`wasm.ts`](src/lib/shader/wasm.ts) · [`slice.ts`](src/lib/shader/slice.ts) · [`write.ts`](src/lib/shader/write.ts) · [`probe.ts`](src/lib/shader/probe.ts) · [`graph.ts`](src/lib/shader/graph.ts) · [`symbolic.ts`](src/lib/shader/symbolic.ts) · [`derive.ts`](src/lib/shader/derive.ts) · [`elementary.ts`](src/lib/shader/elementary.ts) · [`integers.ts`](src/lib/shader/integers.ts) · [`exact.ts`](src/lib/shader/exact.ts) · [`enclose.ts`](src/lib/shader/enclose.ts) · [`ranges.ts`](src/lib/shader/ranges.ts) · [`twin.ts`](src/lib/trace/twin.ts) · [`picture.ts`](src/lib/trace/picture.ts) · [`session.ts`](src/lib/trace/session.ts) · [`map.ts`](src/lib/trace/map.ts) · [`prove.ts`](src/lib/trace/prove.ts) · [`folds.ts`](src/lib/trace/folds.ts) · [`ring.ts`](src/lib/trace/ring.ts) · [`law.ts`](src/lib/trace/law.ts) · [`watch.ts`](src/lib/trace/watch.ts) · [`accord.ts`](src/lib/trace/accord.ts) · [`limits.ts`](src/lib/trace/limits.ts) · [`faults.ts`](src/lib/trace/faults.ts) · [`onPage.ts`](src/lib/trace/onPage.ts) · [`TraceLab.tsx`](src/components/trace/TraceLab.tsx)<br>
**Tests.** [`shader.test.ts`](tests/shader.test.ts) · [`trace.test.ts`](tests/trace.test.ts) · [`picture.test.ts`](tests/picture.test.ts) · [`faults.test.ts`](tests/faults.test.ts) · [`write.test.ts`](tests/write.test.ts) · [`prove.test.ts`](tests/prove.test.ts) · [`derive.test.ts`](tests/derive.test.ts) · [`folds.test.ts`](tests/folds.test.ts) · [`law.test.ts`](tests/law.test.ts) · [`exact.test.ts`](tests/exact.test.ts) · [`watch.test.ts`](tests/watch.test.ts) · [`ranges.test.ts`](tests/ranges.test.ts) · [`mutants.ts`](scripts/mutants.ts)

The flowchart follows the two shader strings to the answers that the site gives:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart TB
  accTitle: From the shader strings to a forecast, a score, a foretold stop, a map, a proof, the folds, the limits, the same bits and two explanations
  accDescr: The GLSL and the WGSL string each pass a front end into one typed tree. An interpreter runs the tree for one particle and keeps every value, which answers why a value is what it is. Cut at one statement and written out as a new shader, it runs on the GPU for every pixel, which answers what that value is everywhere. Differentiated by the compiler and written out, it runs on the GPU as well, which answers where neighbours part. Run on names instead of numbers, both languages end in one expression, which answers whether they are the same. Run on everything that could be given, it answers what can never be. With every float written as a whole number, it gives the same bits on every GPU. A WebAssembly generator runs it for four particles at a time, which gives the twin of the field and the forecast. A second twin runs up to 600 frames ahead and answers when a condition will come true. The twin's last 96 frames are drawn again for a few pixels, which answers whose ink a pixel holds. Particles read back from the GPU twice a second score both.
  src["the GLSL and the<br/>WGSL string the<br/>GPU is given"] --> tree["one typed tree"]
  tree --> int["interpreter:<br/>one particle,<br/>every value kept"]
  tree --> wasm["WebAssembly:<br/>four particles<br/>in lockstep"]:::sig
  int --> why(["why this value?"]):::soft
  tree -- "cut at one<br/>statement,<br/>written out" --> map(["what is it<br/>everywhere?"]):::soft
  tree -- "derivative,<br/>written out" --> fold(["where do<br/>neighbours<br/>part?"]):::soft
  tree -- "run on<br/>names" --> same(["are the two<br/>the same?"]):::soft
  tree -- "floats as<br/>whole<br/>numbers" --> bits(["what is it on<br/>every GPU?"]):::soft
  tree -- "run on all<br/>there could<br/>be" --> never(["what can<br/>never be?"]):::soft
  wasm -- "every frame" --> twin["a twin of<br/>the field"]
  wasm -- "600 frames<br/>ahead" --> path["the rest of<br/>one path"]
  wasm -- "a second twin<br/>runs ahead" --> when(["when will it<br/>come true?"]):::soft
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

**Why.** A GPU shows pixels and keeps its numbers to itself, and a browser has no debugger for a shader. A port by hand explains the port. One written for comparison in ordinary 64-bit JavaScript was 74&nbsp;px away after 300 frames, in the median. A single literal caused it: 0.142857142857 is just above one seventh in 32 bits and just below it in 64. Rounding it to 32 bits brought the port back to 0.0007&nbsp;px.

**Principle.** Both languages are parsed from the very strings the GPU receives, into one typed tree. Two engines run that tree with 32-bit rounding at every step. They must agree to the last bit, so the slow one can explain what the fast one did. The explanation is a dynamic slice: from one value, the recorded run is walked backwards, component by component and through each `if` that let a statement run.

**Structure.** Thirteen parts, with no shader tool and no library:

- **Front ends.** They accept the part of each language that the site's own shaders use. Anything else stops with its line and column, because a compiler that is compared bit by bit may refuse but not guess.
- **Interpreter.** It records about 3,700 values for one particle and one frame, each with the values it came from.
- **Generator.** It writes the WebAssembly module byte by byte. Each lane of a vector belongs to another particle, and a mask decides whose results count when lanes disagree at an `if`.
- **Session.** It feeds the GPU and the twin the same input. It scores a forecast only if the pointer kept still, restarts the twin from the GPU's numbers every 600 frames, and follows fewer particles on a slow processor. If the theme changes while the field stands still, the kept frames are drawn once more on the CPU, in the new ink, and handed to the GPU: the moment under inspection stays.
- **Picture.** Each frame dims the last and lays its particles on top, so a pixel is a history. For 11×11 pixels the last 96 frames are drawn again with the site's vertex and fragment shaders. The steps that no shader describes are written out: which pixels a point covers, the blending, and the rounding to a byte.
- **Writer, probe and map.** The way back out of the tree, described [below](#value-map).
- **Proof.** Both shaders as one expression graph, described [below](#proof).
- **Derivative and folds.** A second shader that tells how the first one's result moves, described [below](#folds).
- **Law.** Any other flow, described [below](#own-flow).
- **Lookout.** A condition, and when it will come true, described [below](#watch).
- **Limits.** The same shader run with everything at once, described [below](#limits).
- **Whole numbers.** The same shader without a single float, described [below](#exact).
- **Faults and pages.** One module breaks the WGSL and looks for a particle that shows it. The other runs one particle through the shaders on `/source/field-wgsl` and `/source/field-shaders`, and writes each line's value beside it.

<a id="agreement"></a>**Agreement.** The distance between twin and GPU on a 1440×900 field, for 4,096 particles from the same start at 123&nbsp;s of field time. WebGPU and WebGL2 gave identical buffers:

| GPU, frames | Median,&nbsp;px | p99,&nbsp;px | Other life |
| :-- | --: | --: | --: |
| Apple M4, 60 | 0.0004 | 0.0015 | 0 |
| Apple M4, 600 | 0.0012 | 0.028 | 5 |
| SwiftShader, Chrome's software renderer, 600 | 0.0006 | 0.0097 | 0 |

The last column counts particles that died a frame apart on the two sides and were reborn elsewhere, often hundreds of pixels away.

<a id="pixels"></a>**Pixels.** The share of pixels with ink that came out the same, byte for byte, after the CPU had moved 4,096 particles for 300 frames by itself and then drawn the last 96:

| GPU | 560×460 | 1120×920 |
| :-- | --: | --: |
| M4, WebGL2 | 99.10% | 99.01% |
| M4, WebGPU | 99.66% | 99.44% |
| SwiftShader, WebGL2 | 99.48% | 99.51% |
| SwiftShader, WebGPU | 99.87% | 99.63% |

On `/trace` itself the twin is never that far from the GPU's numbers. There, 80 clicks on the M4 with WebGPU gave 9,678 identical pixels of 9,680, blank ones included.

**Cost.** A frame of 4,096 particles takes the twin 0.74&nbsp;ms, a path of 660 frames 0.65&nbsp;ms, and 11×11 pixels drawn again over 96 frames 8.8&nbsp;ms. The lookout takes 0.58&nbsp;ms for each frame that it looks ahead, and stops looking after 3&nbsp;ms of a frame. Compiling takes 1.9&nbsp;ms once warm and about 8&nbsp;ms the first time. The generated module ran 15 to 26 times as fast as scalar JavaScript generated from the same tree with the same rounding. The home page pays 0.9&nbsp;kB of JavaScript and 0.8&nbsp;kB of CSS; the rest loads with `/trace`, and there the map, the folds, the editor, the lookout and the run in whole numbers load when they are first asked for ([Bundle](#bundle)). That run costs the M4 1.4 to 3.5&nbsp;ms a step for 4,096 particles, against 0.07 to 0.12&nbsp;ms as written, and its shader takes one to three seconds to compile.

**Tests.** They compare languages, engines and GPUs with one another:

- **Same bits.** GLSL and WGSL agree on 102,400 random invocations in WebAssembly, and the interpreter agrees with both on a sample. Random programs written in both languages agree too.
- **Real GPUs.** Particle buffers recorded from an Apple M4 and from SwiftShader are the reference after 1, 60 and 600 frames.
- **Pictures.** A small canvas recorded from both APIs on both GPUs is the reference for the drawing. At most 3% of its pixels with ink may differ. The history of a pixel must end in its colour, and the shares of its ink must add up to one.
- **Proofs.** The graph, run on numbers, gives the interpreter's bits for the field and for random programs. The two languages of a random program always meet in the same nodes. No seeded fault that a particle shows is proved harmless.
- **Derivatives.** The slope of the field, and of random programs, is compared with the difference of two runs in double precision. A step must keep the area of whatever it moves. The folds are compared with those that both GPUs drew, and a ring must grow as foretold, to within 3% after eight seconds.
- **Flows of one's own.** Each example is written in the other language and back, and both versions move particles to the same bits. Texts that reach past the function, name what they may not know or cost too much must be refused, at the place where they go wrong. A GPU that refuses a flow must leave the old one running.
- **The lookout.** Asking changes no particle, by a bit. In every frame the lookout knows what the interpreter finds there, and the field stops at the frame, the particle and the place that were named, also when the pointer rests in the picture and gathers strength.
- **Whole numbers.** Every operation of the library is compared bit by bit with the processor's own, infinities, NaN and the smallest numbers included. The field and random programs, rewritten, move particles to the same bits in both languages. The runner is tested on stand-ins for WebGL2 and WebGPU that round floats in a way of their own.
- **Limits.** Random programs, half of them full of numbers at the edge of what 32&nbsp;bits hold, are run within their limits, every other time on a stand-in for a hostile GPU: it rounds as it likes, takes small numbers for 0 and answers an overflow with anything. No value may ever be past its limits. The field must be proven for a year, and must not be for ten. A flow that breaks must be caught by a particle, and a limit that is drawn too tightly must be noticed.
- **Slices.** Changing anything outside a slice never changes the value it explains.
- **Written shaders.** Random programs and the field itself are written in both languages, read again and must compute the same bits. The probe of every statement of the field must give the number that the trace shows, or say that the statement was passed by.
- **Seeded faults.** [`mutants.ts`](scripts/mutants.ts) changes the WGSL in one place at a time. Comparing it with the GLSL caught 388 of the 394 faults that compiled and changed a number. With up to 20,000 random particles, as on `/source/trace-faults`, the count is 389.

<a id="watch"></a>**A stop that is foretold.** A debugger stops a program where a condition holds. "Stop when" on `/trace` does that for a shader, and says beforehand when it will be:

- **Principle.** The condition is written in the shader's own words, such as `length(p) < 0.003`, and becomes a line of the shader. The field is a computation, so nobody has to wait for it: a second twin runs ahead of the first, up to ten seconds, and asks the question of all 4,096 particles in each frame. The page names the frame and the particle, draws a ring where it will be, and follows that particle there.
- **What counts.** The condition has to come true: a particle for which it held a frame before does not stop anything. All those for which it holds now are marked in the picture, so a condition is also a way of asking which particles are fast.
- **One bit.** The answer has to leave the shader beside the particle's four numbers. It travels in the sign of the last, the particle's seed, which is never negative and never changes. So the second twin needs no memory of its own for it, and a test shows that the particles move as before, bit for bit.
- **At the stop.** The listing shows the frame in which it happened, the condition among its lines, with every value. The GPU's particles are read back from the frame before, and the interpreter asks the same question of them. On the M4 it gave the same answer at 119 of 120 stops, 90 with WebGPU and 30 with WebGL2, and the page says so when it does not.
- **What nobody can foretell.** When the pointer moves over the field, the lookout starts again from the present, also while the field stands still. A condition that takes more than 6&nbsp;ms a frame, such as `curl` of `curl` of `curl`, is asked of fewer particles, and the page says of how many.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/trace-stop-dark.webp"><img src="docs/media/trace-stop-light.webp" width="100%" alt="The shader debugger stopped at a condition: under the picture stands length(p) < 0.003 and the sentence that it came true for one particle, as foretold more than a second before; in the picture a ring reads “here, now”, and in the listing beside it the line with the condition says true"></picture></p>

<a id="value-map"></a>**The map of a value.** A trace says what a line gave for one particle. The map says what it would give everywhere, and the GPU draws it while the field runs:

- **Principle.** A statement and the calls that led to it are cut out of the program. Each function on the way gets a copy that ends where the value is known, and hands the value up with a flag that says whether the program came that far. An `if`, an early `return` or an `&&` that led past the statement leaves the flag at zero, and the map shows ruled ground there.
- **Writing.** The cut is a tree like any other, so it is written out as GLSL and run once for each pixel, as if the followed particle stood there. The writer also gives WGSL. It keeps the grouping of every sum, because in 32 bits another grouping is another number. On the M4, 171,904 values from 2,686 cuts of the field came within 0.007% of the CPU's, and 79% were the same to the last bit. It renames what the other language reserves, and prints each constant as the shortest decimal that reads back to the same bits.
- **Drawing.** Twelve contours lie between the lowest and highest value, which the CPU finds by running the same cut on a 32×32 grid. One line is in colour: on it a particle would get the followed one's number. A jump that merely passes that number is told from a place that has it: each pixel of the line goes where its slope points and looks again.
- **What it shows.** The first map is of the potential. The flow is its curl, so the particles run along the contours.

<a id="proof"></a>**The proof.** Random particles can show that two shaders differ, never that they do not. [`/source/trace-faults`](src/components/trace/BreakIt.tsx) settles it for every particle there could be, in about 13&nbsp;ms, and lets its reader try to break it:

- **Principle.** Both shaders are run on names instead of numbers. Every operation becomes a node of one graph, and a node that exists already is used again. If the two runs end at the same four nodes, they compute the same four numbers in the same way, whatever the inputs are. They do: the GLSL goes through 3,808 nodes, inputs and constants included, and the WGSL through the same 3,808.
- **Rules.** Two spellings of one computation must arrive at one node, so each node is first brought into a chosen form. Only rules that hold to the last bit are allowed. _a_&nbsp;+&nbsp;_b_ is _b_&nbsp;+&nbsp;_a_ in 32&nbsp;bits, but a sum of three is not regrouped, _x_&nbsp;+&nbsp;0 is not _x_ when _x_ is −0, and "not less" is not "greater or equal" when one side is NaN.
- **Branches.** Where the condition is not known, both ways are run and each variable becomes a choice between its two values. That includes the early `return` of the WGSL, which must equal WebGL never having drawn the particle.
- **Try it.** The page swaps two sides of a product, and the proof still holds. It moves one bracket or breaks one token, and the graph shows in orange every number that is no longer computed. Random particles then look for a difference: of the 6 ways to move a bracket, 2 were caught in three runs of 20,000 particles. The other 4 are neither proved nor refuted, and the page says that too. The struct, the bindings and the head of `main` may not be changed, because the site's code relies on them and the proof does not look at it.

<a id="folds"></a>**The folds.** Two particles a hair apart mostly stay together. Along some lines the flow takes one to the left and the other to the right. These lines are its skeleton, and no single particle shows them:

- **Principle.** The compiler writes the derivative of the simulation, as source. Beside every statement comes one that says how its value moves when the particle does: the product rule for a product, the chain rule for a call, zero for a `floor`. A particle then carries two short ways, one to its right and one up. Each step multiplies them by the derivative of that step, **J**&nbsp;←&nbsp;∂step/∂_p_&nbsp;·&nbsp;**J**.
- **Drawing.** The GPU does this for up to 260,000 pixels, 160 steps and so eight seconds ahead, in batches of eight steps with a fence after each. The shade is the logarithm of the most that **J** stretches any direction. Fluid dynamics knows it as the finite-time Lyapunov exponent. A 48×48 sample is read back for the figures and the scale. On the M4 the page kept 60&nbsp;fps meanwhile.
- **The test of it.** A click drops a ring of 512 particles. The derivative foretells how long the ring will be, by adding up what becomes of the way from each particle to the next. The simulation then carries the particles along without any derivative. At 60 places that tear most, rings were foretold to grow 7 to 29 times in eight seconds. Half of them came within 0.02% of the forecast, nine in ten within 1.7%, and all within 2.9%.
- **Two GPUs, one CPU.** The same picture from the CPU engine differs by 0.00003 in the exponent, in the median, and by 0.0012 at most, on the M4 as on SwiftShader.

<p align="center"><a href="docs/media/trace-demo-light.webp"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/trace-still-dark.webp"><img src="docs/media/trace-still-light.webp" width="100%" alt="The shader debugger in its Folds mode: dark curved lines show where the flow tears, an orange ring dropped on one of them has been drawn out into a long thread, and the figures below read “The ring will grow” and “It grew” with the same number; beside it stands the derivative that the compiler wrote"></picture></a><br><sub>Eight seconds after a ring was dropped on a fold. The same as a clip, at twice the speed: <a href="docs/media/trace-demo-light.webp">light</a>, <a href="docs/media/trace-demo-dark.webp">dark</a>.</sub></p>

<a id="own-flow"></a>**A flow of your own.** The whole field follows from one function, the potential ψ(_p_, _t_). "Edit flow" on `/trace` opens its body, in either language, and what is typed there runs a moment later:

- **Principle.** The flow is the curl of ψ, and where ψ is smooth a curl neither bunches particles nor thins them. So almost any formula gives a field that works. The example "Two gyres" is the double gyre, a common test of folds in fluid dynamics.
- **On the way in.** The text is put into the site's shader and compiled there. An error is reported at the reader's own line and column. The compiler then writes the body in the other language and compiles that, too. Only if the [proof](#proof) holds for the two do they come into force. That takes 10 to 25&nbsp;ms for the examples.
- **In force.** The GPU gets the new program between two frames and keeps its particles. The twin changes over at the same frame, so the forecast, the score, the pixels, the map and the folds all speak of the new flow. For the four examples the twin stayed within 0.012&nbsp;px of the M4 for 99% of particles over some 560 frames. A program that the GPU's own compiler refuses changes nothing.
- **As a picture.** "Debug it as a picture" opens the flow as a fragment shader in the [other debugger](#a-debugger-for-your-own-shader), with the noise, the potential and the curl word for word. A test holds the velocity there to that of the field, bit for bit.
- **By link.** The flow travels after the `#` of a link, which browsers do not send to the server, and it can also run on the home page. The home page says there that the flow came with it. Below its picture stands the line of code that moves the particles, with its numbers to be pulled, and each pull goes through the same compiler. The home page loads that compiler only for such a link or for the first pull.
- **From a stranger.** The language has no loops, and a potential may know its place, the time and nothing else. Brackets may not close the function early. Neither may a line end in a way that one language sees and the other does not, because a comment could then hide code. The operations of one step and its derivative are counted beforehand, and more than eight times the site's own are refused. Without that count, twelve nested calls of `smoothstep` made a derivative so long that the page froze.

<a id="limits"></a>**What can never happen.** A year of frames without an accident does not show that there will be none in the next. "Limits" on `/trace` proves it: it runs the shader once, not with numbers but with everything that a step could ever be given, and writes beside each line the lowest and the highest value there can be.

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart LR
  accTitle: Why no particle can ever leave
  accDescr: A box holds every place, age and seed that a particle can have. One step of the shader is run on the whole box at once, together with every time, every pointer and every particle number. That gives limits for each number of the step. If the result lies within the box again, no particle ever leaves it. If not, a particle that is lost is searched for. Real particles are held against the limits all the while.
  box["the box: any place,<br/>any age, any seed"] --> step["one step of the<br/>shader, run on all<br/>of it at once"]
  given["any time, any pointer,<br/>any particle"] --> step
  step --> limits["limits for each of<br/>1,363 numbers"]:::sig
  limits --> back{"within the<br/>box again?"}
  back -- "yes: so it<br/>goes on for ever" --> box
  back -- "no" --> hunt(["which particle<br/>is lost?"]):::soft
  live(["real particles, on<br/>the processor and<br/>on the GPU"]):::soft --> limits
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff4f00,color:#111112
```

- **Principle.** This is a proof by induction. Every particle starts within a box: a place on the canvas or just beside it, an age and a seed from 0 to 1. If a step leads from anywhere in the box back into it, no particle ever leaves. One that did would have a place that is no number. It would be neither drawn nor outside the picture, so nothing would replace it before its time is up.
- **Three ways to hold a number.** A lowest and a highest value are not enough: by them alone, _x_&nbsp;−&nbsp;floor(_x_) could be as large as _x_. So each number also keeps a line, which says what share it has of every unknown, and there the difference is between 0 and 1. The noise picks one of 289 gradients by a chain of folds that no line describes. For that, a whole number with few values keeps a table with a row for each ([`enclose.ts`](src/lib/shader/enclose.ts)).
- **Branches and cells.** Past an `if` the rest goes on with what the condition said, also through a `bool` that was set before. A function that cuts space into cells is looked at in small pieces of a cell, where its curves are nearly straight ([`ranges.ts`](src/lib/shader/ranges.ts)).
- **Every GPU that keeps to the rules.** WGSL leaves a GPU [much freedom](https://www.w3.org/TR/WGSL/#floating-point-evaluation): a sum may be rounded up or down, a quotient be off by 2.5 units in the last place, a number below 2⁻¹²⁶ count as 0. Where a number could overflow or be none, anything may come out. The proof grants all of it.
- **What it found.** The field cannot lose a particle for 4.2 years, whoever moves the pointer. A test proves a year of it for canvases of every shape. After those years the noise counts its cells beyond 16,777,216, where 32&nbsp;bits no longer hold every whole number, and the proof has nothing left to stand on. "As long as it holds" finds that end by itself, in a dozen proofs. One proof takes about a second.
- **Held against it.** A proof can have a mistake in it. So 24 particles go through the interpreter nine times a second, and each of their 11,000 numbers is compared with its limits. Twice a second all 4,096 are read back from the GPU as well, and those without a place are counted. If either is past the proof, the page says so.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/trace-limits-dark.webp"><img src="docs/media/trace-limits-light.webp" width="100%" alt="The shader debugger in its Limits mode: the field on the left with the words “Proven: for 4.2 years, no particle can be lost”; on the right the WGSL, and beside each line its lowest and highest possible value and a strip with grey where particles have been and ticks where some are now, the followed one in orange"></picture></p>

Under a flow of a visitor's own the proof may fail. "Try a flow that breaks" puts √_x_ in force, which has no value left of the middle. The page then looks for a particle that is lost, first at random, then ever closer to where a root or a divisor fails. It makes the find as simple as it can, without a pointer and at time 0 if it is lost there too, and marks the place. The GPU agrees: about half of its particles are gone.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/trace-limits-lost-dark.webp"><img src="docs/media/trace-limits-lost-light.webp" width="100%" alt="The same view with the flow “return sqrt(p.x)” in force: the left half of the field is empty, a cross there says “lost here”, and beside every line of the shader that depends on the root stands the word “anything”"></picture></p>

<a id="exact"></a>**The same bits on every GPU.** Both languages let a GPU round a float in its own way, fuse a product with a sum and regroup terms, so the field on one kind of GPU is never quite the field on another. "To the last bit" on `/trace` takes that freedom away:

- **Principle.** Whole numbers leave a GPU nothing to decide: how `uint` adds, multiplies and shifts is laid down to the bit. So the compiler writes the simulation once more with every float as the 32 bits that stand for it. Each addition, product, quotient and root becomes a call of a small library that does what a processor's floating-point unit does, and rounds as it does, in whole-number steps.
- **The library.** [`integers.ts`](src/lib/shader/integers.ts) follows IEEE&nbsp;754, with its infinities, NaN and the numbers too small for a leading one. For `exp`, `sin` and `cos` no standard says which last bit is right. [`elementary.ts`](src/lib/shader/elementary.ts) therefore spells them out as sums and products, and every engine of the compiler uses that one definition.
- **What it takes.** One particle and one step are about 343,000 operations on whole numbers, once every call is written out. Constants are worked out beforehand and only the functions in use are sent along.
- **The number.** 4,096 particles take 600 steps, with a pointer that a formula moves. The checksum of where they end is printed on the page before anyone has run it: `1e86 a596`. The page then runs the shader as written and in whole numbers, through WebGL2 and WebGPU, and holds each against the processor particle by particle.

| 600 steps of 4,096 particles | Not the processor's bits | Median distance | Checksum |
| :-- | --: | --: | :-- |
| Apple M4, as written, either API | 4,055 | 0.0013&nbsp;px | `3f70 a890` |
| SwiftShader, as written, WebGL2 | 3,898 | 0.0005&nbsp;px | `fe82 7940` |
| Apple M4, in whole numbers, either API | 0 | 0&nbsp;px | `1e86 a596` |
| The processor, as WebAssembly | | | `1e86 a596` |

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/trace-accord-dark.webp"><img src="docs/media/trace-accord-light.webp" width="100%" alt="The section “To the last bit.” of the trace page after a run: two squares of 64 by 64 cells for the shader as written, almost all orange because those particles differ from the processor's, and two grey squares for the shader in whole numbers, where none differs; below them the printed checksum and the processor's, both 1e86 a596"></picture></p>

**Limits.** The figures come from one GPU, one software renderer and Chrome:

- **Not the GPU's own bits.** The field that is shown runs as written. Both languages let a GPU round the last bit its own way there, and only 1.3% of particles stay identical for 600 frames. The error grows with field time: from a start at 10,000&nbsp;s the median is 0.016&nbsp;px, and 51 particles live another life.
- **One shared tree.** Both languages use it, so a fault in it would not show between them. The comparison with a GPU is what would catch that.
- **The site's shaders only.** This page follows the field. A fragment shader of your own has [another page](#a-debugger-for-your-own-shader).
- **What is proved.** The equality of two computations in the arithmetic of the site's own engines: every operation exactly rounded to 32&nbsp;bits, and each built-in the same function in both languages. Both languages leave a GPU some freedom in the last bit, and the proof says nothing about what it does with it. A failed proof says only that the two are written differently.
- **What the limits leave open.** They hold for a GPU that does each operation as WGSL demands. WGSL also lets it add in another order, and that is not covered. √0 is taken to be 0, and a sine of up to 16,777,216 to stay a sine, which WGSL does not promise. Where the code depends on two numbers going together, limits can be far wider than need be: a velocity seen at 0.3 at most is only proven to be below 390 for a day, because the proof does not know that the noise is smooth. "Not proven" therefore does not mean that it happens, and the page says that as well.
- **Whole numbers, on what exists here.** That every GPU gives the same bits follows from what both languages lay down for whole numbers. It was seen on one GPU, through both APIs. A renderer that only plays a GPU is left out, because the compiler of SwiftShader does not survive a shader of that length; there the library was compared operation by operation, and no bit differed. A sine is right to within 0.00000012 for angles below a few thousand; far beyond, it is the same everywhere but not a good sine.
- **What the map leaves out.** The lowest and highest values are the ones found on the grid, so a narrow peak can be higher. The map needs WebGL2 and at most 500,000 pixels, which it stretches over a larger canvas. WGSL refuses a constant expression that overflows, and the writer does not avoid one.
- **What the folds leave out.** The picture takes steps three times as long as the field's, and no particle in it dies or is born again. It needs WebGL2 with floating-point textures. The pointer has no force while the folds are shown, because nobody can foretell it. At twelve seconds a ring can miss its forecast by 22%, since 512 points no longer describe it.
- **What a flow of one's own can spoil.** A steady stream across the canvas leaves the side that it comes from emptier, because particles are born evenly. Where ψ has no value, as √_x_ left of the middle, particles are nowhere until they are born again. In a wild enough flow the smallest rounding grows into another path, and the twin and the GPU soon disagree: fourteen layers of noise were 220&nbsp;px apart, in the median, after ten seconds.
- **Pixels that differ.** Large accent points on WebGL2 with Metal follow a rule for their edges that was not found, which leaves a few pixels different. On a slow processor the ink of particles that the twin no longer follows is missing, and the page says so.

</details>

<p align="right"><a href="#-deep-dives">↑&nbsp;Deep&nbsp;dives</a> · <a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

### A debugger for your own shader

_Paste a fragment shader and choose a pixel: every line shows the number it had there. Any line can become the picture, each sharp edge names the line that makes it, whoever pulls at an edge changes the code, and whoever goes closer sees on which line the digits run out._

**Source.** [`fragment.ts`](src/lib/shader/fragment.ts) · [`preprocess.ts`](src/lib/shader/preprocess.ts) · [`library.ts`](src/lib/shader/library.ts) · [`overhear.ts`](src/lib/trace/overhear.ts) · [`bench.ts`](src/lib/trace/bench.ts) · [`edges.ts`](src/lib/trace/edges.ts) · [`inquiry.ts`](src/lib/trace/inquiry.ts) · [`handles.ts`](src/lib/trace/handles.ts) · [`numbers.ts`](src/lib/trace/numbers.ts) · [`quick.ts`](src/lib/shader/quick.ts) · [`pairs.ts`](src/lib/shader/pairs.ts) · [`widen.ts`](src/lib/shader/widen.ts) · [`loupe.ts`](src/lib/trace/loupe.ts) · [`digits.ts`](src/lib/trace/digits.ts) · [`ShaderLab.tsx`](src/components/trace/ShaderLab.tsx)\
**Tests.** [`fragment.test.ts`](tests/fragment.test.ts) · [`edges.test.ts`](tests/edges.test.ts) · [`handles.test.ts`](tests/handles.test.ts) · [`pairs.test.ts`](tests/pairs.test.ts) · [`loupe.test.ts`](tests/loupe.test.ts)

The page is `/shader`. It opens with a small ray-marched scene of this site's mark, and takes GLSL ES 3.00 or a `mainImage` as written for Shadertoy. Six examples are at hand, and the figures below name them: "The mark", "Clouds" (layered noise), "Three roots" (Newton's method, a fractal), "The coast" (the Mandelbrot set), "Tiles" (a pattern with random numbers) and "The field" (this site's flow from above).

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart LR
  accTitle: From a visitor's shader to two views of it
  accDescr: The shader is read into a typed tree, which the interpreter runs for one pixel. The same text, with one call put in, runs on the GPU for every pixel. At the chosen pixel both numbers are compared.
  src(["your fragment shader"]):::sig --> pre["macros and #if,<br/>places kept"]
  pre --> tree["typed tree"]
  tree --> cpu["interpreter:<br/>one pixel, every value"]
  src --> put["your text with<br/>one call put in"]
  tree -. "where the line ends" .-> put
  put --> gpu["your GPU:<br/>one line, every pixel"]
  cpu --> cmp(["the same number?"]):::soft
  gpu --> cmp
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff4f00,color:#111112
```

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/shader-dark.webp"><img src="docs/media/shader-light.webp" width="100%" alt="The page Debug a shader. On the left the mark, a ring with a line through it, coloured by its surface normals; on the right the GLSL with the value of every line at the chosen pixel, the line that computes the normal marked and the lines it does not depend on dimmed"></picture><br><sub>The line <code>vec3 normal = normalAt(place)</code> as a picture. Where the shader never comes to the line, the ground is ruled.</sub></p>

<details>
<summary><b>How it works</b></summary>

<br>

**Why.** The usual way to look inside a fragment shader is to write a value into the colour, run it and read the shade. That shows one value at a time, squeezed between 0 and 1, and tells nothing about the pixel where it went wrong.

**Principle.** Two views of the same program. The interpreter runs one pixel and records every value, so it can say what each line held and [why](#a-shader-debugger-on-the-cpu). The GPU runs every pixel and keeps one value. For that the visitor's text stays as it is, with a single call put round the value of the line, which notes it in passing and hands it on. The picture is therefore drawn by the GPU's own compiler from the visitor's own code, and where both views meet, at the chosen pixel, the page prints the two numbers side by side.

**Structure.**

- **The language.** Loops, matrices of any shape from `mat2` to `mat4x3`, macros, `#if`, `break` and `continue`, the comma operator, whole numbers with their bit operations, and the built-in functions that need neither a texture nor a neighbouring pixel, packing and `modf` included. [Random programs](tests/shader/language.test.ts) are written twice, as GLSL and as JavaScript, and both have to come to the same. The site's own shaders do without all of these, and their front end still refuses them.
- **Macros.** They are written out before parsing, and every token keeps the place it was read from, so an error and a value both point at the line that the visitor sees.
- **Rounds.** A line in a loop has many values. Its picture is asked for the one after so many rounds, so one can watch rays walk towards a surface, over the whole picture. A second picture counts how often the line ran.
- **Bits, not colours.** The GPU writes the four numbers of a value as they are, into a target of 32-bit integers. Nothing is squeezed between 0 and 1, and the scale of the picture is found afterwards, from the lowest and the highest number on it.
- **Limits before starting.** A loop may be a `for`, a `while` or a `do`, with several counters, if the text alone shows that it ends within 1,024 rounds. The front end adds up what a pixel can cost at most, and refuses more than 400,000 operations. A shader that is slow all the same is drawn on fewer pixels until a frame fits.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/shader-rounds-dark.webp"><img src="docs/media/shader-rounds-light.webp" width="100%" alt="Four pictures of one line of a ray marcher. In the first three the distance to the nearest surface after two, three and six rounds shrinks to nothing on the ring and the line; the fourth counts the rounds, which are most along the edges"></picture><br><sub>The line <code>float gap = scene(eye + ray * way)</code> after two, three and the last round, and how often it ran: rays that pass close to an edge take the most steps. On the orange line the number is the same as at the chosen pixel.</sub></p>

<a id="edges"></a>**What makes an edge.** "Edges" stops the picture, draws an outline wherever the colour leaps, and writes a number on it: the line of the shader without which there would be no edge.

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart LR
  accTitle: How an edge finds its line
  accDescr: Two neighbouring pixels of different colour are moved together until 32 bits can no longer tell them apart. If the leap is gone, the change was steady. Otherwise both runs are compared, the decisions that differ are flipped until one side has the other's colour, and each is taken back by itself. What cannot be missed is the cause.
  pair(["two pixels,<br/>two colours"]):::sig --> halve["halve the way<br/>between them"]
  halve -- "again" --> halve
  halve -- "the leap is gone" --> steady(["steady: no edge"])
  halve -- "it is still there" --> cmp["lay both runs<br/>side by side"]
  cmp --> flip["flip the first decision<br/>that differs"]
  flip -- "not yet the<br/>other colour" --> cmp
  flip -- "the other colour" --> back["take each back<br/>by itself"]
  back --> line(["the line that<br/>cannot be missed"]):::soft
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff4f00,color:#111112
```

- **Principle.** Between two pixels nearly every number differs. So the way between them is halved, always keeping the half with the greater change, until 32-bit numbers have no place left between its ends. On a canvas of up to 2,048 pixels that is 1/8,192 of a pixel or less. A change that is only steep has shrunk to nothing by then. A leap has not, and now both runs hold almost the same numbers. They part only where a number becomes a decision: a comparison, a `floor`, a `step`, the seam of an `atan`, a root of less than nothing.
- **Flipping.** That a decision differs does not make it the cause: others flip at the same place and nobody sees it. The interpreter therefore runs one side again with the other side's answer to the first of them, and to the next, until the colour is the other side's. Then it takes each back by itself. Those that cannot be missed are the cause, and the page names them with their values on both sides.
- **What it found.** A mistake in the page's own example. In the picture below 7 of the 13 edges of the mark do not come from the line where a ray meets the surface, `gap < 0.001`. They come from `way < 7.0`, further down: these rays pass close by, use up their 80 rounds on the way and count as a hit. So the outline is a little too wide. With 600 rounds, 18 of its 6,270 pixels at 270×207 are gone. The example stays as it is, because there it can be seen.
- **What it says otherwise.** A dot stands where the colour changes fast but steadily, which is what a `smoothstep` is for. A question mark stands where no decision was found, or where the GPU's picture leaps and the interpreter's does not, as with a random number made of `sin`.
- **In figures.** "The mark", "Clouds", "Three roots", "Tiles" and "The field" at six moments each gave 1,073 places where the colour changes by a tenth or more within a pixel. 203 were edges, and for every one of them the cause was found. The other 870 were steady, all 474 in "Tiles" among them, whose author softened them on purpose.
- **Beside the page.** A trial takes about 20 runs of the shader, and up to 39 where several decisions work together, so it happens in a thread of its own. The 24 edges of the mark take half a second. A shader near the limit of what the page accepts takes half a second for each, and in the six seconds that were watched the page had no long task.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/shader-edges-dark.webp"><img src="docs/media/shader-edges-light.webp" width="100%" alt="The view Edges: the mark as an outline drawing with the numbers 42 and 36 along its edges. One of them is orange, and the listing beside it marks line 42, way less than 7.0, which is false on this side; the loop above has used up its 80 rounds"></picture><br><sub>Seven edges come from line 42. At the chosen one the loop has gone round 80 times and the ray has come 7.001 far, just past the limit.</sub></p>

<a id="drag"></a>**Pull, and the code follows.** In "Drag" the picture itself can be taken hold of. Press on an edge and pull, and the shader changes so that the edge is where the hand is. One number has a new value, and all else in the text stays as it was typed.

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart LR
  accTitle: From a pull at the picture to a number in the text
  accDescr: The edge under the hand is closed in on. Every number in the text is turned a little, and the edge is looked for again. Those that move it are put in order by how much else they change. The first is moved until the edge passes under the hand, the shortest number near by is written into the text, and the GPU draws the new picture. The next step of the hand starts from there.
  hold(["a hand on<br/>an edge"]):::sig --> each["turn each number<br/>a little"]
  each -- "the edge stays" --> none(["not this one"])
  each -- "the edge moves" --> order["which one changes<br/>the least besides?"]
  order --> pass["move it on until the<br/>edge passes the hand"]
  pass --> short["the shortest number<br/>that is close enough"]
  short --> text(["your text,<br/>one number new"]):::soft
  text -- "the hand moves on" --> pass
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff4f00,color:#111112
```

- **Principle.** Nothing is known about the shader but that it can be run. The edge under the hand is closed in on, and with it the way in which it can move at all, across itself. Then every number in the text, also in a macro, is turned by a hundredth or so, and the edge is looked for again along that way. Most numbers leave it where it was. The others are its handles.
- **Which one is meant.** The ring in the example has six to eight: its radius, its thickness, the distance of the eye, the angle of view and more. All bring the edge under the hand, but the angle of view takes the whole picture along. So each handle moves the edge by the same way, and two shares are measured: how much the rest of the picture changes, and how many of the numbers computed at the edge do. The handle with the smallest product comes first, the others stand below the picture as buttons.
- **Under the hand.** The number is moved on until the hand is on the other side of the edge, and the interval halved from there. Beyond four times the expected change the search ends, for an edge found there is there by chance. Of all values that bring the edge to within half a pixel the one with the fewest digits is written: `1.11`, and not `1.1083984375`. A whole number stays whole.
- **A quicker runner.** One pull asks for a great many pixels, each with another number in the text. The interpreter records everything and is too slow for that, so the same tree is turned into functions once, and these are run. A test holds them to the interpreter bit for bit. It all happens in a thread of its own, and only the newest place of the hand is ever worked on.
- **Without a new program.** A GPU takes its time to compile a shader. While the hand moves, the number is therefore no part of the program: it is let loose, and comes in from outside like the time does. When the hand rests, the text is compiled as it stands.
- **In figures.** On the M4 the handles of the mark are there 0.2 to 0.6&nbsp;s after the press, depending on what else the machine does. While it was pulled for a second the page kept 60 frames a second, 95% of them within 18.3&nbsp;ms, and the number took 61 values. Of 1,845 short pulls at 40 random places of the mark, at edges and shades, 1,788 arrived, and of the others it said so. Every edge that arrived was looked at again, and it was there.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/shader-drag-dark.webp"><img src="docs/media/shader-drag-light.webp" width="100%" alt="The view Drag: the ring has become thick, a mark on its upper edge carries the number 0.36, and in the listing the same number stands on line 15 on an orange ground. Below the picture are eight buttons with the numbers that move this edge, and the sentence Line 15: 0.17 is now 0.36"></picture><br><sub>The same edge with another handle: not the radius <code>1.0</code> but the thickness, <code>0.17</code>, which is now <code>0.36</code>. "Put it back" restores the text from before the first pull.</sub></p>

<a id="zoom"></a>**Past the end of a float.** A GPU computes with 24 bits, about seven digits. Whoever goes a million times as close to a picture sees squares instead of detail, for dozens of neighbouring pixels have the same number. "Zoom" writes the shader anew with two floats for each one and goes on, up to four billion times as close. Left of a seam runs the shader as it was, so that both can be seen at once ([Gallery](#-gallery)).

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart LR
  accTitle: From a shader in 32 bits to the same one in 48
  accDescr: The typed tree of the shader is written out again as GLSL, in which every float is a pair and every operation on floats a call. The place of a pixel comes in as a pair too. One draw shows the shader as it was on the left of a seam, and the new one on the right. The interpreter runs the marked pixel in 32 and in 64 bits, and says on which lines the digits are lost and which of the two pictures is right.
  tree["typed tree of<br/>your shader"]:::sig --> wide["written anew: each<br/>float is a pair"]
  tree --> plain["as it was"]
  part["the part you look at,<br/>as pairs"] --> wide
  part --> plain
  plain --> seam(["one picture,<br/>with a seam"]):::soft
  wide --> seam
  tree --> both["interpreter: the marked<br/>pixel, in 32 and 64 bits"]
  both --> lines(["digits lost,<br/>line by line"]):::soft
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff4f00,color:#111112
```

- **Principle.** The first float of a pair is as close to the number as 24 bits come, and the second is what is missing. When two floats are added, the error is a float again, and five more sums and differences find it ([Dekker, 1971](https://doi.org/10.1007/BF01397083), and Knuth). Everything else is built on this and on the same for a product: division, roots, `exp`, `log`, sine and cosine, and what follows from them. There is no library underneath.
- **Kept from the compiler.** That error is zero by the rules of school, and a compiler that may regroup terms removes it. Without the bits flipped by a number from outside, 12 of 80 pixels of "The coast" were right on the M4 at a million times the size, and with it all 80 are. A test reads the whole arithmetic and fails if two operations ever stand next to each other unprotected.
- **Written anew.** Not one line of the visitor's text can stay, since `+` means nothing for pairs. So the shader is written out from its typed tree: vectors and matrices become arrays of pairs, and whole numbers stay whole numbers. A constant such as `0.1` is taken up as it stands in the text, with all its digits, and not as the nearest float.
- **On which line.** The marked pixel is run twice more on the processor, in 32 and in 64 bits. From the colour the way leads back through both runs, each time to the least exact number that went into the last. A digit counts as lost on the line where it was last right, so the losses add up to all that is missing. If the runs part at an `if` the page names that line, for after it there is nothing left to compare.
- **Which one is right.** The GPU's pixel in 48 bits is compared with the processor's in 64 and both are printed, so nobody has to take the smooth side for the true one.
- **Closer to the detail.** This button looks for the place where most changes in the smallest space, but only on the right of the seam and not in noise, and goes there. The picture grows by the same factor in every moment, around a point that stands still.

At 80 random pixels each, with six examples and the shader that uses everything, all 2,240 pixels in 48 bits agreed with those in 64 to within a ten-millionth. In 32 bits two of the examples do worse the closer one goes:

| Pixels that are right in 32&nbsp;bits, of 80 | × 1 | × 1,024 | × 1,048,576 | × 1,073,741,824 |
| :-- | --: | --: | --: | --: |
| "The coast", up to 1,000 rounds | 56 | 12 | 10 | 0 |
| "Tiles", with its random numbers | 44 | 0 | 0 | 0 |

All six examples play at 60 frames a second in both forms at once (p95 16.8&nbsp;ms on the M4). Where that is too much work the picture is drawn on fewer pixels as long as it moves, and in full when it rests.

**Agreement.** One test shader uses every feature at once. At 300 random pixels its colour was the same, byte for byte, in the interpreter, on the Apple M4 and on SwiftShader. Of each line that can be drawn, in this shader and in the examples "The mark", "Clouds", "Three roots" and "Tiles", 75 values were compared on the M4: 159 lines, and the count of rounds was the same every time. All but 24 of the 11,925 values agreed to within 0.1%. The 24 come from one line of the example "Tiles", `fract(sin(…) * 43758.5453)`. This well-known way to make a random number keeps only the digits that a GPU is free to round. The page shows both numbers and says that they differ. SwiftShader computes `sin` and `cos` more coarsely, so there the values that hang on them were off from the third digit on; the colours of the mark were still the same.

**Cost.** The example with the mark compiles in 0.8&nbsp;ms, and one pixel of it takes 0.4&nbsp;ms with every value recorded. On the M4 it runs at 60 frames a second over 1078×828 pixels, as a colour and as a line.

**Tests.** The colours and values of 24 pixels, recorded on both renderers, for the shader that uses everything; what each built-in gives; what is refused, with the place; and the text that goes to the GPU. For the edges, shaders whose answer is known: 17 kinds of decision, each with its place to two steps of the halving, others that flip there and must not be blamed, and leaps that cancel each other. For two examples every verdict is tried again: with all causes flipped the colour is the other side's, and without any one of them it is not. For the pulls, shaders whose answer can be worked out by hand: a radius that comes before the size of the plane, a thin line that a quick hand passes over, a second edge that is there by chance, and a hand that hardly moves. For the pairs, each function against numbers of 64 bits, and exact where a pair can be exact; every example, rewritten and run by the interpreter, at four depths; and shaders whose digits go on a known line.

**Limits.**

- **One pass, no textures.** `texture`, `dFdx` and `fwidth` need an image or the neighbouring pixels, which one pixel by itself does not have. `struct`, arrays, varyings, `switch`, `discard`, variables that all functions share and an assignment inside an expression, as in `j = i++`, are refused as well, each with its line and column. After one loop has changed a variable, a later loop has to set its counter anew.
- **Some lines have no picture.** A line that comes out of a macro has no place of its own in the text. Its value is shown, but it cannot be selected.
- **A sample of the edges.** The strongest one in each field of 52 pixels is tried, and any other on a click, so a line can be missing from the list. Where a pixel holds two edges only one of them is found. After 24 decisions the page gives up.
- **One number at a time.** So an edge can be pulled across itself only, and what hangs on two numbers has to be pulled twice. A number that makes the edge jump is no handle, and hexadecimal and octal numbers are left alone. Where no value brings the edge to the hand, the page says how far it got. The edges of a fractal often have no handle at all: in "Three roots" 28 of 40 random places had nothing to hold. Heavy shaders take longer, "The field" 1.5&nbsp;s to find its handles.
- **48 bits end too.** After a few hundred rounds of a calculation that doubles every error, as in "The coast", a few pixels are wrong again, and the page shows it by the third number. A loop that counts `t += 0.2` can run one round more or less, because the last digit decides. The time, the pointer and the size of the picture stay as they come in, in 32 bits.
- **No zoom without a GPU.** The rewritten shader takes up to 5.7&nbsp;s to compile the first time on the M4, and minutes where the browser imitates a GPU, so there the page declines. It has run on this one GPU only. A shader whose colour is set in a function of its own has no longer form.
- **Only so far as it was measured.** The language leaves the last bits of `sin`, `pow` and others to the GPU, and some cases open altogether, such as which way `round` takes a half. The interpreter does there what the M4 did. Where another GPU differs, the page shows it.

</details>

<p align="right"><a href="#-deep-dives">↑&nbsp;Deep&nbsp;dives</a> · <a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

### A machine that proves a no

_Some questions have too many cases to try, and `/decide` answers them with yes and an example or with no and a proof._

**Source.** [`solver.ts`](src/decide/sat/solver.ts) · [`check.ts`](src/decide/sat/check.ts) · [`recheck.ts`](src/decide/sat/recheck.ts) · [`gates.ts`](src/decide/sat/gates.ts) · [`questions.ts`](src/decide/questions.ts) · [`stage.ts`](src/ground/stage/stage.ts) · [`force.ts`](src/ground/layout/force.ts)<br>
**Tests.** [`tests/decide`](tests/decide) · [`tests/ground`](tests/ground)

Two circuits add three numbers of 16 bits, one as (a + b) + c and one as a + (b + c). Can they ever differ? There are 2⁴⁸ cases to try, and the answer is no. The page finds that out in a fraction of a second and shows why anyone may believe it.

<details>
<summary><b>How it works</b></summary>

<br>

**Why.** A yes convinces by itself, because the example can be looked at. A no says something about every possible case. Whoever claims it has to bring a proof, and whoever reads it should not have to trust the machine that made it.

**Principle.** Each question becomes a list of clauses, sentences of the form “at least one of these is true”. A multiplier becomes clauses too, gate by gate. With its output held at a number it runs backwards, so the same search finds factors, or proves that a number is prime.

The search assumes something, follows what must be, and meets a contradiction. It then works out which few assumptions were to blame and writes them down as a new clause ([`solver.ts`](src/decide/sat/solver.ts)). That is conflict-driven clause learning, with two watched literals for each clause, restarts, and a memory that drops lessons of little use.

**What a lesson is worth.** The same search without a memory runs beside the real one on the page, in a thread of its own ([`plain.ts`](src/decide/plain.ts)). It assumes and follows too, but a contradiction only makes it take back its last assumption. In Node on an Apple M4, in processor time, each run in a process of its own, medians of three to five ([Measurements](docs/measurements.md#decision-machine)):

| Question | Without lessons | With lessons | And with the proof checked twice |
| :-- | --: | --: | --: |
| Two adders of 4 bits | 0.08&nbsp;s | 0.13&nbsp;s | 0.22&nbsp;s |
| Two adders of 6 bits | 1.0&nbsp;s | 0.13&nbsp;s | 0.21&nbsp;s |
| Two adders of 16 bits | no answer after 30&nbsp;s | 0.36&nbsp;s | 0.59&nbsp;s |
| Sums up to 44 in four colours | 20&nbsp;s | 0.80&nbsp;s | (the answer is yes) |
| 9 guests, 3 friends, 4 strangers | 0.07&nbsp;s | 0.62&nbsp;s | 1.4&nbsp;s |

So lessons are not free: where a short way leads to the end, the search without them is there first. But two more bits cost it 61 times as many contradictions, and 16 bits are out of its reach.

**Proof.** Every learned clause is a step of a proof. The first checker goes through all steps with propagation of its own, then walks back from the end, keeps the steps that matter and names the reasons of each ([`check.ts`](src/decide/sat/check.ts)). The second is short and searches for nothing: it takes the named reasons in order and looks whether each leaves a single way out ([`recheck.ts`](src/decide/sat/recheck.ts)). A yes is held against the question itself, by code that knows no clauses. What is left to trust is that second checker and the translation of the question into clauses. Both files can be saved, the clauses as DIMACS and the proof as DRAT, for a checker that was not written here.

**Picture.** Variables that share a clause pull on each other, and a [layout](src/ground/layout/force.ts) finds places for them in space. A board of dominoes unfolds into a sheet, and a colouring with four colours falls into four balls. Free choices are orange, what follows from them is white, and what was part of a lesson glows and cools. When the answer is no, only what the proof rests on stays lit, and the more of its steps lean on a clause, the brighter.

**Tests.** In [`tests/decide`](tests/decide):

- 600 small random formulas get the verdict that going through all cases gives, and every no passes both checkers. The clauses that a proof names as needed are impossible on their own.
- Colourings stop being possible exactly where mathematics has it: at 5 and 14 for sums in two and three colours (Schur), at 9 and 35 for three and four even steps (van der Waerden), at 6 and 9 for parties (Ramsey).
- The search without lessons agrees with going through all cases too.
- The saved files are read by a third, strict checker in the tests, for which a dropped clause is gone.
- A proof with one literal turned round is refused, and so is one with a reason left out.

**Limits.** Questions can always be made too hard: with numbers of ten digits, factoring may not come to an end, and the page says so beside the button. After 1.5&nbsp;million contradictions the page gives up and says so. Proofs are kept in memory whole, and nothing simplifies a question before the search begins. The search repeats itself at times: a lesson that was dropped as useless can be learned again.

</details>

<p align="right"><a href="#-deep-dives">↑&nbsp;Deep&nbsp;dives</a> · <a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

### A chip that cannot fail

_A chip is written as text at `/silicon`, and the page finds the shortest way to break what it claims, or proves that there is none._

**Source.** [`build.ts`](src/silicon/language/build.ts) · [`circuit.ts`](src/silicon/logic/circuit.ts) · [`why.ts`](src/silicon/logic/why.ts) · [`claims.ts`](src/silicon/prove/claims.ts) · [`certify.ts`](src/silicon/prove/certify.ts) · [`guess.ts`](src/silicon/prove/guess.ts) · [`tries.ts`](src/silicon/prove/tries.ts)<br>
**Tests.** [`tests/silicon`](tests/silicon)

<details>
<summary><b>Read the deep dive</b></summary>

<br>

**Why.** A chip can be right a billion times and still be wrong. Trying it out shows what does happen, and a claim such as “this never opens” is about what could. Once a chip is made it cannot be mended, so the question has to be settled before.

**Principle.** The language is small: inputs, registers, memories, `if`, `match`, loops, and chips inside chips. What is written becomes three kinds of gates, _and_, _differs_ and _choose_, and no gate is built twice ([`build.ts`](src/silicon/language/build.ts), [`circuit.ts`](src/silicon/logic/circuit.ts)). The words `always` and `never` make a claim, and `assume` says what may be relied on. If nothing can go in that keeps to what is assumed, the page says so, because every claim about such a chip would hold for nothing.

Two questions then take turns, and the search of [the machine that proves a no](#a-machine-that-proves-a-no) answers both. Can a claim be broken within so many ticks of the start? If it can, the inputs that do it are shown, and no shorter ones exist, because every shorter time was ruled out before. If it cannot: could it break right after it has held for that long, from any state at all? If that is impossible too, it holds for ever. This is induction over time ([`claims.ts`](src/silicon/prove/claims.ts)).

**Guesses.** Many true claims do not follow from themselves, because they leave out something else that the chip never does. So the chip first runs at random, and whatever never turned out otherwise is written down: a bit that stays, two that agree, two that are never set together ([`guess.ts`](src/silicon/prove/guess.ts)). A wrong guess costs time and nothing more, since each has to be proven along with the claims.

**Proof.** What was found to hold is asked again from nothing, as two formulas of their own, and counts only if the proofs of both pass the two checkers ([`certify.ts`](src/silicon/prove/certify.ts)). What is left to trust is the second checker and the way from the text to those two formulas.

**What it costs.** In Node on an Apple M4, in processor time, medians of five runs, with the proofs checked:

| Chip | Gates | Bits remembered | Settled in | Verdict |
| :-- | --: | --: | --: | :-- |
| A lock | 232 | 36 | 0.46&nbsp;s | opens at tick 11 |
| A queue | 62 | 22 | 0.02&nbsp;s | both claims hold for ever |
| Adders | 175 | 0 | 0.06&nbsp;s | they always agree |
| Turns | 78 | 16 | 0.06&nbsp;s | all 15 claims hold for ever |
| A divider | 228 | 23 | 0.43&nbsp;s | both claims hold for ever |

The simple way is to try. It runs beside the search on the page, 32 chips at a time in a thread of its own ([`tries.ts`](src/silicon/prove/tries.ts)). In Node it gets through 11&nbsp;million ticks of the lock in a second of processor time, once the engine has compiled it. Eleven ticks of the lock can go in 2⁵⁵ ways, and it has yet to find one that opens it. In a queue whose check for “full” is left out it finds the fault at once, sooner than the search. But it can never say that there is none.

**Why is this so?** A click on a number or a gate shows the inputs that settle it, back to the first tick, and the words of the text that were at work ([`why.ts`](src/silicon/logic/why.ts)). The inputs that are not lit could have been anything. Where one of two reasons would do, the one with the shorter story is told. It need not be the shortest that there is.

**Picture.** Each tick is a sheet of gates, with what goes in on the left and what comes out on the right. Links between two sheets are what the chip remembers. The story of the chosen value is orange, and it fades with the ticks.

**Tests.** In [`tests/silicon`](tests/silicon):

- 400 small random chips are explored state by state. A claim is proven exactly where no state that can be reached breaks it, and otherwise the inputs are as few ticks long as that exploration says. In 150 of them something is assumed that may be impossible to keep to.
- The second look never confirms a claim that the exploration refutes, whether it goes back one tick or four.
- Written calculations come to what arithmetic says, for random texts and random inputs.
- Whatever is told as a reason forces the value, with everything else set at random.
- The sentences of the page are tested as well: which of them stands there when a claim is broken, proven, left open or found by chance.

**Limits.** Induction can fail to settle a claim that is true. The page then says for how many ticks nothing goes wrong, at most 1,000, and that the rest is not settled. If the random tries break such a claim, it shows how, without saying that there is no shorter way. A chip can have up to 100,000&nbsp;gates here, and its picture up to 8,000. There is one clock and no voltage, delay or wiring, and nothing here can be sent to a factory.

</details>

<p align="right"><a href="#-deep-dives">↑&nbsp;Deep&nbsp;dives</a> · <a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

### An optimiser on trial

_A function is written as text at `/compile`, an optimiser takes work out of it, and each of its steps is proven for every input that there is._

**Source.** [`build.ts`](src/compile/graph/build.ts) · [`optimise.ts`](src/compile/optimise.ts) · [`same.ts`](src/compile/proof/same.ts) · [`terms.ts`](src/compile/proof/terms.ts) · [`watch.ts`](src/compile/proof/watch.ts) · [`apart.ts`](src/compile/proof/apart.ts) · [`judge.ts`](src/compile/rules/judge.ts) · [`divide.ts`](src/compile/passes/divide.ts) · [`write.ts`](src/compile/text/write.ts)<br>
**Tests.** [`tests/compile`](tests/compile)

<details>
<summary><b>Read the deep dive</b></summary>

<br>

**Why.** Every program goes through an optimiser before it runs, and hardly anyone looks at what came out. A mistake in there is hard to find, because the text of the program is right. One number in four billion is enough, and no test will try it.

**Principle.** A function becomes a graph in which each value is made once ([`build.ts`](src/compile/graph/build.ts)). Eight kinds of step change it, such as moving something out of a loop, or multiplying where there was a division ([`passes`](src/compile/passes)). No step says why it should be right. The graphs before and after are handed to a part of the program that does not know what was done ([`same.ts`](src/compile/proof/same.ts)).

**Loops.** Nobody can go through all rounds of a loop, as there may be billions. So both programs are cut at the heads of their loops. They run side by side on a few inputs, and whatever was equal every time is written down: this variable here is that product there ([`watch.ts`](src/compile/proof/watch.ts)). These are guesses. Then it is asked of each piece between two cuts whether they still hold at its end if they held at its beginning. Those that fail are dropped, and the rest is asked again. What is left holds for ever, and it has to be enough for both to end in the same way. From something impossible anything would follow, so a proof counts only if all that it takes for given was so at moments that there really were.

**Writing it alike.** Most questions need no search. Sums, products, shifts and divisions are brought into one form, in which `(x + y) * 2` and `y + x + (x << 1) - x + y` are the same thing ([`terms.ts`](src/compile/proof/terms.ts)). What does not fit is given to the search of [the machine that proves a no](#a-machine-that-proves-a-no), from the inside out, and its proofs have to pass two checkers.

**Dividing.** A processor takes much longer to divide than to multiply. To divide a number of 32 bits by ten, it is enough to multiply it by 0x33333333, to add that number once more, and to drop the lower 33 bits. That such a product is right for all four billion numbers is settled by a handful of comparisons at the places where it would go wrong first, and the optimiser looks for its number with the same test ([`divide.ts`](src/compile/passes/divide.ts)).

**If it is wrong.** That a proof fails does not make two programs different. So an input is looked for. Random numbers come first, then those that the programs name themselves: `x * 5 == 123456789` says what `x` has to be. At last both programs are followed with the inputs left open. What is found is run, and smaller numbers that show the same are told instead if there are any ([`apart.ts`](src/compile/proof/apart.ts)). If there is neither a proof nor an input, the page says that it is not settled.

**A rule of your own.** The book of the optimiser holds rules such as `x % C => x & (C - 1) if C & (C - 1) == 0 and C != 0`. A visitor can add one. Both of its sides are functions, so the same question settles it, for each type of number on its own ([`judge.ts`](src/compile/rules/judge.ts)). `x / 2 => x >> 1` is true for numbers without a sign and wrong for −1. Used on a function all the same, it shows what becomes of it.

**What it costs.** In Node on an Apple M4, in processor time, medians of five runs, with all proofs checked. Work is a rough count: a division is twelve, a multiplication three, a decision two and most other things one.

| Function | Steps | Work before | Work after | Proven in |
| :-- | --: | --: | --: | --: |
| A picture, 16 by 9 points | 5 | 5,682 | 2,238 | 0.50&nbsp;s |
| A power, to the 1,000th | 1 | 351 | 131 | 0.03&nbsp;s |
| A check sum of one letter | 3 | 82 | 42 | 0.13&nbsp;s |
| A weekday | 3 | 93 | 56 | 0.04&nbsp;s |
| Digits of 987,654,321 | 2 | 255 | 120 | 0.02&nbsp;s |

The simple way is to try every input. For the check sum, which has only one, JavaScript went through all 4,294,967,296 of them in 95 seconds of processor time and found no difference either. That is some 750 times as long as the proof takes, and for the three inputs of the picture it would be 2⁶⁴ times as long again.

**The listing.** What the page shows after each step is written from the graph, in the language that it came from and without a single jump ([`write.ts`](src/compile/text/write.ts)). So it can be read in again, and it means the same. A value keeps its name through all steps, which is why each line can glide to its new place.

**Tests.** In [`tests/compile`](tests/compile):

- Functions at random are run by somebody who walks along the text and has never heard of graphs. The graph comes to the same, and so does every graph that the optimiser makes of it, and so do their listings once they are read in again.
- In other functions at random one thing is broken, as an optimiser might do it. Whatever is then called the same is the same on many inputs, and each difference that is claimed shows when it is run.
- A rule that is wrong for one number only is used on functions at random, with variables around it that take an induction to understand. It is never proven for a function in which that number shows.
- Terms and circuits come to what the machine comes to, for every operation and for random values, also where a product of 64 bits looks like a division.
- Each rule of the book is proven for exactly those types that it is used for, and refuted for the others.
- The factors for some 400 divisors are tried at the numbers where they would go wrong first.

**Limits.** The language has whole numbers of 32 and 64 bits and no memory, so there are no arrays and no pointers. A division of 64 bits stays a division. How much time the saved work is worth on a processor is not measured. Steps that change how a loop is counted can stay unsettled, and so can long products of unknowns. The search for a proof ends after a set amount of work, which takes some ten seconds of processor time, and so does the one for a difference. Two programs that both go on for ever count as the same, and that one of them goes on for ever where the other does not is never claimed, since no run could show it. What is left to trust is the way from the text to the graph, the one form for terms, the step from one round to the next, and the last checker.

</details>

<p align="right"><a href="#-deep-dives">↑&nbsp;Deep&nbsp;dives</a> · <a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

### A picture without guessing

_At `/exact` a formula in x and y is drawn with a proof for every pixel: there is a point in it, or there is none._

**Source.** [`settle.ts`](src/exact/plot/settle.ts) · [`picture.ts`](src/exact/plot/picture.ts) · [`floats.ts`](src/exact/plot/floats.ts) · [`wholes.ts`](src/exact/plot/wholes.ts) · [`algebra.ts`](src/exact/formula/algebra.ts) · [`scout.ts`](src/exact/plot/scout.ts) · [`check.ts`](src/exact/plot/check.ts) · [`around.ts`](src/exact/plot/around.ts) · [`shape.ts`](src/exact/curve/shape.ts) · [`column.ts`](src/exact/curve/column.ts) · [`factor.ts`](src/exact/curve/factor.ts)<br>
**Tests.** [`tests/exact`](tests/exact)

<details>
<summary><b>Read the deep dive</b></summary>

<br>

**Why.** A program that draws y&nbsp;=&nbsp;tan(x) usually works the formula out at the corners of every pixel and draws where the sign changes. So it draws a line down every pole, where nothing is, and leaves out two circles that lie closer together than its corners. It cannot know better, because it has only looked at points. A pixel is an area, and to say something about all of it takes another kind of arithmetic.

**Principle.** Each number is a pair here, a lower and an upper end, and each step rounds outwards. What goes in is a whole square, and what comes out are ends that no point of the square can pass ([`float.ts`](src/exact/numbers/float.ts)). Four things can be proven with that ([`settle.ts`](src/exact/plot/settle.ts)):

- **Nothing is here.** The ends leave no room for the formula to be true.
- **All of it is true.** They leave no room for anything else.
- **Something is here.** At one point the left side is less than the right, at another it is more, and between them both sides have a value everywhere and never jump. Then on the way they have to meet. This last condition is what keeps the poles empty.
- **Two curves meet here.** Where two equations have to hold at once, the way round a small square is walked in 48 stretches. The two differences, taken together, have a direction on each of them. If it turns once in all, both are zero together somewhere inside, though nobody can say where ([`around.ts`](src/exact/plot/around.ts)).

The picture begins with squares of 64&nbsp;pixels and cuts only what is not settled ([`picture.ts`](src/exact/plot/picture.ts)). So large empty parts cost next to nothing. A pixel that stays open gets more and more time, until it has been in vain so often that no more is spent on others like it.

**Closer ends.** When x occurs twice, both occurrences are treated as if they were free of each other, and the ends lie too far apart. If that settles nothing, the page asks how fast the formula grows in the square and starts from the value in its middle. At a pole or a jump it takes what lies on either side one by one ([`machine.ts`](src/exact/plot/machine.ts)). And where both parts of a quotient come to nought at the same point, as in sin(x)/x at x&nbsp;=&nbsp;0, it lies where the quotient of their slopes does, by the mean value theorem of Cauchy ([`limits.ts`](src/exact/plot/limits.ts)).

**Two machines.** One uses the processor's own numbers, with its own sine, exponential and logarithm, since JavaScript does not say how wrong its built-in ones may be ([`functions.ts`](src/exact/numbers/functions.ts)). The other works in whole numbers of any length and has functions of its own ([`wholes.ts`](src/exact/plot/wholes.ts)). It takes over where the first runs out of digits, which is how a pixel can be 10⁻⁴⁰ wide.

**The scout.** Where hundreds of lines run through one pixel, a few points rarely find both sides of any. A scout therefore tries thousands of points with plain, rounded arithmetic, and nothing it says is believed ([`scout.ts`](src/exact/plot/scout.ts)). It only names two points, and the machine finds out whether they prove anything. Where a pole or a jump runs through the pixel as well, it brings two such points closer and closer together with the change of sign still between them, so that what may not lie between them comes to lie outside. It also looks for the pole itself and for points right beside it.

**Algebra.** That sin²(x)&nbsp;+&nbsp;cos²(x)&nbsp;=&nbsp;1 holds everywhere cannot be shown with ends, however close they are. So each side is first brought into a form in which equal things look equal: sine and cosine become powers of&nbsp;e, and every rule about angles becomes the one rule that exponents add up ([`algebra.ts`](src/exact/formula/algebra.ts)). A sum such as x²&nbsp;+&nbsp;y²&nbsp;−&nbsp;2xy never changes its sign, so its root is taken as on paper, and the question becomes one about x&nbsp;−&nbsp;y ([`squares.ts`](src/exact/formula/squares.ts)).

**The second look.** Every verdict comes with its evidence: the boxes, or the two points. When the picture is there, a checker goes through all of it with the slow machine and more digits ([`check.ts`](src/exact/plot/check.ts)). In the eleven pictures below it refused none of 793,059&nbsp;proofs.

**All of the plane.** A picture ends at its edge. If a formula is made of whole powers of x and y and their quotients, the page goes on by algebra and settles the whole plane: how many pieces the curve has and which are closed, into how many parts it cuts the plane, and every point at which it turns or meets itself. For two equations it gives every point that they have in common, and for an inequality it looks at the edge of where it is true.

- **Columns.** Something can only happen above certain x, the roots of one polynomial, a resultant ([`plane.ts`](src/exact/curve/plane.ts)). Between two of them the branches run side by side. So the curve is looked at right there and once in between, and what comes out is a graph. Its pieces are counted, and Euler's formula gives the parts of the plane ([`shape.ts`](src/exact/curve/shape.ts)).
- **Exact numbers.** Such an x is mostly no fraction. It is named by a polynomial that cannot be split, and by which of its roots it is. Splitting goes by way of a prime, whose factors are lifted to a high power of it and put together ([`factor.ts`](src/exact/curve/factor.ts)). Sums and products of such a number are zero exactly if nothing is left after a division, so no digit has to decide it ([`column.ts`](src/exact/curve/column.ts)). Of any coordinate the page shows up to a thousand digits.
- **Tips.** A tight bend looks like a tip at any scale. The sign of the formula on two rays from the point tells them apart, and it is that of the first slope along the ray that is not exactly zero ([`rays.ts`](src/exact/curve/rays.ts)).
- **Twice.** All of it is done once along x and once along y. If the two do not agree on the pieces, the closed ones, the single points and the parts, the page says nothing.

**What it costs.** For 1,328&nbsp;×&nbsp;620&nbsp;pixels in one thread, in Node on an Apple M4, in processor time, medians of five runs. The page shares the work among up to six threads:

| Formula | Proven | Usual way | Usual mistakes | Left open |
| :-- | --: | --: | --: | --: |
| Interference | 2.4&nbsp;s | 0.22&nbsp;s | 22,346&nbsp;pixels missing | 0 |
| A pole | 63&nbsp;ms | 0.15&nbsp;s | 3,720 too many | 0 |
| Thin as a hair | 94&nbsp;ms | 0.24&nbsp;s | 1,452 missing | 0 |
| A field | 2.6&nbsp;s | 0.22&nbsp;s | 153 missing | 0 |
| A weave | 2.0&nbsp;s | 0.24&nbsp;s | 645 of either kind | 0 |
| Without end | 0.13&nbsp;s | 0.17&nbsp;s | 78 missing | 0 |
| The same twice | under 1&nbsp;ms | 0.30&nbsp;s | 2,392 missing | 0 |
| Two powers | 0.60&nbsp;s | 0.21&nbsp;s | none | 0 |
| Four ovals | 65&nbsp;ms | 0.35&nbsp;s | none | 0 |
| Nine points | 19&nbsp;ms | 0.48&nbsp;s | none | 0 |
| One point | 1&nbsp;ms | 0.16&nbsp;s | none | 0 |

A pixel counts as wrong only if no pixel beside it is right, so a line that is off by one place is forgiven. The whole plane took 13&nbsp;ms for Four ovals and 4&nbsp;ms for Nine points. Counting patches of equal sign on 600&nbsp;×&nbsp;600&nbsp;points instead was wrong about the parts for 13 of 200 random curves of degree&nbsp;3 ([measurements](docs/measurements.md#the-whole-plane)).

**Tests.** In [`tests/exact`](tests/exact):

- Random formulas of fractions are asked at the corners, the middle and other points of every pixel, in exact arithmetic. No point contradicts a verdict of either machine.
- Random formulas with every function there is are asked by the processor's own functions. Where a line was proven between two points, halving the way between them again and again has to end where both sides come together, and not at a jump.
- Both machines keep the true value between their ends, for random formulas and squares, and never contradict each other where four pixels meet.
- What is too large or too small for the processor is still told apart from zero, and quotients of nought over nought stay close to the number that they come to.
- Sums that are multiplied out from a random root lead back to it, and what only looks like a square does not.
- Every proof convinces the checker, and the same evidence for another verdict does not.
- For random lines, curves seen from the side, slanted or moved, and curves whose shape is in books, the pieces and parts come out as they have to. The empty pixels of a proven picture fall into as many parts as algebra counts, and every point that algebra names lies in a pixel that is proven to hold one. Tips and bends are told apart in any position, also where neither coordinate is a fraction.
- What an inequality leaves out has the same edge as what it lets in, for random curves with parts that count twice.
- Factors multiply back to the whole and hold no shorter one, and roots are as many as the chain of Sturm says.
- About fifty rules from school books are found to be the same, and formulas that only look alike are not. Terms that are written anew at random stay the same.
- π, e and other constants have their published digits.
- Down to a pixel of 10⁻⁶⁰ a circle stays a line without a gap.

**Limits.** What only touches can stay open, for a curve that never crosses to the other side leaves no two points to show. Squares and products are taken apart, and so is a square that is hidden in a sum of powers of x and y, but not every case is one of these. Where two curves touch without crossing, the walk around their point does not turn, and up to a few pixels stay open. The whole plane is settled only for whole powers of x and y that add up to 16 at most. In a quotient no point of the curve may fall out because something is divided by zero there, as at the origin of y&nbsp;=&nbsp;x²/x. After twenty seconds the page gives up. A dense curve of degree&nbsp;6 took 1.1&nbsp;s in the median, and one of the ninth degree 5.7&nbsp;s. Two sides that are the same for a reason that is not known here stay open as well. Seen from very far away, a formula with poles in both directions takes long and is not finished: tan(x)&nbsp;=&nbsp;tan(y), 300 units high on 144,000&nbsp;pixels, took 44&nbsp;s of processor time and left 5,966 of them open. Zooming out costs as well where numbers outgrow the processor: Interference, seen 4&nbsp;times as wide as it opens, took 55&nbsp;s and left 5,466 of 823,360&nbsp;pixels open. Until then whatever nobody has looked at yet is hatched. Where an exponent is no fixed number, only what is above zero can be raised. One variable more, or a curve given by a parameter, is not possible. And all of it rests on the code that reads the formula and on the few lines that say what follows from two signs, which both machines share.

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
  accDescr: A full window of 30 intervals updates the learned refresh rate, the 10th percentile of the last 240 intervals. Within 1 s of the last change the tier is held. If the window's p90 is over 1.45 times refresh for the second window running, the tier steps down, and the failed tier's backoff starts at 2 s and doubles with each later failure. If p90 has been under 1.2 times refresh for 3 s, GPU time is at most half of refresh and the next tier's backoff is over, the tier steps up. Otherwise the tier is held.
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

_The site reads its own code and runs it, with a parser, a linker and a JavaScript machine of its own, and typesets every file as a page on which the names lead to their definitions, the lines show their values, and each value can say why it is what it is._

**Source.** [`src/mirror`](src/mirror) · [`src/atlas`](src/atlas) · [`literate.ts`](src/lib/literate.ts) · [`sourceAtlas.ts`](src/lib/sourceAtlas.ts) · [`src/app/source`](src/app/source)<br>
**Tests.** [`tests/mirror`](tests/mirror) · [`tests/atlas`](tests/atlas) · [`literate.test.ts`](tests/literate.test.ts)

The flowchart follows a file from the disk to its page and to the map:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','themeCSS':'.edgeLabel p { padding: 1px 5px; margin: 0; } .labelBkg { border-radius: 3px; } .flowchart-link { stroke-width: 2px; } .transition { stroke-width: 2px; }','themeVariables':{'fontSize':'14px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','secondaryColor':'#ffe3d6','tertiaryColor':'#f4f4f2','clusterBkg':'transparent','clusterBorder':'#8b8b92','titleColor':'#5c5c62','edgeLabelBackground':'#ffffff','textColor':'#111112'}}}%%
flowchart LR
  accTitle: From a file to its page
  accDescr: Every file under src is read at build time, and by the machine again when a visitor asks. The parser makes a tree, the tokens and the comments of it. The scopes tell for each name which declaration it means inside the file. The linker follows imports from file to file until it finds where a name is defined. From the tokens, the comments and the links come the pages, one for each file, and from the imports alone the map. The machine turns the tree into steps, runs a test of the file with them and puts the values beside the lines of the page, and it can follow any of them back to where it came from, or run the test again with another value and compare both runs. TypeScript's own parser and checker look at the same files in the tests and must agree, and so must Node.js about what programs do.
  files["every file<br/>under src"] --> parser["parser"]:::sig
  parser -- "tree" --> scopes["scopes"]:::sig
  scopes -- "names" --> linker["linker"]:::sig
  parser -- "tokens,<br/>comments" --> pages(["a page<br/>for each file"])
  linker -- "definitions,<br/>uses" --> pages
  linker -- "imports" --> map(["the map"])
  parser -- "tree" --> machine["machine"]:::sig
  machine -- "values, and<br/>why they are so,<br/>when asked" --> pages
  judge["TypeScript,<br/>in the tests only"]:::soft -. "must agree" .- parser
  judge -. "must agree" .- linker
  node["Node.js,<br/>in the tests only"]:::soft -. "must agree" .- machine
  classDef sig fill:#ff4f00,stroke:#ff4f00,color:#111112
  classDef soft fill:#ffe3d6,stroke:#ff4f00,color:#111112
```

<details>
<summary><b>How it works</b></summary>

<br>

**Why.** A portfolio that asks to be judged on its code should let you read that code without leaving the site, and the pages must never drift from the repository. A listing alone does not explain much. What a reader needs at every name is the answer to "what is this?", and that takes a program that understands the code.

**Principle.** TypeScript is read in three steps, none of which uses TypeScript:

- **The tree.** A lexer that goes one token at a time is told by the parser what may come next, because only the parser knows whether a slash divides or begins a pattern ([`lexer.ts`](src/mirror/language/lexer.ts)). In the few places where the language cannot be read from left to right, such as `(a, b)`, which may turn out to be the head of a function, one reading is tried and given up if it leads nowhere ([`cursor.ts`](src/mirror/language/cursor.ts)). Failed places are kept in mind, so brackets inside brackets do not double the work.
- **The names.** Every name is held against the scopes around it, for values and for types, which are two worlds in TypeScript ([`scope.ts`](src/mirror/language/scope.ts)).
- **The links.** An import is followed through every file that only hands it on, to the line that defines it ([`linker.ts`](src/atlas/linker.ts)).

**What a page shows.** Comments in column 0 become prose beside the code they stand above, and the code keeps its line numbers. A comment inside a function goes into the margin as well, right beside what it describes, if that is at least as high as its words are ([`margin.ts`](src/lib/margin.ts)). It follows the reader down to where that code ends. On a narrow screen it stands above it. A name that is defined elsewhere leads there. Resting on a name, or tapping it, shows its first line, what its comment says and how often it is used; the other places on the page where it stands light up. With the keyboard, <kbd>Tab</kbd> enters the code and the arrow keys go from name to name. Above the code stand the files that it needs and those that need it. Names in the prose are links as well, if the file defines them, takes them from another, or if they can mean only one thing in the whole site.

**Run it.** A test is the best example there is of what a file does. So every page of which some test shows anything has a button that runs one, the real one from [`tests/`](tests), in a Web Worker. Beside each line stands its value, and lines that did not run turn grey. *Step*, *Back* and the slider go to any moment, *This line again* goes to the next time the same line ran, and so does a click on any line, or its number typed into the bar. A number with `≈` in front is rounded. The values that are underlined belong to calls that are still open at that moment, and the others were left by calls that are over ([`record.ts`](src/mirror/trial/record.ts)). A long value is cut short, and pressing it in the bar tells all of it: the same test runs once more, up to that moment. Up to six tests can be chosen, those that are fewest imports away ([`trials.ts`](src/atlas/trials.ts)). `npm run rehearse` tries them, and the one that comes to most of the file stands first ([`rehearse.ts`](src/atlas/rehearse.ts)).

**Why?** A value raises the question of where it is from, and the next one the same question again. So beside the value in the bar stands *Why?* (<kbd>W</kbd>). It names the place where the value was worked out, however many variables and calls it has gone through since. Below that it says what it was made from, what said where to look, the decisions without which it would not have been worked out, and the call in which that happened. Each of these is a value too. Press one, and it is asked the same, until the way ends at something that somebody has written down. In the code the lines that the value came through light up, threads in the margin lead to its nearest causes, and what had no part in it steps back ([`WhyPanel.tsx`](src/components/source/WhyPanel.tsx), [`threads.ts`](src/components/source/threads.ts)).

**What if?** The next question is what would have happened otherwise. *What if?* (<kbd>I</kbd>) takes any expression in place of the value, such as `it + 1`, `[]` or `!it`. The old value is called `it`, and every name that is known in that line can be used. The same test then runs again with this one change, or with it every time. The page says whether the test would still pass, which lines come to something else, and which of them run only now or not at all any more. *Next difference* goes from one to the next, here and in the values beside the code, with the old one struck through ([`WhatIfPanel.tsx`](src/components/source/WhatIfPanel.tsx)).

**What does it check?** A test that passes does not say what it has an eye on. This question makes the file wrong on purpose, one line at a time: a number is one more, a yes is a no, a text has a letter too many. Where the test still passes, nobody would notice a mistake, and the page lists these lines. If such a change leaves no other trace in the run, it says that as well ([`doubt.ts`](src/mirror/whatif/doubt.ts)).

**Why not?** A grey line did not run. *Why not?* names what kept it from that: a decision that only ever went the other way, something that was thrown, a function that nobody called, or something that is still being waited for. A decision is also put to the test. It is turned round, the test runs again, and the page says whether the line runs then, or what else is in its way ([`unrun.ts`](src/mirror/whatif/unrun.ts)).

**The machine.** None of this needs `eval` or the debugger of the browser:

- **Steps.** The tree of the parser becomes a list of small steps for a machine with a stack ([`compiler.ts`](src/mirror/machine/compile/compiler.ts), [`machine.ts`](src/mirror/machine/machine.ts)). A call is an object, not a call of the machine itself. So a generator or an `await` is a call that is put aside ([`sleepers.ts`](src/mirror/machine/sleepers.ts)), and the recursion of a program cannot overflow the stack of the page.
- **Objects.** Prototypes, accessors, private names, symbols, proxies, typed arrays, dates and big integers behave as in the language, and nearly the whole standard library is written for the machine ([`builtins`](src/mirror/machine/builtins)). Numbers are added and functions like `Math.sin` are worked out by the browser.
- **Patterns.** Regular expressions have an engine of their own, with lookbehind, named groups and sets. It remembers what has failed, so `^(a+)+$` cannot take for ever ([`match.ts`](src/mirror/pattern/match.ts)).
- **A limit.** A program gets so many steps and no more. One that never ends stops all the same, and *Run on* gives it more.
- **A witness.** While a file is watched, each of its expressions tells what it came to, for which call. Up to 400,000 of these are kept, and any moment is put together from them when it is asked for.

**How it knows why.** Nothing is guessed from the text of the program:

- **Every value has a number.** Whenever something happens to a value, that gets a number, and what it was made from is written down with it ([`trail.ts`](src/mirror/why/trail.ts)). The numbers move as the values do, through variables, lists, objects and single bytes of memory. For every step of the machine a rule says how ([`rules.ts`](src/mirror/why/rules.ts)), and for the built-in functions it is said what each of them looks at and what it changes ([`library.ts`](src/mirror/why/library.ts)).
- **Decisions count as well.** That a line ran at all is due to the last decision that could have led around it. Which one that is follows from the places at which the ways of a function come together again ([`regions.ts`](src/mirror/why/regions.ts)). If a variable kept its value only because a decision went the other way, that decision is named too.
- **Nothing is kept until somebody asks.** The machine does the same in every run. So the run is repeated up to the moment in question, and only then is each step followed. Of the last two million events all is known. For an older one the run is repeated once more ([`inquiry.ts`](src/mirror/trial/inquiry.ts)).
- **Few of them are told.** Most events only hand a value on. They are passed over until one is found that changed it ([`reasons.ts`](src/mirror/why/reasons.ts)).

**How two runs are compared.** One more round of a loop moves everything after it. So two lists of what happened say little about each other:

- **The change is a guest.** The expression is compiled behind the end of the file and looked up as though it stood where the value does. The file and its steps stay as they are, and until the moment comes both runs do the same ([`guest.ts`](src/mirror/machine/compile/guest.ts)).
- **They are matched by their structure.** Two values belong together if they are from the same round of the same loop, in the same branch of the same call. Where a decision comes out the other way, each run goes its own way until the place where both ways meet again. If one of them throws, they meet where that is caught, or outside ([`course.ts`](src/mirror/whatif/course.ts), [`beside.ts`](src/mirror/whatif/beside.ts)).
- **Objects are compared by what is in them at that time.** Later they may hold something else. So a number is worked out at once from everything that can be reached in an object, and only this number is kept ([`digest.ts`](src/mirror/whatif/digest.ts)).
- **What a line did not get past is in the steps.** From the line one goes back to the decision that it hangs on, and from there to the one before, until there is one that was made ([`hurdle.ts`](src/mirror/whatif/hurdle.ts)).

**The map.** [`/source`](src/app/source/page.tsx) draws every file as a dot and every import as a line that runs down. A file stands below everything that it needs, and the places are chosen so that all lines together are as short as they can be ([`map.ts`](src/atlas/map.ts)). Pointing at a dot lights up what the file needs and what needs it. On a phone a finger that slides over it does the same. The search above it finds every file, by its name or by what it says of itself, and every exported name. Below follow 89 modules with a summary written by hand, in reading order ([`sourceIndex.ts`](src/lib/sourceIndex.ts)).

**Cost.** All of this happens while the site is built. To read and link 586 TypeScript files of this repository takes 1.3&nbsp;s of processor time. TypeScript's checker needs 14&nbsp;s to tell the same names apart, but works out every type on the way. To parse the files takes 0.40&nbsp;s here and 0.47&nbsp;s there ([Measurements](docs/measurements.md)). A reader loads the finished page, and the words for the cards once a name is pointed at. The machine comes only with the first press of the button, with the files that the test needs. It takes 15 to 28&nbsp;million steps a second here. That is 10 to 90&nbsp;times slower than V8, which compiles to machine code, and 6 to 25&nbsp;times slower than V8 without its compiler. To write down 400,000 values adds 0.2 to 1.3&nbsp;s, and to show a moment takes about 5&nbsp;ms. To follow a step costs 4 to 5&nbsp;times as much as to take it. So an answer to *Why?* takes 0.15&nbsp;s in the median of all pages and about 2&nbsp;s on the slowest, asked at the moment with which each page begins. At the very end of up to 30&nbsp;million steps it is 3.3&nbsp;s in the median of 22 pages, and 17&nbsp;s on the slowest. What lists and objects held takes up to as long again, and is told after the answer. Whatever one presses next is there in 5&nbsp;ms in the median. *What if?* runs the test three more times and follows two of these runs, which takes about ten times as long as the test alone: 3.5 to 3.8&nbsp;s in the median of 22 pages with 2.5&nbsp;million steps each, and 6.6&nbsp;s on the slowest. To run a test twice and hold the two lists of values against each other takes half as long where the test is short, but calls 162 lines different where *What if?* finds 30. An answer to *Why not?* takes 0.3&nbsp;s in the median, and to try one mistake for *What does it check?* about as long as the test itself ([Measurements](docs/measurements.md)).

**Tests.** TypeScript is the judge here and nowhere else:

- [Every token, every comment and every node](tests/mirror/agreement.test.ts) of the whole repository is compared with TypeScript's, and so is [every name](tests/atlas/linker.test.ts) and the place that it leads to. At the last count these were 861,561 tokens and comments, 623,764 nodes and 181,247 names.
- [Snippets](tests/mirror/snippets.test.ts) of the corners of the language are changed at random, one token at a time. Both parsers must accept the same texts and give the same trees, or both refuse.
- [Random programs](tests/mirror/scope.test.ts) full of names that hide each other are linked and held against the checker.
- [The machine](tests/mirror/machine.test.ts) has to print what Node.js prints, for programs about every part of the language and for random ones. For this version 10,000 random programs were compared, and none differed. The [patterns](tests/mirror/pattern.test.ts), [dates](tests/mirror/dates.test.ts), [proxies](tests/mirror/proxies.test.ts), [iterators](tests/mirror/iterators.test.ts) and [typed arrays](tests/mirror/memory.test.ts) are held against Node.js as well, each on random input.
- [The values beside the lines](tests/mirror/trial.test.ts) are checked with functions whose values are tied to each other by sums, which must hold at every single moment. The nearest test of every page is run for 300,000 steps, and none may fail.
- [The reasons](tests/mirror/why.test.ts) are put to the test by changing everything else. Every number that is not named among the reasons of a value is replaced by another one the moment it is made, and the value has to stay as it is. That holds for random programs and, number by number, for all those with which the machine is compared with Node.js. Whatever is said to have been handed on unchanged must be the same value at both ends. The other way round, every number that is named as a source of a value in a set of small programs has to change it when it is another. Programs that do nothing but choose put the decisions to the test: one number or one answer that is not among the reasons is turned round, the program may then go any other way, and the value has to come out the same. In half of these runs only that counts as a reason which can be reached by pressing one answer after the other, so no decision is lost on the way. For this version 28,000 such programs were tried, and none differed. [Every built-in function](tests/mirror/library.test.ts) is called on every kind of object, to see whether it changes anything that it is not known to change.
- [A changed run](tests/mirror/whatif.test.ts) has to print what Node.js prints if the change is written into the text of the program. Which values of two runs belong together is worked out a second time, from both runs written down as trees, and has to be the same for every value and for everything that one of them has left out. If a value is exchanged for itself, nothing may be different. For this version 6,000 random changes were tried, and none differed. [What is said of lines that did not run](tests/mirror/instead.test.ts) is tried out on random programs. The decision that is said to be in the way is turned round in the text, and the line has to run then, or not, as the page says. If the line lies inside that decision, all others are made by chance, and it must still not run. Every mistake that a test is said to notice or not is written into the text as well, and Node.js has to agree.
- On [the pages](tests/atlas/pages.test.ts), no line of a file may be missing, every link must lead to the line that gives the name out, and on the map an import may run upwards only where two files need each other. [The margin](tests/atlas/margin.test.ts) may lose no line either, and no note may stand beside code that it is not about.

**Limits.**

- **Not all of TypeScript.** Decorators, `with` and the older forms of modules are refused, with a message that says where. This repository uses none of them.
- **Not the shaders.** The WGSL and GLSL inside template strings are set as text. Their names lead nowhere yet.
- **No types.** In `a.b`, the page knows `b` only if `a` is a module. What a member of an object is would take a checker.
- **Not every test.** Those that read from the disk or compare with TypeScript or Node.js cannot run on a page. Many others need more steps than a visitor would wait for. They stop on the way, and the page says that nothing has failed so far.
- **Not all of the library.** Of `Intl` only numbers and dates are there, with the tables of the browser. `Atomics.wait`, `\p{RGI_Emoji}`, `eval` and what the language keeps only for old pages, such as `RegExp.$1`, are missing. WebAssembly is handed to the browser. The clock and chance are those of the machine, the same in every run.
- **Why has its limits.** *Why?* does not name a decision that kept something from being put into a list or an object, or a function from being called that would have changed the value. What a built-in function makes counts as made from all that it was given, unless more is known about that function. And what is older than two million events is left out of the count of lines and events.
- **What if, as far as it was looked.** Of something with more than about 4,000 parts only some are compared, and in a run with very many large values only the first few of each. The page says so if that may have hidden a difference. Of what a function holds on to only numbers, texts and the like are compared, and not the objects. A run that was stopped is compared up to there. A mistake that makes a test take far longer, more than about three times as long, is listed by itself, as nobody knows how it would end.
- **No room, no margin.** A comment inside a function whose code is shorter than its words stays in the listing, as does one at the end of a line.

</details>

<p align="right"><a href="#-deep-dives">↑&nbsp;Deep&nbsp;dives</a> · <a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

### Instruments

_A HUD shows the visit you are in (its Web Vitals, a frame histogram and the field's telemetry), with a fuzzy command menu and a layout grid beside it._

**Source.** [`vitals.ts`](src/lib/vitals.ts) · [`stats.ts`](src/lib/field/stats.ts) · [`DevOverlays.tsx`](src/components/DevOverlays.tsx) · [`PerformanceHud.tsx`](src/components/PerformanceHud.tsx) · [`fuzzy.ts`](src/lib/fuzzy.ts) · [`CommandMenu.tsx`](src/components/CommandMenu.tsx) · [`Commands.tsx`](src/components/Commands.tsx)<br>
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
  hud["HUD<br/>PerformanceHud"]:::sig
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

**Structure.** Six rules shape the instruments:

- **Fetched on first use.** The menu's search field is on every page. What it searches, with the name of every source module, comes when it first opens, and so does the HUD. What is typed meanwhile is searched as soon as the list is there. This took 9.8&nbsp;kB off the first load of every page ([`useFetched.ts`](src/lib/useFetched.ts)).
- **CLS.** It uses the metric's session-window definition: gaps under 1&nbsp;s, windows under 5&nbsp;s, the largest window wins ([`vitals.ts:103-120`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L103-L120)).
- **INP.** Here it is the longest event duration of the worst interaction. That is a simplification of the Web Vitals definition, which drops outliers on long visits ([`vitals.ts:124-135`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L124-L135)).
- **Long animation frames.** They come from the LoAF API where it exists, and from `longtask` elsewhere.
- **Frame intervals.** They are recorded, one `requestAnimationFrame` callback per frame, only while the HUD is open. They live in component state, not a store, because nothing else needs them ([`PerformanceHud.tsx`](src/components/PerformanceHud.tsx)).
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
- **Source modules.** Every `.ts` and `.tsx` file under `src`, keyed by a `slug` made from its path, with the `title` and `summary` that its first comment gives ([`sourceAtlas.ts`](src/lib/sourceAtlas.ts)). 84 of them have a `title`, a `summary` and `topics` written by hand in [`sourceIndex.ts`](src/lib/sourceIndex.ts). Each is parsed into sections, each holding its starting `line`, its `prose` blocks and its `code`. Routes: `/source/[slug]` and, for the cards of its names, `/source/[slug]/names.json`.
- **Social cards.** One per project, post and source module listed by hand, drawn by [`og.tsx`](src/lib/og.tsx). Route: `…/opengraph-image`. Pages name their card only when `SITE_URL` is set ([Reference](#-reference)).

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
| `rehearse` | Tries the tests that the source pages offer, which takes a few minutes, and writes down which one each page begins with ([Literate source](#literate-source)) |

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
| `PROPERTY_RUNS` | Each property's own count: 200 in the harness, 30 to 500 where a test sets one | Sets the number of runs for every property; CI sets `1000` |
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

Unless a paragraph gives another date, the figures were measured on 2026-12-21, on the code at commit [`19121af`](https://github.com/667700996/Mk.02-React-WebStudio/tree/19121afd75c7b293d6a5fd585e7f426bd23b4e5c), on an **Apple M4 (Mac16,12), Node 22.18.0, Google Chrome 159 headless**. Browser runs were made against `npm start`, at a 1440×900 viewport and 2× density. Headless Chrome has no physical display, so its frame clock is 60&nbsp;Hz. The field element measured 1440×859, a 2880×1718 drawing buffer.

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

<a id="four-paths"></a>**Four paths on a GPU, one picture.** All four held all 65,536 particles, each at a frame p95 of 16.7–16.8&nbsp;ms at 60&nbsp;Hz. GPU time was 3.22&nbsp;ms (WebGPU, worker), 3.72&nbsp;ms (WebGL2, worker), 3.20&nbsp;ms (WebGPU, main thread) and 3.81&nbsp;ms (WebGL2, main thread). That is near a fifth of the 16.7&nbsp;ms budget; the governor's busy veto would start at half. These are single readings and do not rank the paths.

<details>
<summary><b>How the four readings were taken, and what they do not show</b></summary>

<br>

Each path was read once, in its own load, separate from the three HUD loads. The frame p95 is the field's own, over the HUD's latest half-second window, measured where the field renders (in the worker for the worker paths).

Each GPU time is one frame's timer result, and the default path alone read 3.20–4.19&nbsp;ms across the three HUD loads. These single readings therefore do not separate the paths; they show that each one runs the full field well inside the budget.

The two APIs time slightly different work. WebGPU's timestamps run from the compute pass to the end of the render pass and leave out the copy to the canvas ([`webgpu.ts`](src/lib/field/webgpu.ts)). WebGL2's timer query spans all four passes, the blit included ([`renderer.ts`](src/lib/field/renderer.ts)).

</details>

<a id="hot-paths"></a>**Hot paths.** `npm run bench` warms up, then runs 20–40 batches. Each entry gives the median, then p10–p90 in the median's unit. The machine was idle, and three runs agreed within 5%.

- **Compile the bouncy spring to `linear()`.** Solve, sample and simplify: 0.144&nbsp;ms (0.141–0.156).
- **Simplify a 1,000-point spring curve.** 0.024&nbsp;ms (0.024–0.025).
- **Governor, 10,000 frame samples.** 0.947&nbsp;ms (0.929–1.015).
- **Parse the 15 `/source` modules of that commit.** 2,703&nbsp;lines by `wc -l`: 1.76&nbsp;ms (1.72–1.83), with the lexer of that time. What the pages cost now is under [Literate source](#literate-source).
- **Fuzzy-match five labels against four queries.** 1.93&nbsp;µs (1.91–1.97).
- **Shader debugger, added later.** On 2026-12-29, with other work on the machine: 4.5&nbsp;ms to compile the WGSL and 1.26&nbsp;ms to interpret one particle. In WebAssembly, 4,096 particles took 1.49&nbsp;ms, and four particles 660 frames ahead 1.45&nbsp;ms.

> [!TIP]
> Load matters. With a server and a browser running on the same machine, the first five benchmarks read 3–4× slower: 0.58&nbsp;ms, 0.09&nbsp;ms, 3.4&nbsp;ms, 5.5&nbsp;ms and 6.1&nbsp;µs, in list order. Compare runs on an idle machine.

<a id="bundle"></a>**Bundle.** These sizes were measured again on 2027-01-01, on the code as it is now. The first five rows come from the route table that `npm run build` prints, the last two from each file in `.next/` through gzip with `-9n`:

| Item | Size |
| :-- | --: |
| The home route's own JavaScript | 8.84&nbsp;kB |
| Home page first load, as Next.js reports it | 121&nbsp;kB |
| First load of `/trace`, 48.2&nbsp;kB of its own included | 171&nbsp;kB |
| First load of `/shader`, 45.3&nbsp;kB of its own included | 169&nbsp;kB |
| Shared by all routes | 104&nbsp;kB |
| Home page JavaScript before the field starts, root layout included | 128.0&nbsp;kB |
| Field worker entry and loop, fetched after first paint | 12.5&nbsp;kB |

Sizes are gzip. The first-load figure from Next.js leaves out the 7.3&nbsp;kB root-layout chunk; counting it gives the 128.0&nbsp;kB row, polyfills for old browsers aside. The HUD's JS row (143 in the HUD screenshot) counts in KiB and includes scripts fetched later; the [HUD's JS breakdown](docs/measurements.md#hud-js) gives the parts.

The two chunks in the last row are 13.9&nbsp;kB and 19.0&nbsp;kB before compression: the worker's entry with the governor, the loop and the shaders, and both backends. The governor also ships in the home page's own chunk, about 0.7&nbsp;kB gzip, because `Field.tsx` imports its starting-tier function from it. On the main-thread path the page fetches the backends' chunk and one of 5.4&nbsp;kB gzip with the loop and the shaders, and uses the home page chunk's copy of the governor.

The build prerenders 1,374 routes, as listed in its prerender manifest: 486 pages, 470 of them source pages, 471 lists of names, one for each source page and one for the search, 320 files that the tests on those pages need, 92 social cards, the 404 page, `robots.txt`, the favicon, and the feed and the sitemap, which are 404 answers until they have something to list.

Not measured: Lighthouse, other devices, Firefox and Safari. Lighthouse budgets in CI are on the [Roadmap](#-roadmap).

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Quality and correctness

_674 tests hold the systems and the code around them in place, and CI runs them all on every push to `main`._

By suite: `mirror/machine` 27, `loop` and `mirror/snippets` 20 each, `fragment` and `ranges` 18 each, `handles` 17, `edges`, `ground/stage`, `shader/language` and `trace` 15 each, `exact/formula`, `exact/picture`, `loupe` and `shader` 14 each, `decide/questions`, `exact` and `ground/layout` 13 each, `decide/sat`, `exact/curve`, `literate`, `mirror/trial`, `silicon/language` and `silicon/run` 12 each, `atlas/pages`, `exact/numbers` and `exact/whole` 11 each, `governor`, `mirror/pattern` and `silicon/claims` 10 each, `law`, `mirror/dates`, `mirror/inquiry`, `prove` and `spring` 9 each, `atlas/linker`, `exact/edges`, `exact/page`, `mirror/memory`, `pairs`, `picture`, `software` and `watch` 8 each, `exact/roots`, `mirror/proxies`, `silicon/inquiry` and `write` 7 each, `exact/algebra` and `faults` 6 each, `architecture`, `atlas/margin`, `choices`, `folds`, `fuzzy`, `mirror/instead`, `mirror/patterns`, `mirror/why`, `mirror/world` and `trace/telling` 5 each, `contact`, `decide/pace`, `derive`, `exact/squares`, `flowLine` and `mirror/iterators` 4 each, `color`, `format`, `keyboard`, `labStills`, `mirror/reading`, `mirror/regions`, `mirror/scope`, `mirror/whatif` and `storedFlag` 3 each, `decide/web`, `decide/workers`, `ground/collections`, `mirror/agreement`, `mirror/digest` and `vitals` 2 each, `decide/arena` and `mirror/library` 1 each. CI runs property tests at 1,000&nbsp;runs ([The check pipeline](#the-check-pipeline)); its triggers are under [Development](#-development).

Each of the [Deep dives](#-deep-dives) names what its suite pins, under **Tests**: [A GPU particle field, off the main thread](#a-gpu-particle-field-off-the-main-thread), [A shader debugger on the CPU](#a-shader-debugger-on-the-cpu), [A debugger for your own shader](#a-debugger-for-your-own-shader), [A quality governor, not a guess](#a-quality-governor-not-a-guess), [Springs compiled to CSS](#springs-compiled-to-css), [Literate source](#literate-source) and [Instruments](#instruments). [Not tested](#not-tested) lists behaviours the tests are known to leave uncovered.

Four behaviours outside the deep dives that could regress silently are each held in place by a test:

- **Dates never shift with the build machine's time zone.** [`format` · formats date-only strings without shifting the day](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/format.test.ts#L8)
- **Shortcuts work on non-Latin layouts.** [`keyboard` · falls back to the physical key on non-Latin layouts](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/keyboard.test.ts#L12)
- **Malformed requests never throw.** [`contact` · treats malformed request bodies as missing fields instead of throwing](tests/contact.test.ts)
- **Colour tokens parse in every notation they use, and hex and `rgb()` agree.** [`color` · parses every notation the tokens use](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/color.test.ts#L11) · [hex and rgb() agree on every colour](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/tests/color.test.ts#L26)

### The check pipeline

`npm run check` runs the same four steps as CI; CI also sets `PROPERTY_RUNS=1000` ([`ci.yml`](.github/workflows/ci.yml)). Each step was timed on its own with its npm script, on an idle Apple M4 with a warm cache: ESLint 1.6&nbsp;s, typecheck 1.1&nbsp;s, tests 0.5&nbsp;s and `next build` 8.9&nbsp;s. Timed as one command, `npm run check` took 11.4&nbsp;s. Those times are from before the engines had tests that generate and run many programs: on a busy machine on 2027-01-01 the tests took 156&nbsp;s at CI's 1,000&nbsp;runs, which is why CI splits them into four parts.

### Property tests without a framework

[`property.ts`](src/lib/property.ts) and its [runner](tests/support/property.ts) are a harness of 135 lines on seeded mulberry32 generators[^mulberry]. Inputs are drawn in sequence, so replaying run n needs the same seed and at least n runs. A failing input is then shrunk: the harness remembers the random numbers it was made from, leaves some out, makes others smaller and builds the input anew, as long as it still fails. So no type of input needs shrinking rules of its own.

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

The 674 tests leave described behaviours uncovered in at least twelve areas, from the canvas claim and the shaders to the governor's constants. The index lists them, and it grows as more mutations are run. Each one can be removed or loosened without failing a test, at the default property runs and at CI's 1,000&nbsp;runs.

<details>
<summary><b>The index, by area</b></summary>

<br>

- **Canvas claim.** The order in which WebGPU claims the canvas ([Hard problems, and what solved them](#hard-problems-and-what-solved-them)); no measured run met a WebGPU refusal, so none of them exercised the fallback after one.
- **Shaders that draw.** Checked only by running each path in a browser ([Four paths](#four-paths)). What they compute is tested on the CPU, against buffers and pictures recorded from two GPUs, but no test runs a GPU ([A shader debugger on the CPU](#a-shader-debugger-on-the-cpu)).
- **Field.** Touch input being ignored, the wait for idle before boot, the WebGPU-first order and its `?field=webgl2` override. The renderers' side of a device loss, a runtime error and a context restore. The page's off-screen and hidden-tab signals, how it carries out the order of attempts (the order itself is tested) and its reaction to the pause control. The drawing-buffer clamp, the ink-density law, the point size, the fade's per-second multiplier and its per-frame 1.5/255 floor ([Hard problems, and what solved them](#hard-problems-and-what-solved-them), [A GPU particle field, off the main thread](#a-gpu-particle-field-off-the-main-thread)).
- **Loop.** Still to Paused, the theme redraw, the replay order, a renderer that throws (only one that returns nothing is tested). The tier's resolution scale and the pointer velocity ([A GPU particle field, off the main thread](#a-gpu-particle-field-off-the-main-thread)).
- **Governor.** The half of the pause rule for intervals that are not positive. The cooldown, also after a stall, the restart of the overrun count after a step down, the 3&nbsp;s headroom wait and its restart on any window without headroom. The choice of the 10th percentile for the learned refresh, the near-30&nbsp;fps and steadiness conditions of the 30&nbsp;Hz rule. The start rule for four&nbsp;cores or fewer and whether failed probes keep coming ([A quality governor, not a guess](#a-quality-governor-not-a-guess)).
- **Springs and transitions.** The velocity half of the settling rule, the 0.002 tolerance of the shipped easings, the width of the critical band, the `cubic-bezier` fallback where `linear()` is missing. The view-transition skip under reduced motion and the 1.2&nbsp;s release of a stalled view transition ([Springs compiled to CSS](#springs-compiled-to-css)).
- **Source pages.** The `@ts-`, `prettier` and `#region` directives that stay with the code. Entities in the text of JSX are shown as they are written, and the cards, the search and the keys of the pages are checked by hand in a browser, not by a test ([Literate source](#literate-source)).
- **Instruments.** The CLS and INP rules; the fallback to `longtask` where long-animation-frame entries are missing; the HUD recording frames only while it is open. In the command menu, substrings ranking above scattered letters and the word-start bonus within scattered matches ([Instruments](#instruments)).
- **Elsewhere.** The post loader's rules, the theme script that prevents a flash, the contact route's status codes, the security headers, `isTypingContext` and the single-key switch in the menu and the overlays (only its stored value is tested).
- **Loop constants and start state.** The device-pixel-ratio cap of&nbsp;2, the 500&nbsp;ms stats cadence, the 1/20&nbsp;s step cap and the random start time ([A GPU particle field, off the main thread](#a-gpu-particle-field-off-the-main-thread), [A quality governor, not a guess](#a-quality-governor-not-a-guess), [Architecture](#-architecture), [`field-uniforms.md`](docs/field-uniforms.md)).
- **Governor constants.** The ten-core threshold of the T3 start rule, the 240&nbsp;Hz clamp, the 250&nbsp;ms pause threshold and the run of 3 stalls. The backoff's 2&nbsp;s start, growth factor of&nbsp;2 and 60&nbsp;s cap, the idle-GPU limit of the 30&nbsp;Hz rule. The length of the 240-interval history, the 30-frame window, the 90th percentile its overrun and headroom rules read, and the overrun, busy-veto and headroom thresholds ([A quality governor, not a guess](#a-quality-governor-not-a-guess)). Each can be moved some way without failing a test; the [ranges that pass](docs/measurements.md#governor-ranges) are in the measurements doc.
- **Instruments constants.** Five of the eight rating limits: both of CLS's, INP's good one and both of TTFB's ([Instruments](#instruments)).

</details>

At least four changes pass at the default property runs and fail only at CI's 1,000&nbsp;runs. [Caught only at CI's scale](docs/measurements.md#ci-scale) lists them, and [Mutation checks](docs/measurements.md#mutation-checks) gives the procedure behind this index.

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Accessibility

_All motion stops under reduced motion, a button pauses the loops for everyone else, and an axe-core audit of 18 routes in both themes found 0 violations._

It covers at least one route of every page template except the 404 page ([procedure](docs/measurements.md#accessibility-audit)). It is automated, so it finds only what a rule can detect.

- **Result.** 0 violations from axe-core 4.11.0, injected into the production build, on 2026-12-31.
- **Routes.** 14: `/`, `/trace`, `/shader`, `/work/halo`, `/work/flux`, `/work/axiom`, `/about`, `/blog`, `/contact`, `/colophon`, `/source`, `/source/spring`, `/privacy`, `/terms`.
- **Conditions.** Light and dark, 28 runs in total, at 1440×900; the same 28 were also run at 390&nbsp;px, without the open phone navigation.

Beyond the audit, what the code does and does not do:

- **Motion.** Under `prefers-reduced-motion`, reveal animations, view transitions, artwork loops and every CSS transition stop, and the scroll-progress bar is hidden ([`_base.scss`](src/styles/_base.scss)). The field simulates 180 steps at once, shows the result as a still and schedules no animation frames. That is [tested](tests/loop.test.ts), as is turning it on mid-visit, when the field holds its last frame. `/trace` opens paused, and **One frame** moves it a step at a time.
- **Checked in Chrome.** On 11 pages, with reduced motion on, no element had a running animation or a transition with a duration, the command menu included. The colophon's play buttons, whose only job is to start a movement, are hidden.
- **Pause control.** **Pause motion** stops the field, the pulsing status dot and the artworks, which WCAG&nbsp;2.2.2 asks for. The button is under the hero and in every footer, and the command menu has the same action. The choice is stored and applied before first paint ([`MotionToggle.tsx`](src/components/MotionToggle.tsx)). Hover effects and page transitions still run.
- **Where the motion stops.** The field, the status dot and the artworks all stop under the system's reduced-motion setting and the pause control. The field and the HALO and FLUX artworks also stop out of view or in a hidden tab. The AXIOM artwork stops out of view or under the pointer, but keeps cycling in a hidden tab ([`AxiomArtwork.tsx:65-71`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/components/artwork/AxiomArtwork.tsx#L65-L71)).
- **Pause on the case-study pages.** There the playground can stop its artwork: AXIOM's Auto-trace checkbox, and HALO's Time scale and FLUX's Tempo sliders at 0 ([`ArtworkPlayground.tsx`](src/components/work/ArtworkPlayground.tsx)).
- **Keyboard.** The command menu, case-study stepping, the HUD and the grid all have shortcuts and visible focus ([`_base.scss`](src/styles/_base.scss)). The shortcuts <kbd>/</kbd>, <kbd>P</kbd> and <kbd>G</kbd> are single keys that work on any page outside text fields. The command menu turns them off, which is one of the ways to meet WCAG&nbsp;2.1.4 ([`shortcuts.ts`](src/lib/shortcuts.ts)). On the pictures of `/trace` and `/shader` the arrow keys do what a click does, one step further on. The theme switch is a radio group with arrow keys ([`ThemeSwitch.tsx`](src/components/ThemeSwitch.tsx)).
- **Semantics.** The command menu is a native `<dialog>` with an ARIA combobox and `aria-activedescendant` ([`CommandMenu.tsx`](src/components/CommandMenu.tsx), [`Commands.tsx`](src/components/Commands.tsx)).
- **Contrast.** Code in posts uses Shiki's high-contrast GitHub themes, and the source pages set it in the site's own inks; Shiki's dark one replaced `github-dark` after the axe-core audit flagged its contrast (commit [`394eae0`](https://github.com/667700996/Mk.02-React-WebStudio/commit/394eae0f)).
- **Progressive enhancement.** Content is never hidden without JavaScript: reveal animations apply only under a `.js` class ([`_base.scss`](src/styles/_base.scss)).

> [!NOTE]
> axe-core runs locally, not in CI. Adding it to CI is on the [Roadmap](#-roadmap).

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Design decisions

_Eleven choices shaped this code; each one states its reason, its price and where it is held in place._

- **Simulate on the GPU, and read particles back only to check them.** _Why:_ 65,536 particles cost a few milliseconds of GPU time. In the worker path they cost the main thread nothing. _Cost:_ the home page cannot say where any particle is; only `/trace` can. _Held by:_ [A GPU particle field, off the main thread](#a-gpu-particle-field-off-the-main-thread).
- **Compile the shader again instead of porting it.** _Why:_ a port explains itself, not the shader, and it drifts away without a sound. _Cost:_ a compiler of about 2,000 lines, before anything is built on it, that knows only the part of each language in use. _Held by:_ [A shader debugger on the CPU](#a-shader-debugger-on-the-cpu).
- **Run the loop in a worker through `OffscreenCanvas`.** _Why:_ input and layout never wait for the field's frames. _Cost:_ pointer, theme and size travel as messages. Where a canvas cannot be transferred, the same loop runs on the main thread, a second path to keep working. _Held by:_ [`field.worker.ts`](src/lib/field/field.worker.ts).
- **Ship two complete backends behind one interface, and a third made from them.** _Why:_ WebGPU runs where it exists, WebGL2 draws the same picture elsewhere, and the third compiles the GLSL for the processor where there is neither. _Cost:_ every shader exists twice, in WGSL and GLSL. A test fails if the two simulations differ by a bit; the shaders that draw are kept in step by hand. _Held by:_ [`backend.ts`](src/lib/field/backend.ts).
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
| Zassenhaus's factorisation, Hensel's lifting, the rule of Descartes and the chain of Sturm | The exact names of points on curves, and the count of a curve's pieces |
| Dynamic program slicing and precedence climbing | The answer to “why this value?”, and the parser of both shader languages |
| Runge–Kutta 4[^rk4] | The springs' independent oracle |
| mulberry32[^mulberry] | The seeds of the property tests |
| TCP congestion control[^tcp] | The model for the governor's probe and backoff |
| The CLS session window[^cls] | The CLS reading, as the metric defines it |

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Codebase

_All of it fits in 630 files and 88,603 lines, with the atlas behind the source pages, the field, its debugger and the exact pictures as the most commented areas._

The count covers the source, style, test and config files as they stood on 2027-01-02. Of those lines, 72,781 are code, 8,686 comments and 7,136 blank.

| Area (files) | Lines |
| :-- | :-- |
| [`src/ground`](src/ground) (25) | 2,487&nbsp;code, 443&nbsp;comments, 195&nbsp;blank |
| [`src/decide`](src/decide) (17) | 1,583&nbsp;code, 282&nbsp;comments, 158&nbsp;blank |
| [`src/mirror`](src/mirror) (87) | 14,570&nbsp;code, 2,027&nbsp;comments, 1,121&nbsp;blank |
| [`src/atlas`](src/atlas) (9) | 647&nbsp;code, 134&nbsp;comments, 80&nbsp;blank |
| [`src/silicon`](src/silicon) (25) | 1,930&nbsp;code, 338&nbsp;comments, 202&nbsp;blank |
| [`src/exact`](src/exact) (39) | 3,863&nbsp;code, 788&nbsp;comments, 362&nbsp;blank |
| [`src/styles`](src/styles) (15) | 5,093&nbsp;code, 218&nbsp;comments, 1,019&nbsp;blank |
| [`src/components`](src/components) (139) | 10,457&nbsp;code, 824&nbsp;comments, 967&nbsp;blank |
| [`src/app`](src/app) (30) | 2,018&nbsp;code, 17&nbsp;comments, 172&nbsp;blank |
| [`src/lib/field`](src/lib/field) (16) | 1,884&nbsp;code, 376&nbsp;comments, 297&nbsp;blank |
| [`src/lib/shader`](src/lib/shader) (30) | 5,391&nbsp;code, 816&nbsp;comments, 545&nbsp;blank |
| [`src/lib/trace`](src/lib/trace) (46) | 4,935&nbsp;code, 1,033&nbsp;comments, 537&nbsp;blank |
| [`src/lib`](src/lib), other (33) | 2,284&nbsp;code, 307&nbsp;comments, 234&nbsp;blank |
| [`tests`](tests) (104) | 15,124&nbsp;code, 1,019&nbsp;comments, 1,185&nbsp;blank |
| config, hooks, scripts, CI (15) | 515&nbsp;code, 64&nbsp;comments, 62&nbsp;blank |

**Method.** The count runs over `git ls-files` for `.ts .tsx .scss .mdx .md .mjs .yml .json`, excluding `docs/`, READMEs and the lockfile. A line is blank if empty after trimming, and a comment if it starts with `//` or lies inside a block comment. Shader code inside template strings counts as code, and its comment lines as comments. Per-area totals match `wc -l`.

[`src/atlas`](src/atlas), which makes the source pages, the field, [`src/lib/trace`](src/lib/trace), the debugger, and [`src/exact`](src/exact) are the most commented areas, at 17 to 19% of their non-blank lines against 10% overall.

<details>
<summary><b>Lines per file in the particle field</b></summary>

<br>

Inside `src/lib/field`, the two backends on a GPU are the largest files, and their shaders add 465 lines more.

The treemap shows the lines per file:

```mermaid
%%{init: {'theme':'base','fontFamily':'Helvetica, Arial, sans-serif','look':'classic','treemap':{'valueFontSize':14,'labelFontSize':16},'themeVariables':{'fontSize':'13px','primaryColor':'#f4f4f2','primaryTextColor':'#111112','primaryBorderColor':'#8b8b92','lineColor':'#8b8b92','textColor':'#111112','cScale0':'#ffc9b0','cScale1':'#ffe3d6','cScale2':'#f4f4f2','cScale3':'#e4e4e0','cScaleLabel0':'#111112','cScaleLabel1':'#111112','cScaleLabel2':'#111112','cScaleLabel3':'#111112'}}}%%
treemap-beta
  accTitle: Lines per file in src/lib/field, comments and blank lines included
  accDescr: 2,557 lines in all. Backends: webgpu.ts 443, renderer.ts, the WebGL2 one, 427, and software.ts, the one without a GPU, 231. Shaders: shaders.ts, GLSL, 254 and wgsl.ts, WGSL, 211. Control: loop.ts 351 and governor.ts 189. Wiring, nine small files: 451.
"src/lib/field · 2,557 lines":::root
    "Backends · two on a GPU, one without":::sec
        "webgpu.ts": 443:::leaf
        "renderer.ts": 427:::leaf
        "software.ts": 231:::leaf
    "Shaders · GLSL, WGSL":::sec
        "shaders.ts": 254:::leaf
        "wgsl.ts": 211:::leaf
    "Control":::sec
        "loop.ts": 351:::leaf
        "governor.ts": 189:::leaf
    "wiring": 451:::leaf
  classDef sec fill:#ffe3d6,fill-opacity:1,stroke:#8b8b92,font-size:16px
  classDef root fill:#f4f4f2,fill-opacity:1,stroke:#8b8b92,font-size:16px
  classDef leaf fill:#ffc9b0,fill-opacity:1,stroke:#8b8b92,stroke-width:1px,font-size:18px
```

<details>
<summary><b>Static image of this diagram</b></summary>

<br>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/media/diagrams/field-treemap-dark.svg"><img src="docs/media/diagrams/field-treemap-light.svg" alt="Static treemap of src/lib/field: backends webgpu.ts 443, renderer.ts 427 and software.ts 231 lines, shaders 254 and 211, loop 351 and governor 189, and nine small wiring files"></picture>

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
│   ├── ground/               containers, the stage for dots and links, graph layouts
│   ├── decide/               the search, its proofs and their checkers, the questions
│   ├── mirror/               a parser for TypeScript, and a machine that runs it
│   ├── atlas/                who defines and who needs what, and the map of it
│   ├── silicon/              a hardware language, its gates, and proofs about them
│   ├── compile/              an optimiser, and a proof for each of its steps
│   ├── exact/                formulas, numbers with two ends, proven pictures, and the algebra of curves
│   ├── app/                  routes (App Router), the API, feed, sitemap and social cards
│   ├── assets/fonts/         Geist, for the pages and the social cards
│   ├── components/           UI, HUD, command menu, field host, artwork
│   ├── hooks/                animation frame, in-view, reduced motion
│   ├── lib/
│   │   ├── field/            the GPU particle field (16 files)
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

- **Line links.** Links with a line number are pinned to commit [`19121af`](https://github.com/667700996/Mk.02-React-WebStudio/tree/19121afd75c7b293d6a5fd585e7f426bd23b4e5c) and show the file as it was at that commit. Links without a line number lead to the file as it is now.
- **Charts.** Two charts and the boot sequence are drawn from the `.mmd` files in [`docs/media/diagrams/`](docs/media/diagrams), once for each theme. The figures for the governor and the springs come from [`readme-data.ts`](docs/scripts/readme-data.ts), which runs the real modules:

  ```sh
  node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON \
    docs/scripts/readme-data.ts
  ```

- **Other figures.** They are re-checked by hand: test counts with `npm test`, hot paths with `npm run bench`, bundle sizes with `npm run build` and `gzip -9n`, and the codebase table by the method under [Codebase](#-codebase).

  The rest, such as the HUD table, the four-path GPU times, the axe result, the check-pipeline timings and the route count, follow the procedures in [`measurements.md`](docs/measurements.md).

[**CI**](.github/workflows/ci.yml) runs on every push to `main` and on every pull request; a newer push to the same branch or pull request cancels a run still in progress (`cancel-in-progress`). It has three jobs, on Ubuntu with Node 22: lint and types, the tests in four equal parts side by side, and the build. Together they do what these commands do:

```sh
npm ci
npm run lint && \
  npm run typecheck
PROPERTY_RUNS=1000 npm test
npm run build
```

While working, `npm run affected` runs only the tests that a change can reach. It follows the imports from the changed files ([`affected.ts`](scripts/affected.ts)). The same graph guards the architecture: engines may not import pages, React or each other in a circle ([`layers.ts`](scripts/layers.ts), [`architecture.test.ts`](tests/architecture.test.ts)).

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
- **GPU failures.** A failed WebGPU field restarts on WebGL2, and then without a GPU. It does not go back up until the page is loaded again ([Failure handling](#failure-handling)).
- **Isolated stalls.** A tier that keeps stalling past 250&nbsp;ms, but never three frames in a row, is not stepped down ([A quality governor, not a guess](#a-quality-governor-not-a-guess)).
- **Test coverage.** The tests leave described behaviours uncovered in at least twelve areas ([Not tested](#not-tested)).
- **Shader debugger.** It takes a visitor's fragment shader only as a single pass without textures, arrays or `struct`. Its agreement with the GPU has been measured on one GPU and one software renderer, and the run in whole numbers has been seen on that GPU alone ([A shader debugger on the CPU](#a-shader-debugger-on-the-cpu)).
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
- **Can the browser draw it at all?** Without WebGPU and WebGL2 it needs WebAssembly SIMD and a canvas in a worker. Where that is missing too, there is no field; the rest of the page works.
- **Is the browser idle yet?** The field starts once the browser is idle, or after 2.5&nbsp;s at most; if idle callbacks are missing, after a fixed 0.9&nbsp;s ([`Field.tsx`](src/components/Field.tsx)).

The HUD (<kbd>P</kbd>) shows a Field section with the backend and thread when the field runs, and none when no backend can run. After a failure the field starts again with the next one, and the section names it: WebGPU, WebGL2, then WebAssembly without a GPU ([Failure handling](#failure-handling)). Reloading the page starts over with WebGPU.

</details>

<details>
<summary><b>The field drops to fewer particles during a screen recording</b></summary>

<br>

That is the governor doing its job. A screen recorder adds its own load to the machine, frames miss their budget, and the tier steps down.

</details>

<p align="right"><a href="#-contents">↑&nbsp;Contents</a> · <a href="#top">↑&nbsp;Back&nbsp;to&nbsp;top</a></p>

## ◆ Glossary

_Each term is defined as this README uses it, in alphabetical order._

| Term | Meaning here |
| :-- | :-- |
| **Backoff** | The waiting time before a failed tier is retried: 2&nbsp;s after the first failure, doubling on each later one, up to 60&nbsp;s. |
| **Colophon** | The site's page about how it is built (`/colophon`), which runs its springs live and links each of the field's five paths. |
| **Compute shader** | A GPU program that is not tied to drawing; here, the WebGPU pass that moves every particle. |
| **Contour map** | A picture of a number over an area, with lines along which it is the same. |
| **Curl noise** | A velocity field taken as the curl of a noise potential, and so divergence-free. |
| **Damping ratio, ζ** | _c_ ÷ (2√(_km_)). Below 1 a spring overshoots; above 1 it creeps. |
| **Dynamic slice** | The part of one recorded run that a chosen value depends on. |
| **Fold** | A line along which the flow parts neighbours; in the literature, a ridge of the finite-time Lyapunov exponent. |
| **GLSL** · **WGSL** | The languages shaders are written in for WebGL2 and for WebGPU. |
| **Governor** | The code that chooses the field's quality tier from measured frame times ([A quality governor, not a guess](#a-quality-governor-not-a-guess)). |
| **HUD** | The performance overlay, opened with <kbd>P</kbd>. |
| **Interval arithmetic** | Arithmetic on pairs of numbers, a lower and an upper end, that rounds outwards, so that the true value is never lost ([A picture without guessing](#a-picture-without-guessing)). |
| **Lane** | One of the four slots of a WebAssembly vector; here each holds a different particle. |
| **LCP · CLS · INP · TTFB** | Largest Contentful Paint · Cumulative Layout Shift · Interaction to Next Paint · Time to First Byte. |
| **`linear()`** | A CSS easing function made of straight segments between stops. |
| **Literate source** | Code rendered with its comments as prose beside it. |
| **LoAF** | Long Animation Frames, a browser API reporting frames that took over 50&nbsp;ms. |
| **OffscreenCanvas** | A canvas whose drawing context lives in a worker. |
| **Oracle** | An independent way of computing the right answer, used by a test to check the real code. |
| **p10, p50, p90, p95, p99** | Percentiles; p90 is the value 90% of samples fall below. The governor uses p90 per window of 30 intervals and p10 over the last 240; the HUD shows p50 and p99 for the page and p95 for the field's own frames. |
| **Property test** | A test that checks a rule on many generated inputs instead of a few examples. |
| **RDP** | Ramer–Douglas–Peucker, which keeps adding the point farthest from a simplified curve until every point is within a tolerance of it. |
| **RK4** | The classical fourth-order Runge–Kutta method of numerical integration. |
| **Shader** | A program that runs on the GPU, once for every pixel (a fragment shader), every corner of a shape (a vertex shader) or every particle (a compute shader). |
| **Settling time** | The moment after which a spring's displacement and velocity both stay inside a small band around rest. |
| **Social card** (also called an OG image) | The image a link preview shows. Next.js generates one for each project, post and source module from `opengraph-image` routes; the other pages share one static image, and all of them need `SITE_URL` ([Data model and formats](#-data-model-and-formats)). |
| **Stop** | One point of a CSS `linear()` easing: an output value at a time percentage. |
| **Texel** | One pixel of a texture; here, of the 8-bit trail texture the particles are drawn into. |
| **Tier** | One of five quality levels, each a particle count and a resolution scale, that the governor moves between. |
| **Transform feedback** | WebGL2's way of writing vertex-shader outputs back into a buffer, used as a compute pass with rasterisation off. |
| **Twin** | The particle field as the CPU computes it, fed the same input as the GPU's. |
| **Type stripping** | Node running `.ts` files by erasing type annotations, with no compile step. |
| **WebGL2** · **WebGPU** | The two ways in which a web page can use the GPU. WebGPU is the newer one, and has compute shaders. |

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
