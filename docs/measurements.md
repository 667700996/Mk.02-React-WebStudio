# How the README's numbers were measured

[← Back to the README](../README.md#performance)

The README's measured figures, those in [Performance](../README.md#performance), the check-pipeline timings and the accessibility audit, came from the procedures below, run on 2026-12-21 on an Apple M4 (Mac16,12) with Node 22.18.0 and Google Chrome 159; the demo was recorded on 2026-12-22 and the mutation checks were run on 2026-12-23. Counted figures, such as tests, lines and files, are recomputed from the repository. Re-run a procedure to check a number, or to measure your own machine.

## Repository commands

* **55 tests:** `npm test` (and `PROPERTY_RUNS=1000 npm test`, as CI runs it)
* **Script times (lint 1.6&nbsp;s, typecheck 1.1&nbsp;s, test 0.5&nbsp;s, build 8.9&nbsp;s, check 11.4&nbsp;s):** `time npm run <script>`, idle machine, warm cache, after one discarded run. The four steps sum to 12.0&nbsp;s unrounded; their rounded values add to 12.1
* **Hot-path medians:** `npm run bench`, three runs on an idle machine. The bench labels the literate run 2,718 lines because splitting each file on newlines also counts the empty string after its final newline; `wc -l` counts 2,703
* **Page and bundle sizes:** the route table printed by `npm run build`, and gzip with `-9n` on each file in `.next/` for the last two rows of the README's Bundle table
* **55 prerendered routes:** the `routes` of `.next/prerender-manifest.json` after `npm run build` (the Next.js progress counter says 58)
* **Home page JavaScript, 129.3&nbsp;kB:** the scripts in `.next/server/app/index.html` except the `noModule` polyfills, each compressed by gzip with `-9n`, summed: what the page loads before the field starts. The field's two chunks, below, come on top
* **Field chunk sizes:** `gzip -9nc .next/static/chunks/<chunk>.js | wc -c` for the two chunks the worker loads; `-n` leaves the file name out of the header, as a server does

## Accessibility audit

axe-core 4.11.0 is already in `node_modules`, as a dependency of `eslint-plugin-jsx-a11y`. The audit injects it into each page of the production build, in both themes. Reveal animations are forced visible first, so that axe sees the final contrast. The script also needs puppeteer-core, which the project does not install (`npm i --no-save puppeteer-core`), and `CHROME` set to a Chrome binary.

In one terminal:

```bash
npm run build
npx next start -p 3124
```

In another, with the script below:

```bash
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

1. Start the production build with `npm start`. Open `/` in headless Chrome 159, launched with `--enable-unsafe-webgpu --enable-gpu --use-angle=metal --ignore-gpu-blocklist`, at 1440×900 and 2× density (the 1440×859 field gives a 2880×1718 drawing buffer), in the dark theme.
2. Wait 12&nbsp;s for the governor to settle, click the page at (1200, 640) so it has focus, press <kbd>P</kbd> and wait 4&nbsp;s more: the HUD's frame rows count only the intervals since it opened.
3. Read the frame rate, the p50 and p99, GPU time, LCP, CLS and long animation frames, the rows of the README's table. Do this for three separate loads.
4. For the four paths, open `/?field=webgpu` (the default path, asked for explicitly; [`Field.tsx:31-33`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/components/Field.tsx#L31-L33)), `/?field=webgl2`, `/?field=main` and `/?field=webgl2,main` once each, in loads separate from step 3 and with the same waits, and read the particles, GPU and frame p95 rows of the HUD's Field section.

All loads ran in one persistent browser profile, so HTTP and shader caches were warm after the first, and the four-path loads inherited the dark theme the profile already held. The production server was `next start` on port 3124, the same build `npm start` serves, and Chrome also had `--hide-scrollbars`.

The HUD's JS row (132 in the README's HUD screenshot, labelled kB) is not the build's figure. It adds up the compressed body size of every script the page fetched, the worker's entry script included, and divides by 1,024, so its kB are KiB. Adding the worker's entry script to the README's 129.3&nbsp;kB row and converting to KiB gives about 128&nbsp;KiB; the remaining 4&nbsp;KiB was not broken down ([`vitals.ts:89-93`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L89-L93), [`vitals.ts:172`](https://github.com/667700996/Mk.02-React-WebStudio/blob/19121afd75c7b293d6a5fd585e7f426bd23b4e5c/src/lib/vitals.ts#L172)).

GPU time needs timer queries: `timestamp-query` in WebGPU, `EXT_disjoint_timer_query_webgl2` in WebGL2. Without them the HUD shows `n/a`.

## Mutation checks

The README's [Not tested](../README.md#not-tested) index comes from mutation runs made on 2026-12-23 against the pinned commit, in a scratch copy of `src/`, `tests/` and `package.json` with its dependencies installed, never in the repository:

1. Make one change to the source: remove a rule, or loosen or tighten a constant (for example the cooldown, a threshold or the device-pixel-ratio cap).
2. Run `npm test` at the default property runs, then again with `PROPERTY_RUNS=1000`, as CI does. For a threshold, repeat steps 1 and 2 with a series of values to find the range that passes.
3. If removing or loosening the behaviour leaves every test passing in both runs, it goes in the index. A test that fails only when a value is tightened does not count as covering the rule, because the rule can still be removed or loosened unnoticed.

The canvas-claim order and the shaders need a GPU, so no Node test can reach them. They, and behaviours with no test file at all, such as the security headers in `next.config.ts`, are listed from reading the code and the tests, not from a mutation.

<a id="governor-ranges"></a>**Governor ranges.** The values each governor constant can take with every test still passing, at the default property runs and at 1,000 (`src/lib/field/governor.ts`):

| Constant, shipped value | Passes | Fails |
| :-- | :-- | :-- |
| T3 start cores, 10 | 9 to 12 | 8, 13 |
| First backoff, 2&nbsp;s | 1, 1.5, 4, 10 | 0.001, 0.25, 3, 6.5 |
| Backoff growth, 2 | 1.5, 3, 4 | 1, 1.25, 1.49 |
| 30&nbsp;Hz idle GPU, 8&nbsp;ms | 2.51 to 14 | ≤&nbsp;2.5, 14.01 |
| History, 240 | 66 to 665 | 65, 666 |
| Window percentile, 0.9 | 0.5, 0.7, 0.8, 0.85 | 0.95&nbsp;† |
| Window, 30 frames | 5&nbsp;to&nbsp;6, 11&nbsp;to&nbsp;18, 21&nbsp;to&nbsp;35, 37&nbsp;to&nbsp;59 | 36, 60; 7&nbsp;to&nbsp;10, 19, 20&nbsp;† |
| Overrun, 1.45 | 1.06 to 1.64 | 1.05, 1.645 |
| Busy veto, 0.5 | 0.075 to 0.735 | 0.07, 0.74 |
| Headroom, 1.2 | above ~1.05 | below ~1.05 |

The busy veto is a share of the refresh interval, the idle-GPU values are in milliseconds, and a history with no length limit fails. † A window percentile of 0.95 and window lengths 7 to 10 and 19 to 20 pass at the default runs and fail only at 1,000; the passing lengths are not one range, so a sweep of every value from 5 to 60 was run. The 240&nbsp;Hz clamp passed a single change, and the backoff's 60&nbsp;s cap passed when raised or removed but fails at 10 and 30&nbsp;s; no wider range was searched for them. The first-backoff values are in seconds; they are not one range, so no single bound holds them.

## Demo recording

The demo is a screencast of the same production build, made on 2026-12-22 with Puppeteer and Chrome 159 (`--enable-unsafe-webgpu --enable-gpu --use-angle=metal --ignore-gpu-blocklist`). The scripts are in the README work folder, which is not part of the repository; the steps are:

1. Open `/` at 1440×900 and 1× density, in the light or the dark theme. At 2× density, with the recorder and other processes loading the machine, the governor stepped down, so the clip was recorded at 1×.
2. Hide everything but the field with a stylesheet: `body * { visibility: hidden } .field, .field * { visibility: visible }`.
3. Add a 30&nbsp;px ring that follows the pointer (the site draws no cursor), then move the pointer in a figure of eight across the middle of the page, and record a 1200×450 crop at (120, 200).
4. Read the field's own caption, `… particles`, twice a second during the recording.
5. Cut 5&nbsp;s, at 15&nbsp;fps, in which every caption sample read 65,536. Then stretch the contrast around the page colour, `(11, 11, 12)` in the dark theme and `(250, 250, 249)` in the light one, in the three steps that follow.
6. Fit each pixel's offset from the page colour to the field's two colours, grey ink and the accent, with weights that cannot go below zero. This removes the recording's colour noise, and also the field's own reddening of the accent: the per-frame floor clears an accent trail's green channel (and, on the dark page, its blue) several frames before its red, so its fading tail turns red, and the fit maps it back to orange.
7. Lower both weights by a small threshold (3 levels dark, 4.5 light) so the screencast's compression blocks flatten to the page colour.
8. Multiply the offset by 6 (dark) or 7 (light) as one vector, and by less where a channel would clip, so the orange keeps its hue.
9. Find the ring in each frame and draw it again after the stretch, as a clean 2&nbsp;px ring in the theme's accent (`#ff5d1a` dark, `#ff4f00` light), so the stretch cannot tint it.
10. Encode as animated WebP at quality 60 with sharp RGB-to-YUV conversion, set to play once: 5&nbsp;s, the most motion WCAG 2.2.2 allows without a pause control. The phone version is a 600×450 crop of the same frames whose window follows the ring.

The still shown under reduced motion is one frame of the same clip, with the same stretch, and on a phone the same frame of the phone crop. The caption log is how the clip was chosen.
