# How the README's numbers were measured

Every figure in the [README](../README.md#performance) came from one of the procedures below, run on 2026-12-21 on an Apple M4 (Mac16,12) with Node 22.18.0 and Google Chrome 159. Re-run them to check a number, or to measure your own machine.

## Repository commands

| Figure | Command |
| :-- | :-- |
| 55 tests | `npm test` (and `PROPERTY_RUNS=1000 npm test`, as CI runs it) |
| Script times (lint 1.6 s, typecheck 1.1 s, test 0.5 s, build 8.9 s, check 11.4 s) | `time npm run <script>`, idle machine, warm cache, after one discarded run |
| Hot-path medians | `npm run bench`, three runs on an idle machine |
| Page and bundle sizes, 55 prerendered routes | the route table printed by `npm run build` |
| Field chunk sizes | `gzip -c .next/static/chunks/<chunk>.js \| wc -c` for the two chunks the worker loads |

## Accessibility audit

axe-core 4.11.0 is already in `node_modules`, as a dependency of `eslint-plugin-jsx-a11y`. The audit injects it into each page of the production build, in both themes. Reveal animations are forced visible first, so that axe sees the final contrast.

```bash
npm run build && npx next start -p 3124   # in one terminal
node axe-audit.mjs                         # in another; the script is below
```

```js
// axe-audit.mjs: needs `npm i -D puppeteer-core` or any Chrome automation.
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

The 15 routes cover every page template: home, case study, about, blog index, post, contact, colophon, source index, source module and the legal pages. The other 14 `/source/[slug]` pages share those templates and were not audited one by one. The 404 page has its own template and was not audited.

## Field and Web Vitals

These come from the site's own HUD, not from an external tool.

1. Start the production build with `npm start`. Open `/` in Chrome at 1440×900 and 2× density, which gives a 2880×1718 drawing buffer.
2. Wait about 16 seconds for the governor to settle, then press <kbd>P</kbd>.
3. Read the frame rate, the p50 and p99, GPU time, LCP, CLS, INP, TTFB and long frames. Do this for three separate loads.
4. For the four paths, repeat with `/?field=webgl2`, `/?field=main` and `/?field=webgl2,main`, and read the GPU row.

GPU time needs timer queries: `timestamp-query` in WebGPU, `EXT_disjoint_timer_query_webgl2` in WebGL2. Without them the HUD shows `n/a`.

The demo recording was taken the same way, with a screencast of the headless page. A recorder competes for the GPU, so the governor may step down during a recording (see the FAQ).
