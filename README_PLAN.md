# README plan: Mk.02 React WebStudio

Inputs: [`README_FACTS.md`](README_FACTS.md) (what is true) and [`README_AUDIT.md`](README_AUDIT.md) (what the old README got wrong or left out).

## 1. Readers and their journeys

| Reader | Arrives wanting | Path through the README | Leaves with |
|---|---|---|---|
| **A · Visitor / client** (a recruiter, a studio lead, a prospective client) | "Is this person good?", answered in under a minute | banner → first paragraph → demo → gallery → at a glance | screenshots, the four real metrics, a link to the case studies |
| **B · Engineer** (a reviewer or peer reading code) | "Is the engineering real?" | at a glance → architecture → deep dives (math, diagram, source links) → quality → performance | file and line links, tests that guard each claim, numbers with their environment |
| **C · Contributor / owner** (running it locally) | "How do I run, check, change it?" | quick start → installation → usage → configuration → development → troubleshooting | commands that work, the Node version, what CI runs, known failure modes |

## 2. First screen (above the fold, ≈ 900 px)

1. Banner: `<picture>` with `docs/media/hero-dark.svg` / `hero-light.svg` (1280×420, text outlined as paths, CSS flow animation, still under reduced motion).
2. One-line subtitle: *what it is*.
3. Badges, one row only, all true: **CI (live)**, Next.js 15.5, React 19.1, TypeScript strict, WebGPU + WebGL2, MIT.
4. Metrics row (6): 65,536 particles · 4 rendering paths · 55 tests · 0 axe violations / 30 runs · 5.5 kB home JS · 8 runtime deps.
5. Quick links: Demo · Gallery · Quick start · Architecture · Deep dives · Performance · Mk series.

## 3. Visual identity

Taken from the site's own tokens (`src/styles/_tokens.scss`), so the README and the site read as one system.

| Role | Light | Dark | Use |
|---|---|---|---|
| Background | `#fafaf9` | `#0b0b0c` | banners, dividers |
| Ink | `#111112` | `#f2f2f0` | wordmark, node text |
| Mute | `#66666c` | `#8b8b92` | kickers, captions |
| Rule | `#dcdcd8` | `#2a2a2f` | hairlines |
| **Signal** | `#ff4f00` | `#ff5d1a` | the single accent: the full stop, the pointer, one node per diagram |

**Mermaid palette (one set for both GitHub themes)**: GitHub renders a diagram with the same colours on `#ffffff` and `#0d1117`, so the palette is chosen to hold on both (contrast computed with the WCAG formula):

| Token | Hex | On `#ffffff` | On `#0d1117` | Used for |
|---|---|---:|---:|---|
| node fill | `#f4f4f2` | (1.10, bordered) | 17.2 | every node |
| node text | `#111112` | (inside fill) 17.1 | | text inside nodes |
| border / line | `#8b8b92` | 3.4 | 5.6 | edges, borders (≥ 3:1 non-text) |
| free text | `#78787e` | 4.4 | 4.3 | axis labels, titles (best balance point; no single grey reaches 4.5 on both) |
| signal fill | `#ff5d1a` | 3.1 | 6.2 | the one highlighted node; ink text on it = 6.1 |
| signal soft | `#ffe3d6` | | | secondary highlight; ink text on it = 15.5 |

Rule: text lives **inside** nodes wherever possible, as ink on a light fill (≥ 6:1 on either page). Free-floating text is limited to axes and titles.

## 4. Section symbol system

One family, used consistently:
* `◆` numbered deep dives (`◆ 1 · …`).
* `✦` every other top-level section.
* `↑` back-to-top links.

No emoji in headings, because emoji change GitHub's anchor slugs unpredictably and render inconsistently.

## 5. Table of contents and planned visuals

Diagrams are listed with their type. Nothing is drawn twice.

