# How the README's numbers were measured

[← Back to the README](../README.md#-performance)

The README's measured figures, those in [Performance](../README.md#-performance), the check-pipeline timings and the accessibility audit, came from the procedures below, run on 2026-12-21 on an Apple M4 (Mac16,12) with Node 22.18.0 and Google Chrome 159; the demo was recorded on 2026-12-29, and most mutation checks were run on 2026-12-23. The bundle sizes, the accessibility audit, everything about the [shader debugger](#shader-debugger) and the checks marked so below were measured on 2026-12-29, on the code as it is now. Counted figures, such as tests, lines and files, are recomputed from the repository. Re-run a procedure to check a number, or to measure your own machine.

## Repository commands

* **104 tests:** `npm test` (and `PROPERTY_RUNS=1000 npm test`, as CI runs it)
* **Script times (lint 1.6&nbsp;s, typecheck 1.1&nbsp;s, test 0.5&nbsp;s, build 8.9&nbsp;s, check 11.4&nbsp;s):** `time npm run <script>`, idle machine, warm cache, after one discarded run. The four steps sum to 12.0&nbsp;s unrounded; their rounded values add to 12.1. These times are from before the shader tests; with them, `npm test` took 19&nbsp;s on 2026-12-29 while other work was using the machine, and 26&nbsp;s with `PROPERTY_RUNS=1000`
* **Hot-path medians:** `npm run bench`, three runs on an idle machine. The bench labels the literate run 2,718 lines because splitting each file on newlines also counts the empty string after its final newline; `wc -l` counts 2,703. Both are for the 15 modules listed at the pinned commit; there are 23 now, with 4,676 lines
* **Page and bundle sizes:** the route table printed by `npm run build`, and gzip with `-9n` on each file in `.next/` for the last two rows of the README's Bundle table
* **72 prerendered routes:** the `routes` of `.next/prerender-manifest.json` after `npm run build`
* **Home page JavaScript, 132.4&nbsp;kB:** the scripts in `.next/server/app/index.html` except the `noModule` polyfills, each compressed by gzip with `-9n`, summed: what the page loads before the field starts. The field's two chunks, below, come on top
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
const routes = ['/', '/trace', '/work/halo', '/work/flux', '/work/axiom', '/about', '/blog',
  '/blog/first-post', '/blog/second-post', '/blog/third-post', '/contact', '/colophon',
  '/source', '/source/spring', '/privacy', '/terms'];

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

The 16 routes cover every page template except the 404 page: home, shader debugger, case study, about, blog index, post, contact, colophon, source index, source module and the legal pages. The other 24 `/source/[slug]` pages share the source-module template. Of those, 14 were audited as well on 2026-12-29, among them the three that run code, after that code had run; so was `/trace` while it explained a pixel.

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
4. For the four paths, open `/?field=webgpu` (the default path, asked for explicitly; [`Field.tsx`](../src/components/Field.tsx)), `/?field=webgl2`, `/?field=main` and `/?field=webgl2,main` once each, in loads separate from step 3 and with the same waits, and read the particles, GPU and frame p95 rows of the HUD's Field section.

The HUD, four-path, audit and demo runs used `next start -p 3124`, which serves the same build as `npm start`; the later breakdown loads below used rebuilds of the same commit, with byte-identical chunk files, on other ports. The HUD loads, the four-path loads and the audit used one persistent Chrome profile that earlier runs had already used; the HUD loads ran in the audit's browser straight after its 30 loads, and the four-path loads in a later launch. So the HTTP and shader caches were warm for every HUD load, the first included.

In the four-path loads no script was new to the HTTP cache, only each `?field=` document and, in the last load, four small route-prefetch responses (not scripts); only the first WebGL2 load compiled its shaders; and every one of them inherited the dark theme the profile already held.

<a id="hud-js"></a>The HUD's JS row (136 in the README's HUD screenshot, labelled kB) is not the build's figure. It adds up the body size of every script the page fetched, as sent, and divides by 1,024, so its kB are KiB ([`vitals.ts:89-93`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L89-L93), [`vitals.ts:172`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L172)). On 2026-12-29, in a fresh profile, the home page showed 134 before the shader debugger was added, and 136 after it. The scripts of the load that showed 134 break down as follows:

* the scripts loaded before the field starts, 131.3&nbsp;kB then, plus the worker's entry script, in KiB: about 130&nbsp;KiB;
* the page chunks of `/about`, `/blog`, `/contact` and `/source`, which Next.js prefetches for the links in view: 3.8&nbsp;KiB in that load (another load may prefetch fewer of these chunks);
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

