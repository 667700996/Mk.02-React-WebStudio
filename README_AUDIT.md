# README audit: the previous README

Subject: the README as committed in `b489d753` and preserved byte-for-byte in [`README.backup.md`](README.backup.md) (993 lines). Line numbers refer to that file. Evidence for every verdict is in [`README_FACTS.md`](README_FACTS.md) (cited as **F§n**).

Verdicts:
* **✓ re-verified**: reproduced on 2026-12-21 with the same value.
* **✎ needs fix**: wrong, stale or imprecise; the replacement value is given.
* **⚠ environment-bound**: reproducible only on comparable hardware; the new README must state the environment.
* **? no evidence**: cannot be verified from the repository; listed for the owner to decide.

---

## 1. Numbers

| Line | Claim | Verdict | Evidence / replacement |
|---:|---|---|---|
| 43 | 65,536 particles, simulated entirely on the GPU | ✓ | top tier in `governor.ts`; HUD reads 65,536 on all four paths (F§9) |
| 44 | 60 fps, p99 frame 17.5 ms | ⚠ ✎ | today: 60 fps, **p99 16.8 ms**, three runs (F§9). Apple M4, headless Chrome 159, 60 Hz |
| 45 | ≈ 3 ms GPU time per frame | ⚠ ✎ | today: **3.2–4.2 ms** (WebGPU) and 3.7–3.8 ms (WebGL2) at 2880×1718 (F§9) |
| 46 | ≈ 100 ms LCP, CLS 0 | ⚠ ✓ | today: LCP 72 / 80 / 128 ms, CLS 0.000 (F§9). "≈ 100 ms" holds as a range; the new README gives the range |
| 47 | 4 paths | ✓ | `select.ts`; all four exercised (F§9) |
| 48 | 0 UI kits, animation libraries, 3D engines | ✓ | 8 runtime deps, none of those kinds (F§3) |
| 196 | 55 unit and property tests, Node 22.18+ | ✓ | `npm test` → 55 pass (F§4); type stripping needs 22.18 (F§3) |
| 495–506 | governor chart: per-second series, probes at 3.5 / 10.2 / 16.8 / 27.0 / 45.1 s, recipe `max(16.7, cost[tier] + 6)` with `cost = [3, 5, 9, 18, 34]` | ✎ **not reproducible as captioned** | feeding the real `createGovernor` that recipe gives one climb to tier 3 at 3.5 s and then **no change for the rest of the minute**: tier 3 produces 24 ms frames, just under the overrun line 1.45 × 16.67 = 24.17 ms. Replaced by the device the repository's own test uses (`tests/governor.test.ts:34`: tiers ≤ 2 → 1000/60 ms, else 1000/38 ms, jitter `mulberry32(7)`), which reproduces exactly: probes at 3.5, 9.9, 16.3, 27.1, 46.0, 80.8 s |
| 549–551 | spring table (ζ, settle, stops) | ✓ | F§6.3; the colophon shows the same values (screenshot `colophon-springs-*.webp`) |
| 763 | "`npm run check` is exactly what CI runs … with property tests searching 1,000 cases each" | ✎ | `check` does **not** set `PROPERTY_RUNS`; CI does (`ci.yml`). Fix: CI = `check` + `PROPERTY_RUNS=1000` |
| 767–776 | gantt "13.5 s": lint 1.8, tsc 1.9, test 0.5, build 9.3 s | ⚠ ✎ | today, idle: lint 1.56, typecheck 1.08, test 0.47, build ≈ 8.3, whole `check` **11.39 s** (F§4) |
| 782 | 66-line harness | ✓ | `wc -l tests/support/property.ts` → 66 |
| 801 | 17.7 s spring off by 0.0066 | ✓ (historical) | commit `394eae0f` body (F§6.3, F§11) |
| 828–836 | bench medians 0.4 / 0.06 / 2.3 / 5 ms / 4 µs | ⚠ ✎ | today, idle, three runs: **0.144 ms / 0.024 ms / 0.95 ms / 1.76 ms / 1.93 µs**; under load 0.58 / 0.09 / 3.4 / 5.5 / 6.1 (F§9). The old values match neither; replace and state the environment |
| 835 | "≈ 2,600 lines" parsed | ✎ | bench label says **2,718 lines** (F§9) |
| 839 | lexer 42 ms → 5 ms | ✓ (historical) | commit `a0ad22fe` body (F§6.4) |
| 845 | axe-core 4.11, 14 routes × 2 themes, 0 violations | ✎ | today: **15 routes** × 2 themes = 30 runs, 0 violations (F§9) |
| 858–864 | budgets table | mixed | LCP ⚠✓; CLS ✓; "Long animation frames on load 0" ⚠ ✎ (run 1 had one 92 ms frame on a cold profile, runs 2–3 had 0); p99 ⚠ ✎ 16.8; GPU ⚠ ✎ 3.2–4.2; page JS 5.5 kB ✓ (5.52 kB); field code ≈ 11 kB ✓ (11.0 kB gz, F§6.1) |
| 865 | Lighthouse "100 in every category" target, measured "—" | ? | never measured. Keep only as a roadmap item (Lighthouse budgets in CI), not as a budget row |
| 869–928 | codebase line counts (styles 3864, components 2524, field 1880, app 1727, lib 1563, tests 831 …) | ✓ | equal to `wc -l` today (F§8). ✎ the method and the code / comment / blank split were not stated; the new README adds them |
| 875–905 | sankey of lines by area | ✓ values; ✎ it shows the same area totals as the codebase table, so it repeats it. The new sankey shows language → area code lines (different information) |
| 991 | "© 2025 Hwan" | ✓ | `LICENSE` (F§1). Owner to confirm the display name (F§15 Q2) |

