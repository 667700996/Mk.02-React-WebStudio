# README facts: Mk.02 React WebStudio

Every fact below has its evidence next to it: a file path (with line numbers where useful), or a command together with what it printed. Measurements were taken on **2026-12-21** on this machine:

| | |
|---|---|
| Machine | Mac16,12 · Apple M4 (`sysctl -n hw.model machdep.cpu.brand_string`) |
| OS | Darwin 25.6.0 |
| Node | v22.18.0 (`node -v`) |
| Browser | Google Chrome 159.0.8154.112, headless (`--headless=new`), `--enable-unsafe-webgpu --use-angle=metal` |
| Display for browser runs | 1440×900 viewport, `deviceScaleFactor: 2` → drawing buffer 2880×1718 |

Anything measured in a browser is **environment-bound**: the README marks it as "measured on Apple M4, headless Chrome 159" and never presents it as a universal number.

---

## 1. Repository identity

| Fact | Value | Evidence |
|---|---|---|
| Repository | `667700996/Mk.02-React-WebStudio`, public, MIT | `gh repo view 667700996/Mk.02-React-WebStudio --json name,visibility,licenseInfo` → `"name":"Mk.02-React-WebStudio","visibility":"PUBLIC","licenseInfo":{"key":"mit"}` |
| Default branch | `main` (only branch, local and remote) | `gh repo view … --json defaultBranchRef` → `main`; `git branch -a` |
| GitHub About / homepage / topics | **all empty** | `gh repo view` → `"description":"","homepageUrl":"","repositoryTopics":null` |
| CI | one workflow, `.github/workflows/ci.yml`, workflow name **CI**, one job **check** | `.github/workflows/ci.yml` |
| CI triggers | `push` to `main`, every `pull_request` | `ci.yml` `on:` block |
| CI steps | checkout → setup-node **22** with npm cache → `npm ci` → `npm run lint && npm run typecheck` → `npm test` with `PROPERTY_RUNS=1000` → `npm run build`; `timeout-minutes: 15`, `ubuntu-latest` | `ci.yml` |
| CI status | last run on `f89c31b3`: **success**; run on `b489d753`: **failure**. The failed build stopped at `/source/property/opengraph-image` with `Error: No fonts are loaded` (the Google Fonts fetch failed on the runner) | `gh run list -L 8`; `gh run view <id> --log-failed` |
| License | MIT, `Copyright (c) 2025 Hwan` | `LICENSE` |
| Commits | 185 on `main`, linear, **0 merge commits**; 170 of them have the message `-` (written by the owner's auto-commit tool) | `git rev-list --count HEAD`; `git log --merges` (empty); `git log --format=%s \| grep -c '^-$'` |
| Authors | `667700996` 183, `Hwan` 2 | `git shortlog -sn HEAD` |
| First commit | 2025-11-22 `5c9d8025` "Add files via upload" | `git log --reverse` |

## 2. What it is

| Fact | Evidence |
|---|---|
| Product name on the site: **Commonline Studio**; short name **Commonline** | `src/lib/siteConfig.ts` (`name`, `shortName`) |
| Tagline: **"Make complexity feel inevitable."** | `siteConfig.ts`; rendered as the home `<h1>` (`src/app/page.tsx`) |
| Hero copy: "Commonline is an independent design engineering practice creating digital products, interfaces, and visual systems where clarity and character are inseparable." | home page, captured in `docs/media/home-*.webp` |
| Location: Seoul, 37.5665° N 126.9780° E | `siteConfig.ts`; home hero |
| Site URL configured: `https://commonline.studio` | `siteConfig.ts` (`url`). **Whether it is deployed is unknown**: open question Q1 |
| Navigation: Work, Practice, System, Source, Insights, About | `siteConfig.ts` `navLinks` |
| Content: 3 case studies (`halo`, `flux`, `axiom`), 3 posts (`first-post.mdx`, `second-post.md`, `third-post.mdx`), 15 literate source modules | `src/lib/portfolioProjects.ts`; `content/`; `src/lib/sourceIndex.ts` |
| The case studies are self-described concept work: "Independent R&D concept" | `portfolioProjects.ts` (`context`), case study pages |

**Audience (inferred from content, not stated in a file):** (a) people commissioning design-engineering work, who are the site's visitors; (b) engineers reading the code, who are the README's main readers (the `/source` section and the colophon exist for them); (c) the owner as maintainer.

**Problem it answers:** a portfolio that has to *prove* craft rather than claim it. The site's own text calls this a "proof-of-craft layer" (commit `bc328585`), and each claim links to running code (`/source`, `/colophon`, live HUD).

**Top 5 differentiators (each verifiable):**

1. A 65,536-particle curl-noise field simulated on the GPU, rendered in an OffscreenCanvas worker. It has two complete backends (WebGPU compute and WebGL2 transform feedback) and four selectable paths. Evidence: `src/lib/field/*`, `?field=` param in `src/lib/field/select.ts`, measured in §9.
2. A closed-loop quality governor that measures frame intervals and GPU time to pick a tier, instead of sniffing devices. Evidence: `src/lib/field/governor.ts`, 9 tests.
3. Physical springs solved in closed form and compiled to CSS `linear()` at build time; no animation JavaScript runs per frame. Evidence: `src/lib/spring.ts`, `src/lib/motionTokens.ts`, 9 tests.
4. Literate source: 15 modules rendered at `/source/[slug]` from the files on disk by a template-aware lexer. Evidence: `src/lib/literate.ts`, `src/lib/sourceIndex.ts`, 10 tests.
5. Live instruments: a HUD with frame-interval histogram, LCP/CLS/INP/TTFB, long animation frames and field stats; grid overlay; command menu. Evidence: `src/components/DevOverlays.tsx`, `src/lib/vitals.ts`, `src/components/CommandMenu.tsx`.

## 3. Stack

| Package | Declared | Installed | Evidence |
|---|---|---|---|
| next | 15.5.31 | 15.5.31 | `package.json`; `node -e "require('next/package.json').version"` |
| react / react-dom | 19.1.10 | 19.1.10 | same |
| sass | ^1.93.2 | 1.93.2 | `package-lock.json` (`node_modules/sass` → `1.93.2`) |
| shiki | | 3.13.0 | `node_modules/shiki/package.json` |
| gray-matter | | 4.0.3 | same |
| next-mdx-remote | | 6.0.0 | same |
| rehype-pretty-code | | 0.14.1 | same |
| typescript (dev) | ^5 | 5.9.3 | same |
| eslint (dev) | ^9 | 9.37.0 | same |
| @webgpu/types (dev) | ^0.1.74 | 0.1.74 | same |
| axe-core (transitive, via `eslint-plugin-jsx-a11y`) | | 4.11.0 | same; used only for the audit in §9 |

* **Runtime dependencies: 8.** gray-matter, next, next-mdx-remote, react, react-dom, rehype-pretty-code, sass, shiki (`package.json` `dependencies`).
* No UI kit, animation library or 3D engine in `dependencies` (same list).
* `overrides`: `next` → `postcss ^8.5.23` (`package.json`).
* TypeScript `strict: true`, `allowImportingTsExtensions: true` (`tsconfig.json`).
* ESLint: `next/core-web-vitals` + `next/typescript` (`eslint.config.mjs`).

**Node version.** There is no `engines` field and no `.nvmrc` (`package.json`, `ls -a`). Next itself requires `^18.18.0 || ^19.8.0 || >= 20.0.0` (`node_modules/next/package.json` `engines`). But `npm test` and `npm run bench` run `.ts` files directly through Node's built-in type stripping (`package.json` scripts), which is on by default from **Node 22.18** (and 23.6+). CI pins Node 22 (`ci.yml`). **Effective minimum for the full `npm run check`: Node 22.18.**

## 4. Commands

From `package.json` `scripts`:

| Command | Runs | Measured here (wall, `time -p`) |
|---|---|---|
| `npm run dev` | `next dev` | not timed |
| `npm run build` | `next build` | **8.89 s** (warm `.next` cache); Next's progress counter says 58; `.next/prerender-manifest.json` lists 55 routes (29 pages, 21 OG images, `/_not-found`, feed, sitemap, robots, favicon) |
| `npm start` | `next start` | used for every capture on port 3124 |
| `npm run lint` | `eslint` | **1.56 s** (4.94 s with a server and Chrome running) |
| `npm run typecheck` | `next typegen && tsc --noEmit` | **1.08 s** (4.27 s under load) |
| `npm test` | `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test "tests/**/*.test.ts"` | **0.47 s** wall (1.82 s under load); `# tests 55 · pass 55 · fail 0 · duration_ms 379` |
| `PROPERTY_RUNS=1000 npm test` | same, 1,000 cases per property (as in CI) | `# pass 55 · duration_ms 5846` |
| `npm run check` | `lint && typecheck && test && build` (the CI steps, without `PROPERTY_RUNS=1000`) | **11.39 s**, all green, idle machine, warm cache |
| `npm run bench` | `node … scripts/bench.ts` | see §9 |

Primary timings were taken on an idle machine (no server, no browser); the figures in parentheses were taken while `next start` and headless Chrome were running, to show the spread.

## 5. Configuration, flags, keys, environment

**URL parameter** (`src/lib/field/select.ts`): `?field=` takes `webgpu`, `webgl2`, `main`, or combinations such as `webgl2,main`. It forces the backend and/or the main-thread path.

**Environment variables**
| Name | Default | Where | Effect |
|---|---|---|---|
| `PROPERTY_SEED` | `0x5eed` (24301) | `tests/support/property.ts:45-46` | base seed for every property; a failure prints it for replay |
| `PROPERTY_RUNS` | 200 | `tests/support/property.ts:45-47` | cases per property (CI uses 1000) |
| `TZ` | set inside the test | `tests/format.test.ts` | pins the timezone for the date tests |

The app reads no environment variables of its own (`grep -rn process.env src scripts` → no matches).

**Keyboard** (from `src/components/CommandMenu.tsx`, `DevOverlays.tsx`, `Navbar.tsx`, `ThemeSwitch.tsx`, `work/CaseKeyboard.tsx`, `work/ArtworkPlayground.tsx`, `src/lib/keyboard.ts`):
| Keys | Action |
|---|---|
| ⌘K / Ctrl+K, `/` | open the command menu (letters fall back to the physical key on non-Latin layouts: `isLetterKey`) |
| ↑ ↓, Alt+Home / Alt+End, Enter, Esc | move, jump, open, close inside the menu |
| G | 12-column grid overlay |
| P | performance HUD |
| Esc | close the mobile navbar |
| ← → | previous / next case study (`CaseKeyboard`) |
| Arrow keys | theme radio group; artwork playground controls |
Every global shortcut is ignored while typing (`isTypingContext` in `src/lib/keyboard.ts`).

**Theme**: `localStorage['theme']` = `light` \| `dark`; absent = follow the system (`src/lib/theme.ts`). An inline script sets `data-theme` and the `.js` class before first paint (`src/lib/themeScript.ts`).

**`next.config`**: `reactStrictMode`, `poweredByHeader: false`, and headers `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` with camera / microphone / geolocation disabled.

**Contact API** (`src/app/api/contact/route.ts`, `src/lib/contact.ts`): `POST /api/contact` with JSON. Responses: 400 for a non-JSON body, 422 with per-field errors, otherwise **501 "Message delivery is not configured"**. Delivery is deliberately not implemented and personal data is not logged. Validation: name required; email `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$`; reason ∈ {Opportunity, Project, Collaboration, Something else}; message 10–2000 chars.

**Analytics** (`src/components/Analytics.tsx`): a stub that only dispatches a `commonline:page_view` DOM event. No provider is wired.

## 6. Features and algorithms

### 6.1 Particle field (`src/lib/field/`, 11 files)

| File | Lines | Role |
|---|---|---|
| `wgsl.ts` | 211 | WGSL compute + render + fade shaders |
| `webgpu.ts` | 389 | WebGPU renderer |
| `shaders.ts` | 237 | GLSL ES 3.0 shaders |
| `renderer.ts` | 376 | WebGL2 renderer |
| `loop.ts` | 285 | frame loop shared by worker and main thread |
| `governor.ts` | 181 | quality governor |
| `protocol.ts` | 66 | main ↔ worker messages |
| `backend.ts` | 63 | backend contract and factory |
| `field.worker.ts` | 27 | worker entry |
| `select.ts` | 23 | `?field=` parsing |
| `stats.ts` | 22 | stats store for the HUD |
(`wc -l`)

* **Velocity** (`wgsl.ts:105-130`, mirrored in `shaders.ts:117-150`):
  * $\psi(\mathbf p,t)=\operatorname{snoise}(0.62\,\mathbf p,\;0.05\,t)+0.28\,\operatorname{snoise}(1.7\,\mathbf p+17,\;0.09\,t)$
  * $\mathbf v=0.06\,(\partial_y\psi,\,-\partial_x\psi)$ by central differences, $e=0.0035$
  * Pointer term with $f=e^{-\lvert\mathbf d\rvert^2/0.045}\cdot s$: $\mathbf v \mathrel{+}= f\,(2.4\,\mathbf d^{\perp}+0.6\,\mathbf d+0.35\,\mathbf v_{\text{pointer}})$
  * Lifespan $=\operatorname{mix}(5,11,\operatorname{fract}(7.31\,\text{seed}))$ seconds. Respawn on age ≥ 1 or leaving \[−0.02, 1.02\].
* **Noise**: 3D simplex noise by Stefan Gustavson / Ashima Arts, MIT (cited in the shader header comments).
* **Particle** = `vec4(x, y, age, seed)` (`wgsl.ts`, `shaders.ts`).
* **WebGPU** (`webgpu.ts`): compute workgroup **256**, particles updated **in place** in one storage buffer, drawn as instanced quads; `create*PipelineAsync` before `getContext` so a WGSL rejection still falls back to WebGL2; `timestamp-query` for GPU time; `device.lost` triggers a rebuild; buffers clamped to `maxTextureDimension2D`.
* **WebGL2** (`renderer.ts`): transform feedback ping-pong with `RASTERIZER_DISCARD`, in four passes (simulate → persist → deposit → blit). GPU time from `EXT_disjoint_timer_query_webgl2`.
* **Uniforms** (`wgsl.ts:148` and the `Simulation` struct):
  * `Simulation`, 64 B: time 0, dt 4, aspect 8, count (u32) 12, pointer vec4 16, velocity vec4 32, frame (u32) 48.
  * `Look`, 64 B: ink 0, accent 16, resolution 32, opacity 40, pointSize 44, accentRatio 48.
  * Decay, 16 B.
  * The WebGPU path writes **144 bytes** of uniforms per frame.
* **Persistence** (`renderer.ts:334-341`, `webgpu.ts:320`, `shaders.ts:235`, `wgsl.ts:209`): $c' = \max(c\cdot p^{\Delta t} - 1.5/255,\;0)$ with $p=0.1$ per second. It is frame-rate independent, and the floor makes 8-bit trails reach zero.
* **Ink** (`loop.ts:127`): opacity $=\min\!\big(0.2,\;0.11\,(\rho_{\text{ref}}/\rho)^{0.75}\big)$, $\rho$ = particles per CSS pixel², $\rho_{\text{ref}} = 16384/(1440\cdot900)$.
* **Loop** (`loop.ts`): `STILL_STEPS 180` (one still frame under reduced motion), `REPORT_EVERY 500` ms, `MAX_DPR 2`. Messages are queued until the backend exists. Frames run only while visible. Reduced-motion stills are coalesced over 150 ms of resizes. Everything is ignored after dispose.
* **Four paths**: {WebGPU, WebGL2} × {worker, main thread}; a worker that reports no GPU context retries once on the main thread (commit `394eae0f` body).
* **Bundle**: field code is fetched by the worker. `.next/static/chunks/field.*.js` is 3,022 B raw / 1,647 B gzip, plus chunk `966.*.js` at 26,095 B raw / 9,336 B gzip, for **≈ 11.0 kB gzip** together (`wc -c`, `gzip -9c | wc -c`).

### 6.2 Quality governor (`governor.ts`)
* **Tiers**: 4,096 @ 0.5× resolution · 8,192 @ 0.75× · 16,384 · 32,768 · 65,536 (full resolution for the top three).
* **Constants**: window of 30 frame intervals; overrun = p90 > 1.45 × refresh; headroom = p90 < 1.2 × refresh; 2 overrun windows to step down; 3,000 ms of headroom to step up; cooldown 1,000 ms; failed-probe backoff 2,000 ms, doubling up to 60,000 ms; frames > 250 ms are pauses, not load; GPU-busy veto when GPU time > 0.5 × refresh.
* **Refresh** is learned as the p10 frame interval, clamped to \[1000/240, 1000/60\] ms (a 240–60 Hz panel). A steady 30 fps is accepted as a 30 Hz panel only when the last GPU time is under 8 ms (`governor.ts:95-102`).
* **First guess** (`initialTier`): coarse pointer or `deviceMemory ≤ 4` or `hardwareConcurrency ≤ 4` → tier 1; ≥ 10 cores → tier 3; otherwise tier 2.
* Lineage: comments compare the probe/backoff to TCP congestion control.

### 6.3 Springs (`spring.ts`, 239 lines; `motionTokens.ts`)
* $m\ddot x + c\dot x + kx = 0$, $\omega_0=\sqrt{k/m}$, $\zeta=c/(2\sqrt{km})$ (`spring.ts:8-13`).
* Closed form for every regime (`spring.ts:61-94`):
  * Critical when $\lvert\zeta-1\rvert<10^{-6}$: $(A+Bt)e^{-\omega_0 t}$.
  * Under: $e^{-\zeta\omega_0 t}(A\cos\omega_d t+B\sin\omega_d t)$ with $\omega_d=\omega_0\sqrt{1-\zeta^2}$.
  * Over: $C_1e^{r_1t}+C_2e^{r_2t}$. The slow root comes from Vieta, $r_1=\omega_0^2/r_2$, to avoid cancellation.
* `settlingTime`: the first time after which $\lvert 1-x\rvert<\varepsilon$ and $\lvert\dot x\rvert<\varepsilon\,\omega_0$, with $\varepsilon=10^{-3}$.
* `springEasing`: sample every 1 ms, then simplify with the vertical-error Ramer–Douglas–Peucker variant, tolerance 0.002. Stops are printed with percent digits scaled to the duration. Motion longer than `MAX_SECONDS = 20` is refused.
* **Shipped tokens** (computed with `springEasing` from `springs`):

| Token | k · c · m | ζ | settles | stops |
|---|---|---|---|---|
| `--spring-snappy` | 420 · 36 · 1 | 0.878 | 425 ms | 22 |
| `--spring-gentle` | 170 · 19 · 1 | 0.729 | 763 ms | 24 |
| `--spring-bouncy` | 260 · 13 · 1 | 0.403 | 1015 ms | 46 |

  The colophon (`docs/media/colophon-springs-*.webp`) shows the same values: 425 ms / 22, 763 ms / 24, 1015 ms / 46, and overshoot 0.3 % / 3.5 % / 25.1 %.
* Fallback without `linear()`: `--ease-out: cubic-bezier(0.16, 1, 0.3, 1)`.

### 6.4 Literate source (`literate.ts`, 275 lines; `sourceIndex.ts`; `highlight.ts`)
* 15 modules, in this order: spring, field-backend, field-webgpu, field-wgsl, field-select, field-shaders, field-renderer, field-governor, field-loop, field-protocol, view-transitions, vitals, fuzzy, literate, property. Together they are 2,718 lines (bench output).
* The lexer tracks strings, template literals with nested `${}`, block comments, the regex-vs-division rule, and JSX `</tag>` / `/>`. A top-level comment becomes prose; a `//` inside a template (e.g. an embedded shader) stays code.
* Shiki themes `github-light-high-contrast` / `github-dark-high-contrast`, one highlighter shared per build.
* Performance history: commit `a0ad22fe` reports "parseLiterate over all modules: 42 ms → 5 ms" after removing a per-character keyword look-behind.

### 6.5 Instruments
* `vitals.ts` (172 lines) measures LCP, CLS (session windows: gaps < 1 s, window < 5 s), INP, TTFB, and long animation frames, with `longtask` as the fallback. The stores use `useSyncExternalStore` (`vitals.ts`, `field/stats.ts`, `overlays.ts`, `theme.ts`).
* `DevOverlays.tsx`: the HUD (P) shows fps, p50/p99, a frame-interval histogram (≤8, 12, 17, 25, 33, 50, 50+ ms), vitals, JS bytes, DOM nodes, and the field's backend, thread, particles, buffer, GPU time, frame p95 and display rate. Frame stats use `useState` and run only while the HUD is open.
* `CommandMenu.tsx` + `fuzzy.ts`: subsequence fuzzy ranking (word starts > inner matches; substrings > subsequences), groups Source / Actions / Navigate.
* `ViewTransitions.tsx`: the View Transitions API bridged to the App Router.

### 6.6 Other site systems
* Routes (`find src/app -name page.tsx -o -name route.ts`): `/`, `/about`, `/blog`, `/blog/[slug]`, `/work/[slug]`, `/source`, `/source/[slug]`, `/colophon`, `/contact`, `/privacy`, `/terms`, `/feed.xml`, `/api/contact`, plus `robots.txt`, `sitemap.xml` and generated `opengraph-image` routes.
* OG cards (`src/lib/og.tsx`): generated at build with `next/og`, fonts fetched from Google Fonts **at build time**.

## 7. Architecture (from the code)

* **Build time**: MDX/Markdown posts (gray-matter, next-mdx-remote, rehype-pretty-code), the literate source pages (Shiki), the spring tokens (compiled to CSS custom properties) and the OG images are all produced by `next build`. All 58 pages are prerendered (`npm run build`: `○`/`●` everywhere except `ƒ /api/contact`).
* **Main thread**: React components; `Field.tsx` mounts the field on idle, transfers an OffscreenCanvas to `field.worker.ts`, or runs `loop.ts` on the main thread as the fallback.
* **Worker**: `loop.ts` + governor + a backend from `backend.ts` (WebGPU or WebGL2).
* **GPU**: owns all particle state; the CPU never reads particles back.

## 8. Code statistics

Method: `git ls-files` limited to `.ts .tsx .scss .mdx .md .mjs .yml .json`, excluding `README*` and `package-lock.json`. Script: `/private/tmp/claude-501/s/837825930927/scratchpad/loc.py`. A line is **blank** if empty after trimming, and a **comment** if it starts with `//` or lies inside `/* … */` (for TS/TSX/SCSS/JS). Everything else is code. Shader source inside template strings counts as TypeScript.

| Area | Files | Code | Comment | Blank | Total |
|---|---:|---:|---:|---:|---:|
| src/styles | 8 | 3,132 | 78 | 654 | 3,864 |
| src/components | 30 | 2,169 | 80 | 275 | 2,524 |
| src/lib/field | 11 | 1,384 | 262 | 234 | 1,880 |
| src/app | 22 | 1,584 | 6 | 137 | 1,727 |
| src/lib (other) | 21 | 1,229 | 175 | 159 | 1,563 |
| tests | 11 | 701 | 42 | 88 | 831 |
| root config | 5 | 108 | 5 | 7 | 120 |
| content | 3 | 53 | 0 | 13 | 66 |
| src/hooks | 3 | 48 | 5 | 13 | 66 |
| scripts | 1 | 42 | 6 | 5 | 53 |
| .github | 1 | 27 | 0 | 4 | 31 |
| docs | 1 | 21 | 0 | 5 | 26 |
| **Total** | **117** | **10,498** | **659** | **1,594** | **12,751** |

Totals per area equal `wc -l` (e.g. `git ls-files src/lib/field | xargs wc -l` → 1,880). A first pass of the script used `split('\n')`, which counted every final newline as an extra blank line (+1 per file); it was corrected to `splitlines()`.

By language (code / comment / blank): TypeScript 52 files 3,419 / 496 / 505; TSX 48 files 3,749 / 85 / 409; SCSS 9 files 3,140 / 78 / 654; JSON 2 / 68; MDX 2 / 38; Markdown 2 / 36; YAML 1 / 27; JavaScript 1 / 21. Comment share of non-blank TS + TSX + SCSS lines: 659 / 10,967 = 6.0 %; in `src/lib/field` alone 262 / 1,646 = 15.9 %.

Code lines by language × area (TS/TSX/SCSS only, 10,308 lines), used for the sankey:
* SCSS → src/styles 3,132; SCSS → src/app 8
* TSX → src/components 2,169; TSX → src/app 1,493; TSX → src/lib 87
* TypeScript → src/lib/field 1,384; → src/lib 1,142; → tests 701; → src/app 83; → src/hooks 48; → scripts 42; → root 19

Tests: **55 tests in 10 files** (+ `tests/support/property.ts`, 66 lines).
* By file: color 3, contact 3, format 3, fuzzy 5, governor 9, keyboard 2, literate 10, loop 9, spring 9, vitals 2.
* Source: `grep -cE "^\s*test\(" tests/*.test.ts`, and the `npm test` summary.

## 9. Measurements (2026-12-21, environment above)

**Benchmarks** (`npm run bench`, idle machine, three consecutive runs; median, p10–p90 of the first):
| Benchmark | Median | p10–p90 | Runs 2 / 3 |
|---|---|---|---|
| springEasing (bouncy) · solve + sample + simplify | 0.144 ms | 0.141–0.156 | 0.146 / 0.143 |
| simplify · 1,000-point spring curve | 0.024 ms | 0.024–0.025 | 0.025 / 0.024 |
| governor · 10,000 frame samples | 0.947 ms | 0.929–1.015 | 0.966 / 0.952 |
| parseLiterate · all 15 modules (2,718 lines) | 1.760 ms | 1.717–1.831 | 1.765 / 1.777 |
| fuzzyMatch · 5 labels × 4 queries | 1.93 µs | 1.91–1.97 | 1.95 / 1.97 |

The same bench with `next start` and Chrome running gave 0.576 ms / 0.091 / 3.385 / 5.544 / 6.07 µs, so the load roughly triples the numbers. The README reports the idle run and says so.

**Field, live HUD** (production build, `/`, dark theme, read 16 s after load; three runs):
| | Run 1 | Run 2 | Run 3 |
|---|---|---|---|
| fps / p50 / p99 | 60 / 16.7 / 16.8 ms | 60 / 16.7 / 16.8 | 60 / 16.7 / 16.8 |
| LCP | 128 ms | 80 ms | 72 ms |
| CLS | 0.000 | 0.000 | 0.000 |
| INP | 24 ms | 24 ms | 16 ms |
| TTFB | 4 ms | 3 ms | 5 ms |
| Long animation frames | 1 (92 ms, cold profile) | 0 | 0 |
| Field | WebGPU · worker · 65,536 · 2880×1718 · GPU 4.06 ms | 4.19 ms | 3.20 ms |
| JS / DOM | 132 kB / 1,006 nodes | same | same |

**Four paths** (`?field=…`, same setup, one run each):
| Path | Particles | GPU | Frame p95 | Display |
|---|---|---|---|---|
| `webgpu` (WebGPU · worker) | 65,536 | 3.22 ms | 16.8 ms | 60 Hz |
| `webgl2` (WebGL2 · worker) | 65,536 | 3.72 ms | 16.7 ms | 60 Hz |
| `main` (WebGPU · main) | 65,536 | 3.20 ms | 16.7 ms | 60 Hz |
| `webgl2,main` (WebGL2 · main) | 65,536 | 3.81 ms | 16.8 ms | 60 Hz |

**Governor under a screen recorder**: during the first dark-theme screencast, the HUD caption read "8,192 particles · 0.4 ms GPU", meaning the governor had stepped down under the recorder's load. A re-take read 65,536 · 3.3 ms. The demo in the README is the re-take (`docs/media/field-demo-dark.webp`).

**Accessibility**: axe-core 4.11.0 injected into the production build. **15 routes × 2 themes = 30 runs, 0 violations**: `/`, `/work/halo`, `/work/flux`, `/work/axiom`, `/about`, `/blog`, `/blog/first-post`, `/blog/second-post`, `/blog/third-post`, `/contact`, `/colophon`, `/source`, `/source/spring`, `/privacy`, `/terms`. Script: `/private/tmp/claude-501/s/837825930927/scratchpad/tools/measure.mjs`.

**Build output** (`npm run build`):
* Next's progress counter: 58. Prerender manifest: 55 routes (29 pages, 21 OG images, `/_not-found`, feed, sitemap, robots, favicon); `/api/contact` is dynamic.
* Page JS: `/` 5.52 kB (116 kB first load), `/colophon` 4.17 kB, `/contact` 3.19 kB, `/work/[slug]` 1.96 kB.
* Shared first-load JS: 103 kB.

**Not measured**: Lighthouse (no run exists), INP under real interaction, any device other than this Mac, Firefox and Safari.

## 10. Quality mechanisms
* `npm run check` = CI (`ci.yml`, `package.json`).
* The property harness, `tests/support/property.ts` (66 lines), has no dependencies:
  * seeded `mulberry32` generators; `forAll(gen, prop, { runs = 200, seed = 0x5eed })`;
  * a failure message names the run, `PROPERTY_SEED` and the input.
* Independent oracles: spring closed form vs an RK4 integrator (`tests/spring.test.ts:31`); CSS `linear()` evaluated as a browser would (`:127`).
* Simulated devices drive the governor (`tests/governor.test.ts`). Fake renderers and a fake clock drive the loop (`tests/loop.test.ts`).
* The round-trip test parses every `/source` module without losing a code line (`tests/literate.test.ts:82`).
* `.gitignore` pattern `* [2-9].*` excludes sync duplicates; `src/lib/sourceFiles.ts` skips them too.

## 11. History milestones (`git log --date=short`, named commits only)
| Date | Commit | Milestone |
|---|---|---|
| 2025-11-22 | `5c9d8025` | Initial upload |
| 2025-12-04 | `e896dd3c` | Ignore build output |
| 2025-12 (12, 15, 30) | (`-` commits; 76 on 2025-12-30) | Unnamed iteration |
| 2026-07-31 | (`-` commits) | Unnamed iteration |
| 2026-10-08 | `7a489a43` | Redesign as a systematic, minimal portfolio |
| 2026-10-08 | `bc328585` | Proof-of-craft layer: live vitals, instruments, transitions, playground |
| 2026-12-18 | `a390b3d2` | Field and source surfaced in the interface |
| 2026-12-18 | `33a1fcad` | Proof-in-code links, RSS feed, enabled CI |
| 2026-12-18 | `63dccc5e` | Architecture documented; wider tests |
| 2026-12-18 | `f57d8264` | Ink normalised by on-screen density |
| 2026-12-18 | `6d5a6821` | OG cards for source modules |
| 2026-12-18 | `2ee55be4` | WebGPU compute backend behind a shared contract |
| 2026-12-18 | `a0ad22fe` | Benchmark harness; lexer 42 ms → 5 ms |
| 2026-12-18 | `7544740a` | WebGPU backend, loop tests, benchmarks documented |
| 2026-12-18 | `394eae0f` | Hardening across engines; spring and lexer edge cases |
| 2026-12-18 | `b1e146fa` | Colophon: four rendering paths runnable from the page |
| 2026-12-21 | `b489d753`… | README work (auto-committed) |

## 12. Lineage (only what the code cites)
* Simplex noise: Stefan Gustavson & Ashima Arts (MIT) (`wgsl.ts:31`, `shaders.ts:30`).
* PCG integer hash for GPU random numbers (`wgsl.ts:14`, `shaders.ts:12-16`).
* Ramer–Douglas–Peucker, vertical-error variant (`spring.ts:140-147`).
* Vieta's formulas for the slow overdamped root (`spring.ts:86-88`).
* Runge–Kutta 4 as the test oracle (`tests/spring.test.ts`).
* mulberry32 PRNG (`tests/support/property.ts:10`).
* TCP congestion control as the analogy for probe-and-backoff (`governor.ts:11`).
* The CLS session-window definition, "per the metric definition" (`vitals.ts:103`).

## 13. Existing docs
* `docs/next-steps.md` (27 lines, English) is **stale**: it lists as future work several things that already exist (RSS, dynamic OG images, JSON-LD, sitemap, CI with lint and type checks).
* Still unimplemented items from it: CMS, author profiles / series taxonomy, MDX component mapping, analytics provider, experimentation harness, CRM / credentials wall, client portal, Lighthouse budgets in CI, observability, axe in CI, testimonial media player, case-study embeds, custom cinematic hero.

## 14. Self-documentation features
* `/colophon`: the site's own specimen (type, colour tokens, grid, motion, springs, the field with its four paths, accessibility notes).
* `/source`: the 15 modules, rendered from disk.
* The HUD (P) and the grid (G) are visible on any page.
* `docs/media/` (this work): 26 screenshots (13 views × 2 themes), 2 animated field demos, 2 banners, 2 dividers, 1 social preview.

## 15. Open questions for the owner
1. Is `https://commonline.studio` live? If so it can be the repo's website URL and a README link. If not, the README should not link it as a live site.
2. Is the copyright holder "Hwan" (LICENSE) the name to show in the README footer?
3. `x.com/commonlinestudio` and `youtube.com/@commonlinestudio` are configured in `siteConfig.ts`. Are they real accounts? The README does not link them until confirmed.
4. Is adding `"engines": { "node": ">=22.18" }` to `package.json` wanted? It is a code change, so it was not made.

## 16. GitHub rendering behaviour (verified 2026-12-21)

Checked against GitHub itself, not against a local renderer: the `/markdown` API (`mode: gfm`, `context: 667700996/Mk.02-React-WebStudio`), the live repository page, and GitHub's Mermaid viewer (`viewscreen.githubusercontent.com/markdown/mermaid`, driven with the same messages github.com sends it, client-side only).

| Finding | Evidence | Consequence in the README |
| :-- | :-- | :-- |
| `$…$` and `$$…$$` math goes through Markdown escaping first: `\,` `\;` `\!` lose their backslash | live page HTML of commit `19121afd`: `$f=e^{-\lvert\mathbf{d}\rvert^{2}/0.045},s$` | all math uses `` $`…`$ `` (inline) and ```` ```math ```` (display); API output now keeps `\,` |
| `\operatorname` is refused: "The following macros are not allowed: operatorname" | MathJax error box in the rendered preview | `\mathrm{snoise}`, `\mathrm{mix}`, `\mathrm{fract}` |
| `<` and `>` inside `` $`…`$ `` are escaped twice (`&amp;lt;`) | API output | `\lt` and `\gt` |
| Math inside footnotes is not rendered | API output: the footnote kept `$<code>…</code>$` | the Vieta footnote uses Unicode, r₁r₂ = ω₀² |
| A custom `fontFamily` in a Mermaid init clips the last glyph of node labels | viewer screenshots ("WebGPURendere", "Governoı") | no `fontFamily`; Mermaid's default face |
| Sankey links are drawn with `mix-blend-mode: multiply`, so they nearly vanish on `#0d1117`; `themeCSS` is ignored | dark viewer screenshots, with and without `themeCSS` | static fallback (links visible) in `<details>` |
| Heading anchors for `✦ Demo` and `◆ 1 · A GPU …` are `#-demo` and `#-1--a-gpu-particle-field-off-the-main-thread` | `id="user-content-…"` on the live page | all 68 in-page links (30 distinct anchors) resolve against the live page |
| Heading glyphs were later removed (round 4), so anchors are now `#demo` and `#1--a-gpu-particle-field-off-the-main-thread` | link check against the heading slugs | all in-page links resolve |
| The `/markdown` API in `gfm` mode turns soft line breaks into `<br>`; the repository page does not | API output | the badge row is written on one line, so both agree |
