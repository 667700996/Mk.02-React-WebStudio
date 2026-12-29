# How the README's numbers were measured

[← Back to the README](../README.md#-performance)

The README's measured figures, those in [Performance](../README.md#-performance), the check-pipeline timings and the accessibility audit, came from the procedures below, run on 2026-12-21 on an Apple M4 (Mac16,12) with Node 22.18.0 and Google Chrome 159; the demo was recorded on 2026-12-28, and most mutation checks were run on 2026-12-23. The bundle sizes, the HUD JS breakdown, the accessibility audit and the checks marked so below were run again on 2026-12-29, on the code as it is now. Counted figures, such as tests, lines and files, are recomputed from the repository. Re-run a procedure to check a number, or to measure your own machine.

## Repository commands

* **63 tests:** `npm test` (and `PROPERTY_RUNS=1000 npm test`, as CI runs it)
* **Script times (lint 1.6&nbsp;s, typecheck 1.1&nbsp;s, test 0.5&nbsp;s, build 8.9&nbsp;s, check 11.4&nbsp;s):** `time npm run <script>`, idle machine, warm cache, after one discarded run. The four steps sum to 12.0&nbsp;s unrounded; their rounded values add to 12.1
* **Hot-path medians:** `npm run bench`, three runs on an idle machine. The bench labels the literate run 2,718 lines because splitting each file on newlines also counts the empty string after its final newline; `wc -l` counts 2,703
* **Page and bundle sizes:** the route table printed by `npm run build`, and gzip with `-9n` on each file in `.next/` for the last two rows of the README's Bundle table
* **55 prerendered routes:** the `routes` of `.next/prerender-manifest.json` after `npm run build` (the Next.js progress counter says 58)
* **Home page JavaScript, 131.3&nbsp;kB:** the scripts in `.next/server/app/index.html` except the `noModule` polyfills, each compressed by gzip with `-9n`, summed: what the page loads before the field starts. The field's two chunks, below, come on top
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
const routes = ['/', '/work/halo', '/work/flux', '/work/axiom', '/about', '/blog',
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

The 15 routes cover every page template except the 404 page: home, case study, about, blog index, post, contact, colophon, source index, source module and the legal pages. The other 14 `/source/[slug]` pages share the source-module template and were not audited one by one.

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
4. For the four paths, open `/?field=webgpu` (the default path, asked for explicitly; [`Field.tsx:31-33`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/components/Field.tsx#L31-L33)), `/?field=webgl2`, `/?field=main` and `/?field=webgl2,main` once each, in loads separate from step 3 and with the same waits, and read the particles, GPU and frame p95 rows of the HUD's Field section.

The HUD, four-path, audit and demo runs used `next start -p 3124`, which serves the same build as `npm start`; the later breakdown loads below used rebuilds of the same commit, with byte-identical chunk files, on other ports. The HUD loads, the four-path loads and the audit used one persistent Chrome profile that earlier runs had already used; the HUD loads ran in the audit's browser straight after its 30 loads, and the four-path loads in a later launch. So the HTTP and shader caches were warm for every HUD load, the first included.

In the four-path loads no script was new to the HTTP cache, only each `?field=` document and, in the last load, four small route-prefetch responses (not scripts); only the first WebGL2 load compiled its shaders; and every one of them inherited the dark theme the profile already held.

<a id="hud-js"></a>The HUD's JS row (134 in the README's HUD screenshot, labelled kB) is not the build's figure. It adds up the body size of every script the page fetched, as sent, and divides by 1,024, so its kB are KiB ([`vitals.ts:89-93`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L89-L93), [`vitals.ts:172`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L172)). On 2026-12-29, in a fresh profile, the home page showed 134; the demo, recorded a day earlier from the code before that day's changes, shows 132. The scripts of the 134 load break down as follows:

* the README's 131.3&nbsp;kB row plus the worker's entry script, in KiB: about 130&nbsp;KiB;
* the page chunks of `/about`, `/blog`, `/contact` and `/source`, which Next.js prefetches for the links in view: 3.8&nbsp;KiB in that load (another load may prefetch fewer of these chunks);
* the difference between what the server sent and `gzip -9n`: about 0.7&nbsp;KiB, because the server compresses a little less tightly and sends files under 1&nbsp;KiB uncompressed.

GPU time needs timer queries: `timestamp-query` in WebGPU, `EXT_disjoint_timer_query_webgl2` in WebGL2. Without them the HUD shows `n/a`.

## Mutation checks

The README's [Not tested](../README.md#not-tested) index comes from mutation runs made on 2026-12-23 against the pinned commit, in a scratch copy of `src/`, `tests/` and `package.json` with its dependencies installed, never in the repository:

1. Make one change to the source: remove a rule, or loosen or tighten a constant (for example the cooldown, a threshold or the device-pixel-ratio cap).
2. Run `npm test` at the default property runs, then again with `PROPERTY_RUNS=1000`, as CI does. For a threshold, repeat steps 1 and 2 with a series of values to find the range that passes.
3. If removing or loosening the behaviour leaves every test passing in both runs, it goes in the index. A test that fails only when a value is tightened does not count as covering the rule, because the rule can still be removed or loosened unnoticed.

No test runs the shaders, and the canvas-claim order has no test either, although one with a stub `navigator.gpu` and a canvas that records its `getContext` calls could pin it in Node. These, and behaviours with no test file at all, such as the security headers in `next.config.ts`, are listed from reading the code and the tests, not from a mutation.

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
* **Percentile and history:** the window percentile picks a frame by rank: of the 30 intervals sorted fastest first, it takes number ⌊p&nbsp;×&nbsp;30⌋&nbsp;+&nbsp;1, capped at 30 ([`governor.ts:57`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/field/governor.ts#L57)). The shipped 0.9 takes the 28th. Any value that takes the 28th or a faster one passes, and one that takes the 29th or 30th fails; 0 takes the fastest; a history with no length limit fails.
* **† Only at CI's runs:** window percentiles 0.94 and 0.95 and window lengths 7 to 10 and 19 to 20 pass at the default runs and fail only at 1,000. The passing lengths are not one range, so every length from 1 to 100 was run, and 110, 120 and 150.
* **Clamp and cap:** the 240&nbsp;Hz clamp passes at 120 and 480&nbsp;Hz and when removed; the backoff's 60&nbsp;s cap passes at 45&nbsp;s and when raised or removed but fails at 10 and 30&nbsp;s. No wider range was searched for them.

## Demo recording

The demo is a screencast of the same production build, made on 2026-12-28 with Puppeteer and Chrome 159, with the same flags as [Field and Web Vitals](#field-and-web-vitals), on the same Apple M4. The scripts are in the README work folder, which is not part of the repository; the steps are:

1. Open `/` at 1440×900 and 1× density, in the light or the dark theme. At 2× density, with the recorder and other processes loading the machine, the governor stepped down, so the clip was recorded at 1×.
2. Hide everything but the field and the HUD with a stylesheet: `body * { visibility: hidden } .field, .field *, .hud, .hud * { visibility: visible }`. The same stylesheet switches off the field's fade mask (`mask-image: none`), removes the HUD's shadow and sets the HUD's `bottom` to 57&nbsp;px, 41&nbsp;px higher than on the site, so that it lies over the field.
3. After 0.7&nbsp;s press <kbd>P</kbd>, which opens the HUD, and move the pointer in a figure of eight, 7&nbsp;s to a lap. The position is logged for every frame.
4. Record lossless PNG frames, and read the HUD's rate, particle count and frame p95 ten times a second.
5. Cut 4&nbsp;s at 10&nbsp;fps, starting 2.4&nbsp;s into the dark take and 2.0&nbsp;s into the light one. In both, the HUD reads 32,768 particles at first and 65,536 from about 1.5&nbsp;s into the clip, at 60&nbsp;fps with a frame p95 of 16.7–16.8&nbsp;ms. Several takes were made; a take whose HUD showed no LCP value, or long frames, was not used.
6. Outside the HUD, fit each pixel's offset from the page colour, `(11, 11, 12)` in the dark theme and `(250, 250, 249)` in the light one, to the field's two colours, grey ink and the accent. The weights cannot go below zero, and a threshold of 1 level is taken off each. This removes recording noise. It also maps the reddish end of an accent trail back to orange, because the field's per-frame floor clears green and blue before red.
7. Raise both weights on one saturating curve, `room × (1 − exp(−K × w ÷ room))`, where `room` is the distance from the page colour to the strongest colour allowed. `K` is 11 for the grey and 15.4 for the accent. A weak trail is therefore shown up to 11 or 15 times as strong as on the site.
8. Leave the HUD's own pixels as recorded.
9. Draw a 2&nbsp;px ring in the theme's accent (`#ff5d1a` dark, `#ff4f00` light) at the logged pointer position, because the site draws no cursor.
10. Crop 1000×554 at (0, 305), scale it to 900×499 and encode it as animated WebP at quality 28 with sharp RGB-to-YUV conversion, set to play once: 4&nbsp;s, inside the 5&nbsp;s that WCAG 2.2.2 allows without a pause control. The phone version is a 440×540 crop of the same frames at (0, 319), not scaled.

The still shown under reduced motion is the last frame of the same clip, with the same treatment, and on a phone the last frame of the phone crop.