The figures under [A shader debugger on the CPU](../README.md#a-shader-debugger-on-the-cpu) come from five kinds of run, all on 2026-12-29.

**Against a GPU.** A page in Chrome 159 is given the site's own shader strings and runs them on WebGL2 (transform feedback) and WebGPU (compute), outside the site's renderers. The same 4,096 particles, drawn from `mulberry32(2026)`, and the same inputs go to the twin: 1/60&nbsp;s a frame, a 1440×900 field, from 123.4&nbsp;s of field time. The pointer rests for 300 frames, then circles. After 1, 60, 300 and 600 frames the GPU's buffer is read back and compared in pixels. Metal is the Apple M4; SwiftShader is Chrome's software renderer. The first 256 particles of these runs are the test fixture `tests/fixtures/gpu.json`.

| Run, 600 frames | Median,&nbsp;px | p99,&nbsp;px | Other life |
| :-- | --: | --: | --: |
| M4, start 123&nbsp;s | 0.0011 | 0.028 | 6 |
| M4, another seed | 0.0012 | 0.020 | 4 |
| M4, start 1,000&nbsp;s | 0.0025 | 0.036 | 7 |
| M4, start 10,000&nbsp;s | 0.016 | 301 | 51 |
| SwiftShader, start 123&nbsp;s | 0.0006 | 0.0096 | 0 |

* **Other life:** particles whose ages differ by more than a frame, because one side let them die and be reborn a frame before the other. From a start at 10,000&nbsp;s they are more than 1% of all, so they set the 99th percentile. The home page and `/trace` start at a random time under 1,000&nbsp;s.
* **Identical particles:** 1.2% of particles on the M4 still have all four numbers equal to the last bit after 600 frames, and 5.4% on SwiftShader.
* **On the page itself:** the same comparison runs live on `/trace`, against your own GPU. In these runs forecasts of two seconds missed by 0.0001 to 0.006&nbsp;px. The page starts the twin again from the GPU's numbers every 600 frames, so its error does not build up further.

**Against a port.** The port is ordinary JavaScript with 64-bit numbers, written by hand from the GLSL. Against WebGL2 on the M4 its median distance was 0.38&nbsp;px after 1 frame, 17&nbsp;px after 60 and 74&nbsp;px after 300. With only the literal 0.142857142857 rounded to 32 bits it was 0.0007&nbsp;px after 300. That literal decides `floor(p / 49)` for 5 of the 289 hash values. A port that rounds every step to 32 bits agrees as well as the compiled shader does.

**The picture.** The site's own renderers draw in Chrome 159 on Metal and on SwiftShader, and their pictures are read back. The twin starts from the GPU's particles after frame 1 and moves them by itself to frame 300. Then the last 96 frames are drawn again on the CPU, and each byte is compared with the GPU's, in windows of 15×15 pixels spread over the canvas. The share is of the pixels that hold ink on either side.

* **Length of memory:** with 64 frames 5.8% of the inked pixels came out different, because new ink keeps an older trace alive. Starting 96, 128, 192 or 300 frames back gave the same pixels.
* **One step at a time:** from the GPU's own particles and its own last picture, 300×200 pixels and 90 frames give 5.34 million comparisons, about 350,000 of them of pixels that a point touched. On WebGPU 13 differed on Metal and 12 on SwiftShader; on WebGL2 about 445 and 10. Nearly all of the 445 are at accent points, which are 1.6 times as large; the rule by which Metal rounds their edges was not found.
* **On the page:** `/trace` compares the same way, 121 pixels at a time. Of 80 clicks at random places on the M4 with WebGPU, 40 at each of 1× and 2× density, 79 gave 121 of 121 and one gave 119.

**Speed.** `npm run bench` at a load average of about 9. Each is a median: 1.92&nbsp;ms from WGSL to WebAssembly bytes, 0.56&nbsp;ms to interpret one particle with its trace, 0.74&nbsp;ms for 4,096 particles, 0.65&nbsp;ms for four particles 660 frames ahead, 8.8&nbsp;ms to draw 11×11 pixels again over 96 frames and 3.0&nbsp;ms to send 1,000 random particles through both shaders. At a load of 47 the first four were 8.0, 2.1, 2.6 and 2.4&nbsp;ms. In a fresh Node process the front end, the generator and the start of the module took 7.8 to 8.2&nbsp;ms together, in five runs at a load of about 3; at a load of 47 they took 41&nbsp;ms. Scalar JavaScript generated from the same tree, with every result rounded to 32 bits, took 15 to 26 times as long as the WebAssembly; without the rounding about 10 times.

**Seeded faults.** `node scripts/mutants.ts` changes one number, operator, swizzle or built-in of the WGSL at a time and compares 1,024 particles on 12 dispatches with the untouched GLSL. Of 427 faults the type checker refused 28 and 4 left the same 32-bit number. The comparison caught 389 of the other 395. It lists the six it missed: some may change nothing at all, the others need a rarer input. The search behind `/source/trace-faults` draws its inputs differently, on purpose near the edges, and tries up to 20,000. It caught 390 of the 395, half of them with the first particle and the slowest after 2,893, and took 9&nbsp;ms in the median, shrinking included. The untouched shader passed 100,000 particles.

## Demo recording

The demo is a screencast of `/trace` from the production build, made on 2026-12-29 with Puppeteer and Chrome 159, with the same flags as [Field and Web Vitals](#field-and-web-vitals), on the same Apple M4. The scripts are in the README work folder, which is not part of the repository; the steps are:

1. Open `/trace` at 1200×940 and 1× density, in the light or the dark theme; for the phone version, at 390×844 and 2×.
2. Press **Another particle** until the particle is young, moves well and is far from the edges, so that it lives through the two seconds of a forecast.
3. Wait until a new forecast is pinned, then record PNG frames. Shortly before the particle arrives, move the pointer to the value of the line that adds the pointer's push to `velocity`.
4. After the forecast is scored, click that value. The page pauses, dims what the value does not depend on and says what it uses. The phone version ends with the score.
5. Draw a 26&nbsp;px ring in the theme's accent at the pointer, because a screencast shows no cursor. Nothing else is added or changed.
6. Crop to the debugger and encode at 12&nbsp;fps as animated WebP at quality 50 with sharp RGB-to-YUV conversion, set to play once. Every version is under the 5&nbsp;s that WCAG 2.2.2 allows without a pause control.

The still shown under reduced motion is the last frame of the same clip.
