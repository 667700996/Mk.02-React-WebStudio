# How the README's numbers were measured

[← Back to the README](../README.md#-performance)

The README's measured figures, those in [Performance](../README.md#-performance), the check-pipeline timings and the accessibility audit, came from the procedures below, run on 2026-12-21 on an Apple M4 (Mac16,12) with Node 22.18.0 and Google Chrome 159; the demo was recorded on 2026-12-31, and most mutation checks were run on 2026-12-23. The bundle sizes were measured and the accessibility audit was run on 2027-01-01; the [shader debugger](#shader-debugger) from 2026-12-29 to 2026-12-31, and the checks marked so below on 2026-12-29. Counted figures, such as tests, lines and files, are recomputed from the repository. Re-run a procedure to check a number, or to measure your own machine.

## Repository commands

* **674 tests:** `npm test` (and `PROPERTY_RUNS=1000 npm test`, as CI runs it)
* **Script times (lint 1.6&nbsp;s, typecheck 1.1&nbsp;s, test 0.5&nbsp;s, build 8.9&nbsp;s, check 11.4&nbsp;s):** `time npm run <script>`, idle machine, warm cache, after one discarded run. The four steps sum to 12.0&nbsp;s unrounded; their rounded values add to 12.1. These times are from before the shader tests; with them, `npm test` took 19&nbsp;s on 2026-12-29 while other work was using the machine, and 26&nbsp;s with `PROPERTY_RUNS=1000`
* **Hot-path medians:** `npm run bench`, three runs on an idle machine. The bench labels the literate run 2,718 lines because splitting each file on newlines also counts the empty string after its final newline; `wc -l` counts 2,703. Both are for the 15 modules listed at the pinned commit; the comments have since been found by the [parser](#source-pages), which the bench runs beforehand
* **Page and bundle sizes:** the route table printed by `npm run build`, and gzip with `-9n` on each file in `.next/` for the last two rows of the README's Bundle table
* **1,374 prerendered routes:** the `routes` of `.next/prerender-manifest.json` after `npm run build`
* **Home page JavaScript, 128.0&nbsp;kB:** the scripts in `.next/server/app/index.html` except the `noModule` polyfills, each compressed by gzip with `-9n`, summed: what the page loads before the field starts. The field's two chunks, below, come on top
* **Field chunk sizes:** `gzip -9nc .next/static/chunks/<chunk>.js | wc -c` for the two chunks the worker loads; `-n` leaves the file name out of the header, as a server does

## Accessibility audit

axe-core 4.11.0 is already in `node_modules`, as a dependency of `eslint-plugin-jsx-a11y`. The audit injects it into each page of the production build, in both themes. Reveal animations are forced visible first, so that axe sees the final contrast. The script also needs puppeteer-core, which the project does not install, and `CHROME` set to a Chrome binary; the second block installs puppeteer-core and sets `CHROME`.

In one terminal:

```bash
npm run build
npx next start -p 3124
```

In another, with the script below:

```bash
npm i --no-save puppeteer-core
export CHROME=/path/to/chrome
node axe-audit.mjs
```

```js
// axe-audit.mjs: needs puppeteer-core and CHROME (see above).
import puppeteer from 'puppeteer-core';
import { readFileSync } from 'node:fs';

const AXE = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const BASE = 'http://localhost:3124';
const routes = ['/', '/trace', '/shader', '/decide', '/silicon', '/compile', '/exact', '/work/halo', '/work/flux', '/work/axiom', '/about', '/blog',
  '/contact', '/colophon', '/source', '/source/spring', '/privacy', '/terms'];

const browser = await puppeteer.launch({ executablePath: process.env.CHROME, headless: 'new' });
let violations = 0;
for (const theme of ['light', 'dark']) {
  for (const route of routes) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.evaluateOnNewDocument((t) => localStorage.setItem('theme', t), theme);
    await page.goto(BASE + route, { waitUntil: 'networkidle0' });
    await page.evaluate(() => document.querySelectorAll('[data-reveal]').forEach((e) => e.classList.add('is-visible')));
    await new Promise((r) => setTimeout(r, 900));
    await page.evaluate(AXE);
    const found = await page.evaluate(async () =>
      (await axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => `${v.id} (${v.nodes.length})`));
    violations += found.length;
    if (found.length) console.log(theme, route, found.join(', '));
    await page.close();
  }
}
console.log(`${routes.length} routes × 2 themes: ${violations} violations`);
await browser.close();
```

The 18 routes cover every page template except the 404 page: home, the six labs, case study, about, blog index, contact, colophon, source index, source module and the legal pages. The post template is not covered, because the site has no posts. The other `/source/[slug]` pages share the source-module template. Of those, 14 were audited as well on 2026-12-29, among them the three that run code, after that code had run; so was `/trace` while it explained a pixel. On 2027-01-01 two long ones followed, `/source/decide-solver` and `/source/exact-plot-picture`, with a name held by the keyboard, and `/source` while it was searched.

## Field and Web Vitals

These come from the site's own HUD, not from an external tool.

For the HUD loads, the four-path loads, the recorded accessibility audit and the demo, Chrome 159 ran headless with these flags (the `axe-audit.mjs` above is a minimal version that sets none):

```bash
--enable-unsafe-webgpu
--enable-gpu
--use-angle=metal
--ignore-gpu-blocklist
--hide-scrollbars
```

1. Start the production build: `npm start`. Open `/` in that Chrome at 1440×900 and 2× density (the 1440×859 field gives a 2880×1718 drawing buffer), in the dark theme.
2. Wait 12&nbsp;s for the governor to settle, click the page at (1200, 640) so it has focus, press <kbd>P</kbd> and wait 4&nbsp;s more: the HUD's frame rows count only the intervals since it opened.
3. Read the frame rate, the p50 and p99, GPU time, LCP, CLS and long animation frames, the rows of the README's table. Do this for three separate loads.
4. For the four paths on a GPU, open `/?field=webgpu` (the default path, asked for explicitly; [`Field.tsx`](../src/components/Field.tsx)), `/?field=webgl2`, `/?field=main` and `/?field=webgl2,main` once each, in loads separate from step 3 and with the same waits, and read the particles, GPU and frame p95 rows of the HUD's Field section.

The HUD, four-path, audit and demo runs used `next start -p 3124`, which serves the same build as `npm start`; the later breakdown loads below used rebuilds of the same commit, with byte-identical chunk files, on other ports. The HUD loads, the four-path loads and the audit used one persistent Chrome profile that earlier runs had already used; the HUD loads ran in the audit's browser straight after its 30 loads, and the four-path loads in a later launch. So the HTTP and shader caches were warm for every HUD load, the first included.

In the four-path loads no script was new to the HTTP cache, only each `?field=` document and, in the last load, four small route-prefetch responses (not scripts); only the first WebGL2 load compiled its shaders; and every one of them inherited the dark theme the profile already held.

<a id="without-a-gpu"></a>**Without a GPU.** Measured on 2026-12-30 with the working tree of that day, in Chrome 159 on the same M4, started with `--disable-gpu --disable-3d-apis --disable-features=WebGPU,WebGPUService`, so that no page can get either API. Each load used a fresh profile and the dark theme at 1440×900:

1. Open `/`, wait 12&nbsp;s, click an empty part of the page, press <kbd>P</kbd>, wait 4&nbsp;s and read the HUD's Field section: three loads at 2× density and one at 1×.
2. Open `/` with reduced motion, and note `performance.now()` in the first frame in which the field's host element is marked `ready`, which happens once the still is drawn: 1.91, 1.51 and 1.55&nbsp;s at 2×, 1.19&nbsp;s at 1×.

Other programs were running all the while, with a load average of 12 to 17, and the governor reacts to that: the same page settled at 4,096 particles in two loads (5.0 and 4.8&nbsp;ms, p95 33.2 and 16.7&nbsp;ms) and at 8,192 in the others (5.2 and 7.1&nbsp;ms, p95 16.7 and 33.4&nbsp;ms). The CPU time is that of the latest frame.

<a id="hud-js"></a>The HUD's JS row (143 in the README's HUD screenshot, labelled kB) is not the build's figure. It adds up the body size of every script the page fetched, as sent, and divides by 1,024, so its kB are KiB ([`vitals.ts:89-93`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L89-L93), [`vitals.ts:172`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L172)). On 2027-01-01, in a fresh profile, the home page showed 143. The scripts of that load break down as follows:

* the scripts loaded before the field starts, 128.0&nbsp;kB: 125.0&nbsp;KiB;
* the chunk of the field that the page itself asks for: 7.1&nbsp;KiB;
* the HUD, which comes when it is opened: 3.0&nbsp;KiB;
* the page chunks of `/source`, `/about` and `/contact`, which Next.js prefetches for the links in view: 7.7&nbsp;KiB in that load (another load may prefetch fewer of these chunks; without that of `/contact` it showed 140);
* the difference between what the server sent and `gzip -9n`: about 0.7&nbsp;KiB, because the server compresses a little less tightly and sends files under 1&nbsp;KiB uncompressed.

GPU time needs timer queries: `timestamp-query` in WebGPU, `EXT_disjoint_timer_query_webgl2` in WebGL2. Without them the HUD shows `n/a`.

## Mutation checks

The README's [Not tested](../README.md#not-tested) index comes from mutation runs made on 2026-12-23 against the pinned commit, in a scratch copy of `src/`, `tests/` and `package.json` with its dependencies installed, never in the repository:

1. Make one change to the source: remove a rule, or loosen or tighten a constant (for example the cooldown, a threshold or the device-pixel-ratio cap).
2. Run `npm test` at the default property runs, then again with `PROPERTY_RUNS=1000`, as CI does. For a threshold, repeat steps 1 and 2 with a series of values to find the range that passes.
3. If removing or loosening the behaviour leaves every test passing in both runs, it goes in the index. A test that fails only when a value is tightened does not count as covering the rule, because the rule can still be removed or loosened unnoticed.

No test runs a shader on a GPU, although the simulation shader is compiled and run on the CPU. The canvas-claim order has no test either, although one with a stub `navigator.gpu` and a canvas that records its `getContext` calls could pin it in Node. These, and behaviours with no test file at all, such as the security headers in `next.config.ts`, are listed from reading the code and the tests, not from a mutation.

The code added on 2026-12-29 was checked the same day, by the same procedure on the current files: the stall rule, the held frame under reduced motion, the check on a rebuilt context and the stored settings. The other values in the table below come from the earlier runs; for the backoff, its growth, the overrun, the headroom, the percentile and the T3 start, a few passing values were run again and still pass.

<a id="ci-scale"></a>**Caught only at CI's scale.** At least four changes pass at the default property runs and fail only at CI's 1,000 runs: making the governor's overrun rule act on a single window, removing its clearing of the overrun count when an on-time window comes between two overruns, reading each window's 95th percentile instead of its 90th, and setting the spring's stop positions back to a fixed two decimals of a percentage, a bug listed under [Hard problems, and what solved them](../README.md#hard-problems-and-what-solved-them). Some window lengths behave the same way; the [Governor ranges](#governor-ranges) list them.

<a id="governor-ranges"></a>**Governor ranges.** The values each governor constant can take with every test still passing, at the default property runs and at 1,000 (`src/lib/field/governor.ts`):

| Constant, shipped value | Passes | Fails |
| :-- | :-- | :-- |
| T3 start cores, 10 | 9 to 12 | 8, 13 |
| First backoff, 2&nbsp;s | 1, 1.5, 4, 10 | 0.001, 0.25, 3, 6.5 |
| Backoff growth, 2 | 1.5, 3, 4 | 1, 1.25, 1.49 |
| 30&nbsp;Hz idle GPU, 8&nbsp;ms | 2.51 to 14 | ≤&nbsp;2.5, 14.01 |
| History, 240 | 66 to 665 | 65, 666 |
| Pause threshold, 250&nbsp;ms | 100 to 330 | 340 |
| Stall run, 3 | 3, 4 | 1, 2, 5, 8 |
| Window percentile, 0.9 | 0 to 0.933 (frames 1 to 28) | 0.94, 0.95&nbsp;† (frame 29); 0.97, 1 (frame 30) |
| Window, 30 frames | 1&nbsp;to&nbsp;6, 11&nbsp;to&nbsp;18, 21&nbsp;to&nbsp;35, 37&nbsp;to&nbsp;59, 61&nbsp;to&nbsp;79, 81&nbsp;to&nbsp;84, 88, 95, 96 | 7&nbsp;to&nbsp;10, 19&nbsp;to&nbsp;20&nbsp;†; 36, 60, 80, 85&nbsp;to&nbsp;87, 89&nbsp;to&nbsp;94, 97&nbsp;to&nbsp;100, 110, 120, 150 |
| Overrun, 1.45 | 1.06 to 1.64 | 1.05, 1.645 |
| Busy veto, 0.5 | 0.075 to 0.735 | 0.07, 0.74 |
| Headroom, 1.2 | above ~1.05 | below ~1.05 |

* **Units:** the busy veto is a share of the refresh interval; idle-GPU values are in milliseconds and first-backoff values in seconds. The first-backoff values are not one range, so no single bound holds them.
* **Percentile and history:** the window percentile picks a frame by rank: of the 30 intervals sorted fastest first, it takes number ⌊p&nbsp;×&nbsp;30⌋&nbsp;+&nbsp;1, capped at 30 ([`governor.ts`](../src/lib/field/governor.ts)). The shipped 0.9 takes the 28th. Any value that takes the 28th or a faster one passes, and one that takes the 29th or 30th fails; 0 takes the fastest; a history with no length limit fails.
* **† Only at CI's runs:** window percentiles 0.94 and 0.95 and window lengths 7 to 10 and 19 to 20 pass at the default runs and fail only at 1,000. The passing lengths are not one range, so every length from 1 to 100 was run, and 110, 120 and 150.
* **Clamp and cap:** the 240&nbsp;Hz clamp passes at 120 and 480&nbsp;Hz and when removed; the backoff's 60&nbsp;s cap passes at 45&nbsp;s and when raised or removed but fails at 10 and 30&nbsp;s. No wider range was searched for them.

## Shader debugger

The figures under [A shader debugger on the CPU](../README.md#a-shader-debugger-on-the-cpu) come from the runs below, up to and including the seeded faults on 2026-12-29, the others on 2026-12-30.

**Against a GPU.** A page in Chrome 159 is given the site's own shader strings and runs them on WebGL2 (transform feedback) and WebGPU (compute), outside the site's renderers. The same 4,096 particles, drawn from `mulberry32(2026)`, and the same inputs go to the twin: 1/60&nbsp;s a frame, a 1440×900 field, from 123.4&nbsp;s of field time. The pointer rests for 300 frames, then circles. After 1, 60, 300 and 600 frames the GPU's buffer is read back and compared in pixels. Metal is the Apple M4; SwiftShader is Chrome's software renderer. The first 256 particles of these runs are the test fixture `tests/fixtures/gpu.json`. All of this was measured again on 2027-01-01, through WebGL2, after the pointer had been changed to draw particles in instead of pushing them away. The comparisons below with a port, and of the pictures, were made before that, while the pointer rested and so moved nothing.

| Run, 600 frames | Median,&nbsp;px | p99,&nbsp;px | Other life |
| :-- | --: | --: | --: |
| M4, start 123&nbsp;s | 0.0012 | 0.028 | 5 |
| M4, another seed | 0.0011 | 0.023 | 4 |
| M4, start 1,000&nbsp;s | 0.0024 | 0.034 | 7 |
| M4, start 10,000&nbsp;s | 0.016 | 282 | 51 |
| SwiftShader, start 123&nbsp;s | 0.0006 | 0.0097 | 0 |

* **Other life:** particles whose ages differ by more than a frame, because one side let them die and be reborn a frame before the other. From a start at 10,000&nbsp;s they are more than 1% of all, so they set the 99th percentile. The home page and `/trace` start at a random time under 1,000&nbsp;s.
* **Identical particles:** 1.3% of particles on the M4 still have all four numbers equal to the last bit after 600 frames, and 4.9% on SwiftShader.
* **On the page itself:** the same comparison runs live on `/trace`, against your own GPU. In these runs forecasts of two seconds missed by 0.0001 to 0.006&nbsp;px. The page starts the twin again from the GPU's numbers every 600 frames, so its error does not build up further.

**Against a port.** The port is ordinary JavaScript with 64-bit numbers, written by hand from the GLSL. Against WebGL2 on the M4 its median distance was 0.38&nbsp;px after 1 frame, 17&nbsp;px after 60 and 74&nbsp;px after 300. With only the literal 0.142857142857 rounded to 32 bits it was 0.0007&nbsp;px after 300. That literal decides `floor(p / 49)` for 5 of the 289 hash values. A port that rounds every step to 32 bits agrees as well as the compiled shader does.

**The picture.** The site's own renderers draw in Chrome 159 on Metal and on SwiftShader, and their pictures are read back. The twin starts from the GPU's particles after frame 1 and moves them by itself to frame 300. Then the last 96 frames are drawn again on the CPU, and each byte is compared with the GPU's, in windows of 15×15 pixels spread over the canvas. The share is of the pixels that hold ink on either side.

* **Length of memory:** with 64 frames 5.8% of the inked pixels came out different, because new ink keeps an older trace alive. Starting 96, 128, 192 or 300 frames back gave the same pixels.
* **One step at a time:** from the GPU's own particles and its own last picture, 300×200 pixels and 90 frames give 5.34 million comparisons, about 350,000 of them of pixels that a point touched. On WebGPU 13 differed on Metal and 12 on SwiftShader; on WebGL2 about 445 and 10. Nearly all of the 445 are at accent points, which are 1.6 times as large; the rule by which Metal rounds their edges was not found.
* **On the page:** `/trace` compares the same way, 121 pixels at a time. Of 80 clicks at random places on the M4 with WebGPU, 40 at each of 1× and 2× density, 79 gave 121 of 121 and one gave 119.

**Speed.** `npm run bench` at a load average of about 9. Each is a median: 1.92&nbsp;ms from WGSL to WebAssembly bytes, 0.56&nbsp;ms to interpret one particle with its trace, 0.74&nbsp;ms for 4,096 particles, 0.65&nbsp;ms for four particles 660 frames ahead, 8.8&nbsp;ms to draw 11×11 pixels again over 96 frames and 3.0&nbsp;ms to send 1,000 random particles through both shaders. At a load of 47 the first four were 8.0, 2.1, 2.6 and 2.4&nbsp;ms. In a fresh Node process the front end, the generator and the start of the module took 7.8 to 8.2&nbsp;ms together, in five runs at a load of about 3; at a load of 47 they took 41&nbsp;ms. Scalar JavaScript generated from the same tree, with every result rounded to 32 bits, took 15 to 26 times as long as the WebAssembly; without the rounding about 10 times.

**Seeded faults.** `node scripts/mutants.ts` changes one number, operator, swizzle or built-in of the WGSL at a time and compares 1,024 particles on 12 dispatches with the untouched GLSL. Of 426 faults the type checker refused 28 and 4 left the same 32-bit number. The comparison caught 388 of the other 394. It lists the six it missed: some may change nothing at all, the others need a rarer input. The search behind `/source/trace-faults` draws its inputs differently, on purpose near the edges, and tries up to 20,000. It caught 389 of the 394, half of them after one particle and the slowest after 8,511, and took 9&nbsp;ms in the median, shrinking included. The untouched shader passed 100,000 particles.

**The map.** Each statement of the field was cut out at random moments and run on both sides: 171,904 values from 2,686 cuts, on the M4 through WebGL2 and in the interpreter. 79% were the same to the last bit and the rest within 0.007%. The written programs also went through Chrome's own compilers: of 302 random GLSL programs all passed, of 302 in WGSL all but two, which held a constant that overflows.

**The proof.** The GLSL and the WGSL end in the same 3,808 nodes. That takes 12.5&nbsp;ms once warm and 38&nbsp;ms the first time. All 56 ways to swap two sides of a sum or product are proved harmless. Of 6 ways to move a bracket 2 are caught by a particle, in three runs of 20,000, and 4 stay open. None of the 394 seeded faults above is proved harmless.

**The folds.** Rings of 512 particles were dropped at 60 places that tear most, and their growth was compared with the forecast. After eight seconds the miss was 0.02% in the median, 1.7% at the 90th percentile and 2.9% at worst. The forecasts for eight seconds were between 7 and 29 times. Four seconds ahead no ring missed by as much as 0.005%; twelve seconds ahead the worst miss was 22%. While the folds were drawn, `/trace` at 1440×900 on the M4 kept a frame p95 of 16.8&nbsp;ms. The forecast of a ring was there 0.47 to 0.6&nbsp;s after it was dropped, in six drops, and on a page 390 pixels wide with the processor slowed four times after 3.2 to 3.9&nbsp;s, in five.

The exponent of the picture's 48×48 sample differs between the GPU and the CPU engine by 0.00003 on the M4 and 0.00002 on SwiftShader in the median, and by 0.0012 and 0.0011 at most. Both samples are the fixture `tests/fixtures/folds.json`. A picture with steps of 0.05&nbsp;s, as shown, and one with the field's own 1/60&nbsp;s have a correlation of 0.973.

**Flows of one's own.** On `/trace` with WebGPU on the M4, each example was put in force and read about ten seconds later. 99% of particles were within 0.0012&nbsp;px of the twin for "Two gyres", 0.0031 for "A jet", 0.0064 for "Rings" and 0.0116 for "Marble", 557 to 564 frames after the last start from the GPU's numbers. To compile an example, write it in the other language and prove the two alike took 10 to 25&nbsp;ms. Fourteen layers of noise in one potential left the twin and the GPU 220&nbsp;px apart, in the median, after ten seconds.

**Whole numbers.** The section "To the last bit" on `/trace` was run in Chrome 159 on the M4 (`--use-angle=metal`) and with SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader`), on a production build. It starts 4,096 particles from `firstState()` and gives every engine the same 600 inputs (`visitor`, both in `src/lib/trace/accord.ts`).

* **The whole panel:** 2.6&nbsp;s on the M4 (5.0&nbsp;s the first time), with no frame of the page longer than 49&nbsp;ms. On SwiftShader it took 54&nbsp;s, almost all of it the run as written, and one frame took 1.7&nbsp;s.
* **A step of 4,096 particles** on the M4: 0.07 to 0.12&nbsp;ms as written, 1.4 to 3.5&nbsp;ms in whole numbers. The first draw includes the driver's compiler: 1.6 to 2.9&nbsp;s on WebGL2, 1.1 to 1.3&nbsp;s on WebGPU.
* **Operation by operation:** 100,000 random inputs each, special values included, on the M4 and on SwiftShader. In whole numbers no bit differed from the processor on either. As written they differ, up to 88% of the results of `sin` on SwiftShader.
* **Operations:** 343,091 a particle and step, counted in the tree with every call written out.
* **Reported numbers:** the checksum multiplies and folds in the bits of every particle, one 32-bit word after another (`checksum` in the same file), and distances are for a field of 1200×800&nbsp;px.

**A stop that is foretold.** On `/trace`, in Chrome 159 on the M4 with a production build, the condition `length(p) < 0.003` was typed under "Stop when", and Play pressed after every stop. No pointer moved over the field.

| Run | Stops | Foretold | True on the GPU's numbers | p95 frame |
| :-- | --: | --: | --: | --: |
| WebGPU, 1440×900, light | 30 | 30 | 30 | 17.9&nbsp;ms |
| WebGPU, 1440×900, dark | 30 | 30 | 29 | 17.8&nbsp;ms |
| WebGPU, 390×844 | 30 | 29 | 30 | 17.8&nbsp;ms |
| WebGL2, 1440×900 | 30 | 30 | 30 | 18.2&nbsp;ms |
| WebGL2, SwiftShader | 5 | 5 | 5 | 210&nbsp;ms |

* **Foretold:** known at least one frame before. The one that was not came true in the frame right after another stop.
* **One frame of the lookout:** 0.57 to 0.59&nbsp;ms for 4,096 particles, in Node on the same machine.
* **A costly condition:** eighteen calls of `curl`, one inside the other, were asked of 512 or 1,024 particles in the end, and the page ran at 48 to 52&nbsp;fps in the first seconds.

**A visitor's shader.** The figures under [A debugger for your own shader](../README.md#a-debugger-for-your-own-shader) were taken on 2026-12-31 in Chrome 159 on the M4 (`--use-angle=metal`) and with SwiftShader. The shader that uses everything is `EVERYTHING` in `tests/support/visitors.ts`, the examples are in `src/lib/trace/samples.ts`.

* **Colours:** 300 random pixels of a canvas of 272×170 or 351×219, rounded to bytes. "The mark", "Clouds", "Three roots" and the shader that uses everything gave 300 of 300 on both renderers. "Tiles" gave 294 on the M4 and 192 on SwiftShader, because of its random numbers.
* **Lines:** each line that can be drawn, at 25 pixels, in the first and the third round and at the end: 159 lines and 11,925 values. Two values agree if they are within 0.1%, or 0.00001 near 0. On the M4 the 24 others all come from "Tiles", and every count of rounds was the same. On SwiftShader 425 others: 316 from "Tiles", 105 from the turns in "The mark" and 4 from "Three roots", and 42 counts in "Tiles" differ.
* **Speed:** in Node on the M4, medians: compiling took 0.4 to 0.8&nbsp;ms an example, one pixel with its trace 0.03 to 0.46&nbsp;ms. On the page at 1440×900 and 2× density the frame p95 was 16.8&nbsp;ms over 600 frames, for the colour of "The mark" and for its line `float gap`.
* **Edges:** `findPairs` on pictures of 180×138 from the interpreter, a grid of 10×8 fields, at 2.5, 5, 8, 11, 17 and 23&nbsp;s, for the five examples: 116, 260, 141, 474 and 82 places, of which 113, 0, 90, 0 and 0 were edges. None was left unexplained. One decision was enough for all 113 in "The mark" and for 35 of the 90 in "Three roots". On the page, at 1440×900, the 24 edges of "The mark" were done after 0.52&nbsp;s. A shader with 6,000 calls of `sin` for each pixel took 33&nbsp;s for 72, and a `PerformanceObserver` saw no long task in 6&nbsp;s of it.
* **Pulls, on the page:** "The mark" at 1440×1000, with other programs running: the handles were there after 210, 230 and 564&nbsp;ms in three runs. During a pull of 48 pixels in 60 steps, 198 frames had a median of 16.7 and a p95 of 18.3&nbsp;ms, the longest took 19.1&nbsp;ms, and the ring stood at 61 places.
* **Pulls, in Node:** 40 random places of 200×150 pixels at four random moments, the first three handles of each, up to 20 pulls of 1.5 pixels, to within a quarter of a pixel. "The mark": 1,788 of 1,845 arrived, a median of 0.07 pixels from the hand. "Clouds": 476 of 574, "Tiles": 541 of 603, "Three roots": 80 of 91, with nothing to hold at 28 of its 40 places. On both sides of every edge that arrived the colour was read again by the interpreter, and it differed.
* **The outline of "The mark":** pixels in which the shader comes to `vec3 place`, at 270×207 and 2.5&nbsp;s, with 80 and with 600 rounds. At 5 and 8&nbsp;s the two counts are the same.
* **Zoom:** 80 random pixels of 200×150 in each of the six examples and the shader that uses everything, at 1, 2¹⁰, 2²⁰ and 2³⁰ times the size, on the M4 through WebGL2 and Metal, against the interpreter in 64 bits: all 2,240 pixels in 48 bits within 6·10⁻⁸. A difference is measured against the size of the number plus 0.01, and a pixel counts as right up to 2·10⁻⁶. With the guard against the compiler taken out, 56, 2, 12 and 0 of 80 pixels of "The coast" were right in 48 bits, and 33, 0, 0 and 0 of "Tiles". Compiling the rewritten shaders took 0.07 to 5.7&nbsp;s, the shorter times from the driver's cache.
* **Zoom, on the page:** 1440×900 at 2× density, 120 frames of each example, 2.5&nbsp;s after Play in "Zoom", with a load average of 59: page frames with a median of 16.7 and a p95 of 16.7 to 16.8&nbsp;ms. The picture was then between 180×138 pixels ("The field") and 1078×828 ("Tiles").

**The limits.** The figures under [What can never happen](../README.md#limits) were taken on 2026-12-31 in Chrome 159 on the M4 (`--use-angle=metal`), with other programs running on the machine:

* **How long:** "As long as it holds" at 1440×940, WGSL, twice: 4.2&nbsp;years, after eleven proofs. A single proof took 1.1 to 1.6&nbsp;s on the page.
* **Held against:** 12.5&nbsp;million numbers in the first ten seconds or so after that, none past a limit, and none of the 4,096 particles lost on the GPU. In Node, 480 particles with inputs drawn at random gave 5.25&nbsp;million numbers, none past a limit, in GLSL and in WGSL.
* **A flow that breaks:** `return sqrt(p.x);`, after 14&nbsp;s: 2,079 and 2,092 of 4,096 particles without a place on the GPU, in two runs. Eleven seconds after the site's own flow was put back there were none.
* **Programs at the edge:** about 24,000 random programs in GLSL, each with 60 random inputs, half of them with the hostile rounding of `tests/support/hostile.ts`: no value past its limits. An earlier version of the prover failed 3 of 1,478 such programs.

## Decision machine

Measured on 2027-01-01 in Node 22.18.0 on the M4, while other programs kept it busy. The times are therefore processor time of the process (`process.cpuUsage().user`), which includes what Node spends on compiling the code. Every run had a process of its own, as a page has that is opened for the first time, and the median of five counts, or of three for the search without lessons:

| Question | Without lessons | Contradictions | With lessons | Contradictions | With the proof checked twice |
| :-- | --: | --: | --: | --: | --: |
| `sameSum(4)` | 0.075&nbsp;s | 5,006 | 0.134&nbsp;s | 836 | 0.217&nbsp;s |
| `sameSum(6)` | 0.997&nbsp;s | 307,638 | 0.134&nbsp;s | 1,040 | 0.211&nbsp;s |
| `sameSum(16)` | stopped after 30&nbsp;s | 11,450,000 | 0.361&nbsp;s | 4,643 | 0.587&nbsp;s |
| `schur(44, 4)` | 20.1&nbsp;s | 6,686,032 | 0.801&nbsp;s | 17,017 | (the answer is yes) |
| `party(9, 3, 4)` | 0.073&nbsp;s | 19,564 | 0.624&nbsp;s | 10,716 | 1.431&nbsp;s |

In a process that has answered the same question four times before, two adders of 16&nbsp;bits took 77 to 88&nbsp;ms, and 203 to 276&nbsp;ms with the proof.

## A line of the field

Measured on 2027-01-01 in Node 22.18.0 on the M4, in processor time as above. Sixty random settings of the six numbers under the field of the home page were put into its line and compiled, as the page does it, with WGSL and GLSL written and proved the same: 31&nbsp;ms in the median of the last forty, and 165&nbsp;ms for the very first. The proof for the site's own two shaders took 21&nbsp;ms in the median of thirty. To send 20,000 random particles through both took 182&nbsp;ms in the median of five.

## Source pages

Measured on 2027-01-02 in Node 22.18.0 on the M4, in processor time as above, five runs in one process, median. The files were all those under `src`, `tests` and `scripts` that end in `.ts` or `.tsx`: 586 files with 78,842 lines. TypeScript is the version in `node_modules`, 5.9.3.

| Step | Here | TypeScript |
| :-- | --: | --: |
| Parse every file | 396&nbsp;ms | 470&nbsp;ms (`createSourceFile`, with parents set) |
| Find what every name means | 1,294&nbsp;ms, parsing included | 13,877&nbsp;ms (`createProgram`, then `getSymbolAtLocation` for every identifier; three runs) |

The two do not do the same work. TypeScript reads the declarations of every library as well and works out types, without which it cannot answer. The linker knows no types, so it says nothing about members of objects.

### The machine that runs them

Measured on 2027-01-01 as above, but while other programs kept the computer busy, five runs after one to warm up, median of the processor time. *V8* is Node.js itself, and *V8 without its compiler* is `node --jitless`, which only interprets. Reading and compiling the program is part of every time:

| Program | Steps | The machine | V8 without its compiler | V8 |
| :-- | --: | --: | --: | --: |
| A loop of 300,000 rounds with `*`, `+` and `%` | 6.0&nbsp;million | 212&nbsp;ms | 8.6&nbsp;ms | 2.3&nbsp;ms |
| `fib(22)`, 57,313 calls | 1.0&nbsp;million | 46&nbsp;ms | 3.1&nbsp;ms | 0.5&nbsp;ms |
| 40,000 entries sorted into a `Map` of objects | 1.8&nbsp;million | 124&nbsp;ms | 13.8&nbsp;ms | 5.1&nbsp;ms |
| 8,000 numbers sorted by a function | 1.2&nbsp;million | 81&nbsp;ms | 7.9&nbsp;ms | 3.9&nbsp;ms |

What it costs to write down every value of one file, until the 400,000 places are full, with a test that its page offers:

| File | Steps | Only run | With the values | To show a moment |
| :-- | --: | --: | --: | --: |
| `src/decide/sat/solver.ts` | 14.4&nbsp;million | 1,295&nbsp;ms | 2,097&nbsp;ms | 5.1&nbsp;ms |
| `src/mirror/machine/machine.ts` | 6.8&nbsp;million | 1,123&nbsp;ms | 2,431&nbsp;ms | 4.7&nbsp;ms |
| `src/lib/shader/interpret.ts` | 2.6&nbsp;million | 497&nbsp;ms | 1,800&nbsp;ms | 6.3&nbsp;ms |
| `src/lib/spring.ts` | 1.0&nbsp;million | 107&nbsp;ms | 331&nbsp;ms | 6.7&nbsp;ms |

### Asking why

Measured on 2027-01-02 in Node 22.18.0 on the M4, in processor time of the process, while other programs kept it very busy (load averages of 13 to 69 on ten cores). On a quiet machine all of these times are shorter. To know where a value is from, the run is repeated up to there and every step is followed. The same programs as above, only run and followed from the beginning to the end, median of seven, in three rounds:

| Program | Steps | Events | Only run | Followed | Times as long |
| :-- | --: | --: | --: | --: | --: |
| A loop of 300,000 rounds | 6.0&nbsp;million | 2,700,011 | 165&nbsp;ms | 788&nbsp;ms | 4.7 to 4.9 |
| `fib(22)` | 1.0&nbsp;million | 601,791 | 40&nbsp;ms | 174&nbsp;ms | 4.3 to 4.5 |
| 40,000 entries in a `Map` of objects | 1.7&nbsp;million | 684,997 | 80&nbsp;ms | 380&nbsp;ms | 4.4 to 4.8 |
| 8,000 numbers sorted by a function | 1.3&nbsp;million | 638,447 | 75&nbsp;ms | 284&nbsp;ms | 3.6 to 3.8 |

Five files with a test that their pages offer, median of five after one to warm up. *Begin* is the moment with which the page begins, and *end* the last one. The answer names the places. What the values there were is known at once for numbers and texts, and for lists and objects the run is repeated once more. *Next* is an answer with its values about the first thing that the one before has named:

| File | Steps | Events until *begin* | Answer | Values | Next | Events until *end* | Answer | Values | Next | Memory |
| :-- | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: |
| `src/lib/spring.ts` | 1.0&nbsp;million | 854 | 40&nbsp;ms | 49&nbsp;ms | 3&nbsp;ms | 268,653 | 624&nbsp;ms | 0&nbsp;ms | 41&nbsp;ms | 101&nbsp;MB |
| `src/lib/shader/interpret.ts` | 2.6&nbsp;million | 662,759 | 1,440&nbsp;ms | 1,695&nbsp;ms | 86&nbsp;ms | 1,054,957 | 2,069&nbsp;ms | 1,637&nbsp;ms | 61&nbsp;ms | 131&nbsp;MB |
| `src/decide/sat/solver.ts` | 14.4&nbsp;million | 2,345,657 | 2,663&nbsp;ms | 0&nbsp;ms | 56&nbsp;ms | 7,458,807 | 5,392&nbsp;ms | 7,294&nbsp;ms | 92&nbsp;ms | 122&nbsp;MB |
| `src/mirror/machine/machine.ts` | 7.0&nbsp;million | 2,730,743 | 4,268&nbsp;ms | 4,042&nbsp;ms | 123&nbsp;ms | 3,207,108 | 4,312&nbsp;ms | 3,541&nbsp;ms | 5,392&nbsp;ms | 138&nbsp;MB |
| `src/mirror/pattern/traits.ts` | 30.0&nbsp;million | 133,660 | 727&nbsp;ms | 511&nbsp;ms | 40&nbsp;ms | 14,650,682 | 11,194&nbsp;ms | 12,408&nbsp;ms | 123&nbsp;ms | 291&nbsp;MB |

Where *next* takes as long as the answer before it, the event asked about was older than the two million that are kept. And all pages that have a test, once each with up to 1.5&nbsp;million steps, and every twelfth of them with up to 30&nbsp;million, asked at the end:

| | Pages | Answer, median | 90% | Slowest | With values, median | Slowest | Next, median | Slowest |
| :-- | --: | --: | --: | --: | --: | --: | --: | --: |
| At the moment with which the page begins | 253 | 0.17&nbsp;s | 1.43&nbsp;s | 2.2&nbsp;s | 0.34&nbsp;s | 4.0&nbsp;s | 6&nbsp;ms | 1.7&nbsp;s |
| The same in a second round | 253 | 0.15&nbsp;s | 1.18&nbsp;s | 1.7&nbsp;s | 0.31&nbsp;s | 3.4&nbsp;s | 5&nbsp;ms | 1.6&nbsp;s |
| At the end of a long run | 22 | 3.3&nbsp;s | 16.1&nbsp;s | 16.9&nbsp;s | 5.5&nbsp;s | 34.1&nbsp;s | 75&nbsp;ms | 10.7&nbsp;s |

### Asking what if

Measured on 2027-01-02 in Node 22.18.0 on the M4, in processor time of the process, while other programs kept it very busy (load averages of 60 to 120 on ten cores). Every twelfth page with a test ran the first test that it offers for up to 2.5&nbsp;million steps, 22 pages in all, and most of these tests were stopped there. Then the value in the middle of what was seen became `undefined`, and a line that did not run was asked about. Each was done three times, and the median counts. Two such rounds gave:

| | Pages | First round, median | Slowest | Second round, median | Slowest |
| :-- | --: | --: | --: | --: | --: |
| The test alone | 22 | 325&nbsp;ms | 906&nbsp;ms | 329&nbsp;ms | 995&nbsp;ms |
| *What if?* | 22 | 3,483&nbsp;ms | 6,566&nbsp;ms | 3,833&nbsp;ms | 6,504&nbsp;ms |
| The same, as a multiple of the test alone | 22 | 10.8 | 22.9 | 10.4 | 24.7 |
| *Why not?* | 17 | 275&nbsp;ms | 1,357&nbsp;ms | 310&nbsp;ms | 1,171&nbsp;ms |
| *What does it check?*, all lines one after the other | 5 | 1,209&nbsp;ms | 1,643&nbsp;ms | 1,283&nbsp;ms | 1,565&nbsp;ms |
| One line of these, as a multiple of the test alone | 5 | 0.8 | | 0.7 | |

A page shares the lines of *What does it check?* among several workers. With more steps an answer takes longer: the test of `src/exact/numbers/float.ts` has 8.5&nbsp;million, and *What if?* took 9.7&nbsp;s there.

The simple way would be to run the test twice, write down every value in words and hold the two lists against each other. Of every third page those 18 count here whose test passes within 2.5&nbsp;million steps. The value in the middle was made one more, its opposite or `undefined`, whichever fitted:

| | Median | Lines called different, in all |
| :-- | --: | --: |
| The simple way | 63&nbsp;ms | 162 |
| *What if?* | 137&nbsp;ms | 30 |

Page by page *What if?* took 1.8&nbsp;times as long in the median. The simple way holds the first value against the first and the second against the second, so one value more moves all that follow.

## Chip prover

Measured on 2027-01-01 in Node 22.18.0 on the M4, while other programs ran on it. The times are therefore processor time of the process and not time on the clock. Each chip of `/silicon` ran five times in one process, from its text to the last finding, and the median counts. Two such rounds gave:

| Chip | First round | Second round |
| :-- | --: | --: |
| A lock | 455&nbsp;ms | 385&nbsp;ms |
| A queue | 23&nbsp;ms | 17&nbsp;ms |
| Adders | 58&nbsp;ms | 41&nbsp;ms |
| Lights | 2&nbsp;ms | 5&nbsp;ms |
| Turns | 55&nbsp;ms | 53&nbsp;ms |
| A divider | 433&nbsp;ms | 467&nbsp;ms |

The README has the first round. The random tries ran 200,000&nbsp;ticks with 32&nbsp;runs at once, three times over, after 20,000 to warm up: 10.7, 11.0 and 11.0&nbsp;million ticks for the lock in a second of processor time. The adders came to between 5.6 and 6.2&nbsp;million and the divider to between 4.4 and 5.0&nbsp;million. `npm run bench` times the same searches on the clock.

## Proven optimiser

Measured on 2027-01-02 in Node 22.18.0 on the M4, while other programs ran on it, so the times are processor time of the process. Each function of `/compile` ran five times in one process, from its text to the last proof, and the median counts: a picture 498&nbsp;ms, a power 28&nbsp;ms, a check sum 125&nbsp;ms, a weekday 43&nbsp;ms, digits 16&nbsp;ms. The two whose rule is wrong took 2 and 4&nbsp;ms. To compare the check sum with what the optimiser makes of it, both written out by hand in JavaScript, for all 2³² inputs took 94.7 seconds of processor time in one run. Of the rules to try, each for one type and as the median of three, the slowest were:

| Rule | i32 | u32 | i64 | u64 |
| :-- | --: | --: | --: | --: |
| `x / C * C + x % C => x if C != 0` | 183&nbsp;ms | 169&nbsp;ms | 533&nbsp;ms | 554&nbsp;ms |
| `(x & y) * 2 + (x ^ y) => x + y` | 157&nbsp;ms | 63&nbsp;ms | 162&nbsp;ms | 148&nbsp;ms |
| `x % C => x & (C - 1) if popcount(C) == 1` | 100&nbsp;ms | 135&nbsp;ms | 72&nbsp;ms | 158&nbsp;ms |

On the same day functions at random were hunted for false proofs. Each had a wrong rule used on it that fails for one number, and after each step 40 inputs were run, most of them with that number. Of 10,515 functions 6,320 had a step refuted, 3,566 had all steps proven, and the other 629 had one that stayed unsettled or none at all. No step was called the same that was not, and every difference that was claimed showed. Of about 194,000 terms with 8 and 16 bits, each came to what it should. The slowest function took 52&nbsp;s on the clock while eight such hunts ran side by side.

## Exact pictures

Measured on 2027-01-01 in Node 22.18.0 on the M4, while other programs ran on it, so the times are processor time of the process and not time on the clock. Each formula of `/exact` was drawn five times on 1,328&nbsp;×&nbsp;620&nbsp;pixels in one thread, once with a proof for every pixel and once the usual way, and the medians count. The checker then went through every proof once:

| Formula | Proven | Usual way | Proofs | Checked in |
| :-- | --: | --: | --: | --: |
| Interference | 2,412&nbsp;ms | 219&nbsp;ms | 231,215 | 34.5&nbsp;s |
| A pole | 63&nbsp;ms | 148&nbsp;ms | 16,905 | 1.5&nbsp;s |
| Thin as a hair | 94&nbsp;ms | 239&nbsp;ms | 5,844 | 0.2&nbsp;s |
| A field | 2,631&nbsp;ms | 224&nbsp;ms | 274,451 | 7.0&nbsp;s |
| A weave | 2,045&nbsp;ms | 242&nbsp;ms | 230,106 | 22.7&nbsp;s |
| Without end | 131&nbsp;ms | 167&nbsp;ms | 12,246 | 0.8&nbsp;s |
| The same twice | under 1&nbsp;ms | 296&nbsp;ms | 210 | under&nbsp;1 ms |
| Two powers | 604&nbsp;ms | 213&nbsp;ms | 11,939 | 1.4&nbsp;s |
| Four ovals | 65&nbsp;ms | 352&nbsp;ms | 9,255 | 0.2&nbsp;s |
| Nine points | 19&nbsp;ms | 476&nbsp;ms | 645 | 9&nbsp;ms |
| One point | 1&nbsp;ms | 164&nbsp;ms | 243 | 1&nbsp;ms |

None was refused and no pixel stayed open. The hardest formula tried was tan(x)&nbsp;=&nbsp;tan(y), 300 units high on 480&nbsp;×&nbsp;300&nbsp;pixels. Three runs took 36, 44 and 44&nbsp;s and left 5,966&nbsp;pixels open. Interference, seen on 1,328&nbsp;×&nbsp;620&nbsp;pixels and 77 units wide instead of 19, took 46, 55 and 57&nbsp;s and left 5,466 open.

### The whole plane

Measured the same way on the same day, as processor time, the median of five runs. Each formula was settled as the page does it, once along x and once along y, with tips told from bends:

| Curve | Settled in |
| :-- | --: |
| One point, x²&nbsp;+&nbsp;y²&nbsp;=&nbsp;0 | under 1&nbsp;ms |
| Thin as a hair | 3&nbsp;ms |
| Nine points | 4&nbsp;ms |
| Four ovals | 13&nbsp;ms |
| A heart, (x²&nbsp;+&nbsp;y²&nbsp;−&nbsp;1)³&nbsp;=&nbsp;x²y³ | 19&nbsp;ms |
| Five lines and five lines with 25 crossings | 21&nbsp;ms |
| x⁸&nbsp;+&nbsp;y⁸&nbsp;=&nbsp;1&nbsp;+&nbsp;x³y³ | 206&nbsp;ms |
| Two ellipses, a circle, a hyperbola and a line at once | 365&nbsp;ms |
| x⁹&nbsp;+&nbsp;y⁹&nbsp;−&nbsp;3x⁴y³&nbsp;+&nbsp;5xy⁵&nbsp;−&nbsp;7x³&nbsp;+&nbsp;2y²&nbsp;−&nbsp;x&nbsp;+&nbsp;1&nbsp;=&nbsp;0 | 5.7&nbsp;s |

Curves with every number from −9 to 9 drawn at random, none of them left out, took 3, 15, 86 and 1,050&nbsp;ms in degree 3, 4, 5 and 6. That is the median of 25 curves each, of nine in degree 6. The slowest of those nine took 3.4&nbsp;s. The page waits for twenty seconds.

The simple way is to look at signs on a grid and to count the patches. On 600&nbsp;×&nbsp;600&nbsp;points from −10 to 10 it was wrong about the number of parts for 13 of 200 random curves of degree 3 and for 11 of 200 of degree 4, and it cannot tell when. `npm run bench` times both ways for Four ovals: a median of 17&nbsp;ms by algebra and of 183&nbsp;ms by counting.

## Demo recording

Both clips are screencasts of the production build, made on 2026-12-31 with Puppeteer and Chrome 159, with the same flags as [Field and Web Vitals](#field-and-web-vitals), on the same Apple M4. The scripts are in the README work folder, which is not part of the repository. Each clip lasts 4.8&nbsp;s, under the 5&nbsp;s that WCAG 2.2.2 allows without a pause control, and plays once. The stills, which the README shows under reduced motion and in the text, are the last frames.

**The demo**, of `/shader`:

1. Open `/shader` at 1200×900, in the light or the dark theme; for the phone version, at 390×1000 with a finger instead of a mouse. Wait 2.2&nbsp;s, choose **Drag**, and wait 0.9&nbsp;s.
2. Record PNG frames. Take hold of the ring's upper edge, 49% from the left and 16.5% from the top. Pull it down by 10% of the picture's height and up by 13%, each in 0.65&nbsp;s.
3. Take hold of the end of the line, 15% from the left and 32% from the top. Pull it down by 10% in 0.5&nbsp;s and up by 16% in 0.7&nbsp;s.
4. Start over if one of the two pulls does not arrive, because the ring has turned a little further by then, or if the take is longer than 5&nbsp;s. Of the six takes for the present clips two were dropped, both for their length.
5. Crop to the debugger, take ten frames a second, and encode them as animated WebP. The quality setting is 40, and 60 for phones.

**The ring on a fold**, of `/trace`:

1. Open `/trace` at 1200×1000; for the phone version, at 390×900. Choose **Folds** and wait five seconds.
2. Record PNG frames and press **Drop a ring**. Start over if the ring is foretold to grow less than 11 or more than 24 times, or if any of it leaves the picture, because a ring that leaves it cannot be seen to the end.
3. Stop 9.4 seconds after the ring was dropped. By then it has been carried for the eight seconds that were foretold.
4. Crop and encode as above, five frames for every second recorded, played at twice the speed.