| # | Section | Visuals |
|---|---|---|
| 0 | Banner, badges, metrics, quick links | `hero-*.svg` |
| 1 | ✦ Demo | `field-demo-*.webp` (real screencast, 9 s, 20 fps) |
| 2 | ✦ Gallery | 2-column table of 12 real screenshots (`<picture>` light/dark), captions |
| 3 | ✦ At a glance | **mindmap** (systems → modules) + table |
| 4 | ✦ Why | prose + comparison table (claim → where it is proven) |
| 5 | ✦ Quick start | code blocks |
| 6 | ✦ Installation | `<details>`: Node 22.18, npm ci, network note for fonts |
| 7 | ✦ Usage | keyboard table, `?field=` table, HUD screenshot |
| 8 | ✦ Architecture | **architecture-beta** (runtime topology) + **sequenceDiagram** (boot handshake) |
| 9 | ◆ 1 Particle field | **flowchart** (backend choice), **block-beta** (frame anatomy per backend), **packet-beta** (`Simulation` bytes), **classDiagram** (renderer contract), **stateDiagram-v2** (loop lifecycle), math |
| 10 | ◆ 2 Governor | **stateDiagram-v2** (tiers), **xychart-beta** (simulated minute), math-free table of constants |
| 11 | ◆ 3 Springs | math (three regimes), **xychart-beta** (curves), **quadrantChart** (ζ vs settling, the three tokens) |
| 12 | ◆ 4 Literate source | **flowchart** (lexer states) |
| 13 | ◆ 5 Instruments | **flowchart** (browser signals → stores → HUD) |
| 14 | ✦ Data model | **erDiagram** |
| 15 | ✦ Reference | configuration, CLI, keys, env vars, API |
| 16 | ✦ Performance | tables + **xychart-beta** bar (GPU time on four paths) |
| 17 | ✦ Quality | **requirementDiagram** (decisions → tests), **gantt** (check pipeline), **flowchart** (property loop), **pie** (tests per suite), decision → test table |
| 18 | ✦ Accessibility | list + axe table |
| 19 | ✦ Design decisions | table (decision, alternative, why) |
| 20 | ✦ Lineage | footnotes |
| 21 | ✦ Codebase | **sankey-beta** (language → area), **treemap-beta** (field module files), table with code/comment/blank |
| 22 | ✦ Development | scripts, CI, conventions |
| 23 | ✦ History | **timeline** |
| 24 | ✦ Roadmap | **kanban** (only unimplemented items, from `docs/next-steps.md`) |
| 25 | ✦ FAQ & troubleshooting | `<details>` |
| 26 | ✦ Glossary | table |
| 27 | ✦ The Mk series | 3 cards |
| 28 | ✦ License & credits; footer | divider, back to top |

**Type budget:** 18 Mermaid types in 24 diagrams.
* Skipped: `journey` (its 1–5 scores would be invented), `gitGraph` (history is linear with no merges; the timeline already says it), `radar` (no honest common scale across metrics), `C4` (architecture-beta covers it).
* Beta / new types (architecture, block, packet, xychart, sankey, treemap, kanban) get light and dark SVG fallbacks in `<details>`, exported with mmdc, in `docs/media/diagrams/`.

## 6. The Mk series

Same block in all three repositories: a 3-column table of cards, the current repository marked **"You are here"**. One-liners are quoted from each repository's own README:

| Card | One-liner (source) |
|---|---|
| Mk.01 · SvelteKit WebStudio | "A design engineering portfolio in which every interactive piece runs on an engine written for it." (`Mk.01-SvelteKit-WebStudio/README.md`) |
| Mk.02 · React WebStudio | this README's subtitle |
| Mk.03 · Rust SystemMonitor | "A real-time system observatory for the terminal, with a memory." (`Mk.03-Rust-SystemMonitor/README.md`, product name *omni*) |

Identity: Mk.02 is the **React / WebGPU** entry of the series. The series section explains only what each one is; it makes no comparison claims.

## 7. docs/

* The README stays the main stage.
* `docs/field-uniforms.md`: the full byte-level reference for the three uniform blocks and the particle record. It is too detailed for the README, which keeps the packet diagram of `Simulation` and links here.
* `docs/next-steps.md` is not rewritten (owner's document). The README roadmap supersedes it, and the final report lists it as stale.

## 8. Changes after review

Review round 1 found that the requirement diagram repeated the decision → test table, and the quadrant chart repeated the spring token table. Both were removed, because the rule against duplicated information outranks type variety. After round 1, the README had 22 diagrams of 16 types.

Later rounds removed five more diagrams, for the same reason or because they were unreadable on GitHub:

* the sankey (its links vanish in dark mode);
* the governor tier state diagram (it repeated the tier table);
* the architecture-beta diagram (it repeated the owner table and used off-brand default icons);
* the timeline (lost in dark mode; it became a dated table of commit links);
* the mindmap (it repeated the At-a-glance table; its leaves became a "Built from" column).

Round 7 also replaced the pie with one sentence, because its largest slice was a catch-all and the sentence carried the same data.

The shipped README has **16 diagrams of 11 types**: sequence, flowchart (×4), block, packet, class, state, xychart (×3), er, gantt, treemap and kanban. Its mmdc and GitHub-viewer validation is recorded in `README_REVIEW.md`.