## 2. Badges (lines 16–28)

| Line | Badge | Verdict |
|---:|---|---|
| 16 | Next.js 15.5 | ✓ (15.5.31) |
| 17 | React 19.1 | ✓ (19.1.10) |
| 18 | TypeScript strict | ✓ (`tsconfig.json`) |
| 19–20 | WebGPU compute / WebGL2 fallback | ✓ |
| 22 | `tests-55_passing`, static | ✎ a static "passing" badge can lie the moment a test fails. Replace with the **live CI badge** `https://github.com/667700996/Mk.02-React-WebStudio/actions/workflows/ci.yml/badge.svg`, and keep the count as a plain number |
| 23 | property runs 1000 in CI | ✓ (`ci.yml`) |
| 24 | axe 0 violations | ✓ value; ⚠ it is a local audit, not CI (axe is not in CI). The badge must not imply automation |
| 25 | UI & animation libraries 0 | ✓ |
| 26 | home page JS 5.5 kB | ✓ |
| 27 | license MIT | ✓ |
| — | **missing**: CI status | ✎ add (the workflow exists and is enabled) |

## 3. Links

Automated check (script in the audit session): 67 links = 25 anchors + 29 relative paths + 13 external.

* **Anchors: 25/25 resolve** under GitHub's slug rules (lower-case, punctuation removed, spaces → `-`; the leading `✦`/`◆` produce the leading `-`).
* **Relative files: 29/29 exist.**
* **External: 13.** 11 are shields.io badges, plus `https://nextjs.org` and `https://react.dev`.
* **GitHub owner check:** the old README contains **no** `github.com` URL at all, so there are no wrong owners (`299-792-458`) and no old repo names. It also means there is no link to the repo, its Actions or its issues. ✎ The new README adds them, all under `667700996/Mk.02-React-WebStudio`.

## 4. Commands

| Line | Command | Verdict |
|---:|---|---|
| 189–191 | `npm install`, `npm run dev` → `http://localhost:3000` | ✓ (Next default port) |
| 196–198 | `npm test`, `npm run bench`, `npm run check` | ✓ all run green today (F§4) |
| 206 | `/?field=webgl2` · `?field=main` · `?field=webgl2,main` | ✓; ✎ `?field=webgpu` also exists and was omitted |
| 815–816 | `PROPERTY_SEED=24301 npm test`, `PROPERTY_RUNS=5000 npm test` | ✓ (24301 = default seed `0x5eed`) |
| — | **missing**: `npm run build`, `npm start`, `npm run lint`, `npm run typecheck`, Node version guidance, `npm ci` | ✎ add |

