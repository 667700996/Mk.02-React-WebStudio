# How the README's numbers were measured

[← Back to the README](../README.md#performance)

The README's measured figures, those in [Performance](../README.md#performance) and the accessibility audit, came from the procedures below, run on 2026-12-21 on an Apple M4 (Mac16,12) with Node 22.18.0 and Google Chrome 159; the demo was recorded on 2026-12-22. Counted figures, such as tests, lines and files, are recomputed from the repository. Re-run a procedure to check a number, or to measure your own machine.

## Repository commands

| Figure | Command |
| :-- | :-- |
| 55 tests | `npm test` (and `PROPERTY_RUNS=1000 npm test`, as CI runs it) |
| Script times (lint 1.6 s, typecheck 1.1 s, test 0.5 s, build 8.9 s, check 11.4 s) | `time npm run <script>`, idle machine, warm cache, after one discarded run |
| Hot-path medians | `npm run bench`, three runs on an idle machine. The bench labels the literate run 2,718 lines because splitting each file on newlines also counts the empty string after its final newline; `wc -l` counts 2,703 |
| Page and bundle sizes | the route table printed by `npm run build` |
| 55 prerendered routes | the `routes` of `.next/prerender-manifest.json` after `npm run build` (the Next.js progress counter says 58) |
| Home page JavaScript, 129.3 kB | the scripts in `.next/server/app/index.html` except the `noModule` polyfills, each compressed with `gzip -9n`, summed: what the page loads before the field starts. The field's two chunks, below, come on top |
| Field chunk sizes | `gzip -9nc .next/static/chunks/<chunk>.js \| wc -c` for the two chunks the worker loads; `-n` leaves the file name out of the header, as a server does |

## Accessibility audit

axe-core 4.11.0 is already in `node_modules`, as a dependency of `eslint-plugin-jsx-a11y`. The audit injects it into each page of the production build, in both themes. Reveal animations are forced visible first, so that axe sees the final contrast.

```bash
npm run build && npx next start -p 3124   # in one terminal
node axe-audit.mjs                         # in another; the script is below
```

```js
// axe-audit.mjs: needs puppeteer-core (`npm i -D puppeteer-core`).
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

1. Start the production build with `npm start`. Open `/` in headless Chrome 159, launched with `--enable-unsafe-webgpu --enable-gpu --use-angle=metal --ignore-gpu-blocklist`, at 1440×900 and 2× density (a 2880×1718 drawing buffer), in the dark theme.
2. Wait about 16 seconds for the governor to settle, then press <kbd>P</kbd>.
3. Read the frame rate, the p50 and p99, GPU time, LCP, CLS and long animation frames, the rows of the README's table. Do this for three separate loads.
4. For the four paths, open `/`, `/?field=webgl2`, `/?field=main` and `/?field=webgl2,main` once each, in loads separate from step 3, and read the particles, GPU and frame p95 rows of the HUD's Field section.

GPU time needs timer queries: `timestamp-query` in WebGPU, `EXT_disjoint_timer_query_webgl2` in WebGL2. Without them the HUD shows `n/a`.

## Demo recording

The demo is a screencast of the same production build, made on 2026-12-22 with Puppeteer and Chrome 159 (`--enable-unsafe-webgpu --enable-gpu --use-angle=metal --ignore-gpu-blocklist`). The scripts are in the README work folder, which is not part of the repository; the steps are:

1. Open `/` at 1440×900 and 1× density, in the light or the dark theme. At 2× density, with the recorder and other processes loading the machine, the governor stepped down, so the clip was recorded at 1×.
2. Hide everything but the field with a stylesheet: `body * { visibility: hidden } .field, .field * { visibility: visible }`.
3. Add a 30 px ring that follows the pointer (the site draws no cursor), then move the pointer in a figure of eight across the middle of the page, and record a 1200×450 crop at (120, 200).
4. Read the field's own caption, `… particles`, twice a second during the recording.
5. Cut 5 seconds in which every caption sample read 65,536, at 15 fps, and stretch the contrast around the page colour, `(11, 11, 12)` in the dark theme and `(250, 250, 249)` in the light one: each pixel's offset from it is multiplied by 6 (dark) or 7 (light) as one vector, and by less where a channel would clip, so the orange keeps its hue.
6. Find the ring in each frame and draw it again after the stretch, as a clean 2 px ring in the theme's accent (`#ff5d1a` dark, `#ff4f00` light), so the stretch cannot tint it.
7. Encode as animated WebP at quality 40, set to play once: five seconds, the most motion WCAG 2.2.2 allows without a pause control. The phone version is a 600×450 crop of the same frames whose window follows the ring.

The still shown under reduced motion is one frame of the same clip, with the same stretch, and on a phone the same frame of the phone crop. The caption log is how the clip was chosen: during long recordings the governor sometimes stepped down, as designed under the extra load (see [the FAQ](../README.md#faq-and-troubleshooting)).