## 5. Diagrams (23 blocks)

| Line | Type | Notes |
|---:|---|---|
| 100 | mindmap | ok |
| 138 | flowchart TB (architecture) | ok; dark-only palette |
| 226 | sequenceDiagram (boot) | ok |
| 270 | flowchart TD (backend choice) | ok |
| 301 | flowchart LR (frame anatomy) | ok |
| 339 | block-beta (uniform bytes) | beta. A **packet** diagram is the native form for a byte layout |
| 367 | classDiagram | ok |
| 428, 468 | stateDiagram-v2 ×2 (loop, governor) | ok |
| 499 | xychart-beta (governor run) | beta |
| 518 | flowchart TB (spring regimes) | ok |
| 538 | xychart-beta (spring curves) | beta |
| 565, 598, 630 | flowchart LR ×3 (literate, lexer, vitals) | three LR flowcharts in a row; heavy for one type |
| 685 | quadrantChart | ok |
| 714 | erDiagram | ok |
| 767 | gantt | ✎ stale times |
| 786 | flowchart TB (property loop) | ok |
| 805 | pie | ok |
| 875 | sankey-beta | ✎ stale counts; beta |
| 934 | timeline | ok |
| 954 | gitGraph | ✎ **inaccurate**: it draws a `redesign/systematic-minimal` branch and a merge, but `main` is linear with **0 merge commits** (F§1). The timeline already carries the same milestones, so the gitGraph is also a duplicate |

**Rendering on GitHub.** I loaded the live repository page on 2026-12-21: all 23 blocks render as SVG in GitHub's viewscreen iframe (`aria-roledescription` set, no error text).

**Light/dark.** Every block uses one dark `themeVariables` palette (`primaryColor #161618`, text `#f2f2f0`). On GitHub's light theme the nodes stay dark: readable, but a heavy black block on a white page. ✎ The new README needs a palette that holds on both `#ffffff` and `#0d1117`.

**Duplication.** The flowchart at line 138 and the sequence diagram at line 226 overlap on main/worker/GPU roles, and the gitGraph duplicates the timeline. ✎ Remove the duplication.

**Types unused so far**: packet, architecture, requirement, kanban, treemap, journey, radar, C4. Their GitHub support was checked in this audit session by rendering samples through GitHub's own viewscreen renderer, client-side:
* journey, packet, architecture, kanban, radar, treemap and C4 all render.
* requirementDiagram failed only because the sample was malformed (mmdc rejected it too).

## 6. Stale or missing information

**Stale**
* Bench values, check timings, the axe route count, p99 and GPU time (§1). The line counts are still exact.
* `docs/next-steps.md` is not linked. Several of its "next steps" are already shipped (F§13).

**Missing**
* Live CI badge; any GitHub link.
* Real screenshots (the only image is the OG raster, line 3).
* A demo animation; a gallery.
* A Node version statement next to install.
* Environment and keyboard reference completeness (`?field=webgpu`, menu keys, Esc).
* The contact API's 501 behaviour; that analytics is a stub.
* That the build fetches fonts from Google, and that it fails without them (the CI failure on `b489d753`, F§1).
* Roadmap, FAQ / troubleshooting, glossary, design decisions, lineage with footnotes, the Mk series.
* A table mapping design decisions to the tests that guard them.

**Wording**
* Line 10 is a tagline set as an `<h3>`. Acceptable, but the new first paragraph must state what, who and why in plain sentences.

## 7. Items for the owner (no evidence in the repo)
1. Lighthouse scores: never measured. Kept out of the README except as a roadmap item.
2. Site URL `https://commonline.studio`: live or not (F§15 Q1).
3. Footer name "Hwan" (F§15 Q2).
4. Social accounts in `siteConfig.ts` (F§15 Q3).
