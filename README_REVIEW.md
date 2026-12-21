# README review log

Each round was run by an independent reviewer: a separate agent that had not seen how the README was written. It was given the README, the rendered light and dark previews and the repository, and asked to check claims against the code, score 12 criteria from 1 to 10, and list problems. The author then fixed what the reviewer found and sent the next version to a fresh reviewer.

Targets: every criterion ≥ 9, average ≥ 9.5.

Criteria:

1. Factual accuracy
2. Verifiability and source links
3. First-screen clarity
4. Information architecture and navigation
5. Visual design and brand consistency
6. Mermaid diagram craft
7. Light/dark parity
8. Accessibility of the README itself
9. Concision and tone
10. Developer onboarding
11. GitHub rendering compatibility
12. Maintainability

## Round 1: draft of 1,502 lines, 24 diagrams

The reviewer checked 32 claims against the source: 25 held and 7 failed.

| # | Criterion | Score |
| --: | :-- | --: |
| 1 | Factual accuracy | 8 |
| 2 | Verifiability | 8 |
| 3 | First screen | 7 |
| 4 | Information architecture | 7 |
| 5 | Visual design | 7 |
| 6 | Mermaid craft | 5 |
| 7 | Light/dark parity | 6 |
| 8 | Accessibility | 6 |
| 9 | Concision and tone | 6 |
| 10 | Onboarding | 8 |
| 11 | GitHub rendering | 6 |
| 12 | Maintainability | 4 |
| | **Average** | **6.5** |

### Findings and what was done

| Finding | Fix |
| :-- | :-- |
| GPU time "3.2–3.8 ms" contradicted the HUD table (4.06, 4.19 ms) | Changed to 3.2–4.2 ms everywhere, and "near a quarter" of the budget |
| "185 commits" and "117 files, 12,751 lines" were already stale | Pinned to commit `19121afd`: 187 commits; 116 files and 12,725 lines (source only, `docs/` excluded, recomputed) |
| Contact `reason` described as required | Now "optional; if given, one of …" (`contact.ts:33`) |
| `PROPERTY_RUNS` default of 200 was misleading | Now explains per-property counts (40–400) and that the variable overrides them all |
| Governor chart "exactly as in `simulate()`" | Now says it uses a fresh `mulberry32(7)`, and why the test file's own probes fall about a second later |
| "Checked on every route" overstated the axe audit | Now "one route of every page template", with the procedure in `docs/measurements.md` |
| Audit and HUD procedures not reproducible from the repo | Added `docs/measurements.md` with the audit script and the HUD procedure |
| Three github.com links outside the owner's account | Replaced with npm and project pages |
| Requirement diagram duplicated the decision table; quadrant chart duplicated the spring table | Both removed (24 → 22 diagrams) |
| Packet diagram repeated `vec4f` fields over 4 rows | Redrawn in byte units, 16 bytes a row, one row per `vec4f` slot |
| Architecture diagram too small to read | Re-laid out in two rows, five services, legible at README width |
| Instruments flowchart very tall and mostly empty | Six browser signals merged into two nodes |
| Edge-label boxes turned white in dark mode | `edgeLabelBackground: transparent` |
| Spring curves distinguished by colour alone | Lead sentence names each curve by its shape |
| No text alternatives for diagrams | `accTitle` and `accDescr` on all 17 diagrams whose type supports them; descriptive alt text on all 9 static fallbacks |
| Gantt disagreed with the script table (build 8.3 vs 8.9 s) | Explained: 8.3 s inside `check`, 8.9 s alone; labels shortened |
| Intro was not one ≤ 3-sentence what/who/why paragraph | Rewritten as one three-sentence paragraph; repeated tagline removed from the Mk card |
| Link to `#contact-api` landed inside a closed `<details>` | Anchor moved before the `<details>` |
| About 30 line-range links would drift | All 38 pinned to commit `19121afd` permalinks; a note in Development says so |
| "Shaders almost as large again" (448 vs 765 lines) | "Shaders add 448 lines more" |
| Posts live in `content/posts/`; date is a string; `featured` was missing | Data model corrected |
| Persistence example used 0.99 | Now the real per-frame factor, $`0.1^{1/60}\approx 0.962`$ |
| Two diagrams clipped in the preview | Caused by the preview harness's fixed 900 px frame, not by GitHub; the harness now captures the SVG element itself |
| Fallback SVGs untracked | Not fixable here, because this task does not commit. Listed for the owner in the final report |
| Pie chart for 10 categories | Kept: the legend carries names and counts (`showData`), so meaning does not depend on colour |

## Round 2: 1,423 lines, 22 diagrams (fresh reviewer)

The reviewer checked 41 claims: 33 held, 6 failed, 1 was partly true and 1 was not checked.

| # | Criterion | Score |
| --: | :-- | --: |
| 1 | Factual accuracy | 8 |
| 2 | Verifiability | 9 |
| 3 | First screen | 8 |
| 4 | Information architecture | 7 |
| 5 | Visual design | 6 |
| 6 | Mermaid craft | 5 |
| 7 | Light/dark parity | 4 |
| 8 | Accessibility | 6 |
| 9 | Concision and tone | 6 |
| 10 | Onboarding | 8 |
| 11 | GitHub rendering | 6 |
| 12 | Maintainability | 5 |
| | **Average** | **6.5** |

Fixed after round 2:

* **Edge labels.** GitHub ignored the transparent chip, so labels now sit on a peach chip that reads in both themes.
* **Sankey.** Removed: it duplicated the area table and vanished in dark mode.
* **Property-test replay.** The instructions now say a replay needs both the seed and the run count.
* **Reduced motion.** The claim is narrowed: two button transforms are not gated, and this is reported as a code issue.
* **Spring "Used for" column.** Corrected from grep.
* **Instruments node.** Now `largest-contentful-paint`, with navigation timing as its own node.
* **"Never sniffing".** Reworded.
* **FAQ wording on the HUD.** Corrected.
* **Tier diagram.** Its labels overlapped, so it is now a table.
* **Loop state diagram.** Switched to TB.
* **Architecture diagram.** Laid out as one row.
* **Treemap.** The wiring files are merged into one leaf.
* **Timeline.** Cut down to named commits only.
* **Gantt.** It is now the only place that gives timings; the duplicated column was removed from the scripts table.
* **Repeated figures.** The At-a-glance and Why tables no longer repeat the tiles' numbers.
* **Node version.** Now 22.18+ or 23.6+.
* **Front matter and ER.** Corrected `id` and `featured`, the excerpt rule, and "expected" in place of "required".
* **Four-path runs.** Labelled as separate runs.
* **`docs/measurements.md`.** Now says `n/a` and 16 s.

Validation of this version:

* mmdc 11.17.1 renders 20 blocks × 2 backgrounds with 0 errors.
* GitHub's Mermaid viewer renders 20 × light/dark with 0 errors.
* markdownlint reports 0 issues.
* 281 links were checked, 0 broken.

## Round 3: 1,382 lines, 20 diagrams (fresh reviewer)

Before this round, the ER relationship labels and the Gantt font were adjusted. The reviewer checked 47 claims; 4 failed.

| # | Criterion | Score |
| --: | :-- | --: |
| 1 | Factual accuracy | 8 |
| 2 | Verifiability | 9 |
| 3 | First screen | 8 |
| 4 | Information architecture | 7 |
| 5 | Visual design | 8 |
| 6 | Mermaid craft | 7 |
| 7 | Light/dark parity | 7 |
| 8 | Accessibility | 7 |
| 9 | Concision and tone | 6 |
| 10 | Onboarding | 8 |
| 11 | GitHub rendering | 8 |
| 12 | Maintainability | 6 |
| | **Average** | **7.4** |

Fixed after round 3:

* **Reduced-motion claim.** It now lists every ungated micro-transition: button press, icon and arrow nudges, work-card zoom and navigation icons.
* **Batch count.** Now "30–40 batches" (`bench.ts`).
* **Settling criterion.** Now written in displacement, $`\lvert x\rvert\lt 10^{-3}`$.
* **Label contrast.** Edge and transition label text is now `#111112` on the peach chip. It was 3.6:1 and is now readable in both themes.
* **Timeline.** Replaced by a dated table with a link to each commit. It was lost in dark mode, and the table is more verifiable.
* **Architecture-beta diagram.** Removed: it repeated the owner table and used off-brand default icons.
* **Treemap.** The wiring files are now one labelled leaf.
* **Packet diagram.** Byte offsets are written in the labels, so they read in dark mode.
* **"Every page template".** Now says the 404 page was not audited.
* **Buffer size.** Adds "1 MiB (2 MiB on WebGL2)".
* **Probe gaps.** "Never shrink" replaces "grow".
* **The 65,536-particle claim.** Points to Performance, not to a unit test.
* **Repetition.** The Node requirement, the font failure and the load caveat are each stated once and linked from the other places.
* **Nits.**
  * Vieta anchor is now 86–89.
  * p10 is taken over the last 240 intervals.
  * Test names are given in full.
  * The `init` message now lists its fields.
  * The excerpt rule is stated exactly.
  * The ER key is no longer repeated.
  * Wording: "tracked text files except `docs/`" and "the decisions most likely to regress".

Validation of this version:

* mmdc 11.17.1 renders 18 blocks × 2 backgrounds with 0 errors.
* GitHub's Mermaid viewer renders 18 × light/dark with 0 errors.
* markdownlint reports 0 issues.
* 292 links were checked, 0 broken.

Left as they are, with reasons:

* **Footnotes after the footer.** GitHub always puts footnotes at the end.
* **Node fills the same in both themes.** GitHub's Mermaid ignores per-theme init.
* **Grey ER label chips in dark.** GitHub's dark CSS draws them.
* **Mindmap next to the At-a-glance table.** The mindmap shows each system's parts, the table shows where it lives and how it is tested, so only the names overlap.
* **Accent `#ff4f00` (hero, tiles) and `#ff5d1a` (diagrams).** They are the site's own light and dark accents (`_tokens.scss:37,55`).

## Round 4: 1,343 lines, 18 diagrams (fresh reviewer)

The reviewer checked 41 claims, found 2 false and 6 incomplete, and re-ran `npm run bench`; the results were within 3 %.

| # | Criterion | Score |
| --: | :-- | --: |
| 1 | Factual accuracy | 9 |
| 2 | Verifiability | 9 |
| 3 | First screen | 8 |
| 4 | Information architecture | 8 |
| 5 | Visual design | 9 |
| 6 | Mermaid craft | 7 |
| 7 | Light/dark parity | 8 |
| 8 | Accessibility | 8 |
| 9 | Concision and tone | 7 |
| 10 | Onboarding | 8 |
| 11 | GitHub rendering | 9 |
| 12 | Maintainability | 7 |
| | **Average** | **8.1** |

Fixed after round 4:

* **"Open the site".** No deployed URL is given, so the demo note now says "run it locally (Quick start)".
* **"Four-path table".** Now reads "four-path chart under Performance".
* **useSyncExternalStore.** The README now says a new value re-renders only the components that read it. It used to say "never causes a render of its own".
* **The 58 count.** Now called "58 static outputs, by Next's count", with what they are; `/api/contact` is dynamic.
* **Replay caveat.** The governor spike property shares the file's jitter generator, so it replays only in file order.
* **State diagram labels.** Now "tab hidden" and "tab shown".
* **Gantt.** Durations are in the bar labels. The short tests bar reads "0.5 s", because GitHub's dark CSS hides labels drawn outside a bar.
* **Sequence diagram.** `autonumber` dropped and the self-messages shortened.
* **Instruments flowchart.** The UI-state store `overlays.ts` was dropped, so three edges reach the HUD, not four.
* **Four-path chart.** Values are in the axis labels.
* **Duplication.**
  * Mindmap removed: its parts became the "Built from" column.
  * Deep dives no longer repeat test counts from the pie.
  * The governor chart title no longer repeats the probe times.
* **Heading glyphs (✦ ◆) removed.** Screen readers read them aloud, and they gave every anchor a leading "-". All in-page links and the two docs back-links were updated.
* **Icon column removed.** GitHub shrank the 24 px icons to dots, so the five unused icon files were deleted.
* **Maintainability.** New `docs/scripts/readme-data.ts` regenerates the governor and spring chart arrays from the real modules. Its output matches all four arrays in the README exactly. `tsc --noEmit` and ESLint still pass with it in the tree.
* **Nits.**
  * Codebase scope wording.
  * Reduced-motion list adds the easing-run dot and the scroll-progress bar.
  * The reduced-motion still is "180 steps simulated at once".
  * Glossary p10/p90.
  * ER `Block[] prose`.
  * Fallback durations 480/760/1,000 ms.
  * "In the worker path".
  * Roadmap footnote reworded, with a new card for reduced-motion gating.
  * "Testimonials section, with media".
  * HUD unit formatting.

Validation of this version:

* mmdc 11.17.1 renders 17 blocks × 2 backgrounds with 0 errors.
* GitHub's Mermaid viewer renders 17 × light/dark with 0 errors.
* The 7 diagrams that have fallbacks had them regenerated (14 SVGs).
* markdownlint reports 0 issues.
* 297 links were checked, 0 broken, including the docs' back-links to README anchors.

Left as they are:

* **Root README_* files.** The task asked for these deliverables; the owner decides whether to keep them.
* **Gallery crop.** The colophon screenshot is cut at a heading; re-taking it needs a fresh capture.
* **"Back to top" links.** Kept, because they are short.

## Round 5: 1,309 lines, 17 diagrams (fresh reviewer)

The reviewer checked 34 claims: 28 exact, 5 incomplete and 1 slightly wrong. No figure was invented. Both the generator output and the chart arrays matched exactly.

| # | Criterion | Score |
| --: | :-- | --: |
| 1 | Factual accuracy | 8 |
| 2 | Verifiability | 9 |
| 3 | First screen | 9 |
| 4 | Information architecture | 8 |
| 5 | Visual design | 8 |
| 6 | Mermaid craft | 8 |
| 7 | Light/dark parity | 8 |
| 8 | Accessibility | 8 |
| 9 | Concision and tone | 7 |
| 10 | Onboarding | 9 |
| 11 | GitHub rendering | 9 |
| 12 | Maintainability | 7 |
| | **Average** | **8.17** |

Fixed after round 5:

* **Reduced motion.** The list is now introduced with "among them" and adds the colophon's spring-run dot (a full 1 s spring).
* **Loop state diagram.** "Off screen or tab hidden" and "in view again" match `Field.tsx:183`. The diagram is now "exercised by" the tests, not "each edge pinned"; Running → Still has no dedicated test.
* **Governor gaps.** "Never shrink (each at least 95 % of the last)" in the bullet and the accDescr.
* **Roadmap footnote.** Now "a selection from `docs/next-steps.md`, which also lists larger ideas not shown here".
* **History.** "187 commits … the milestones come from the 15 that have a message".
* **Bench agreement.** "Within 5 %", per the three recorded runs.
* **Pie.** The six small suites are one slice, named in a sentence below; 5 distinct colours instead of 10 near-greys.
* **Packet.** `showBits: false`; offsets live in the labels, so nothing vanishes in dark mode.
* **Spring chart.** The gentle line is now `#c2410c` (rust), so the three lines differ in lightness in both themes.
* **Treemap.**
  * Lighter root (`#ffc9b0`).
  * Larger label and value fonts.
  * The wiring leaf is renamed "wiring", so its label scales up.
* **Gantt.** `tickInterval 2second`.
* **Sequence diagram.** Self-messages became notes, so they no longer cross the lifeline.
* **Nits.**
  * The 58-output breakdown names the 404 page.
  * "Subscribing components and their children".
  * Header cells "Metric" and "Item".
  * The four-path y-axis explains its 8.4 ms top.
* **`docs/measurements.md`.** Now says the 404 page has its own template and was not audited, matching the README.

Validation of this version:

* mmdc 11.17.1 renders 17 × 2 with 0 errors.
* GitHub's viewer renders 17 × light/dark with 0 errors.
* The 7 fallback pairs were regenerated.
* markdownlint reports 0 issues.
* 292 links, 0 broken.

## Round 6: 1,307 lines, 17 diagrams (fresh reviewer)

The reviewer checked 44 claims: 42 exact, 1 partly wrong (the 58 breakdown) and 1 unverifiable detail. They ran `npm test`, `npm run bench` and the generator; the bench results were within 5 %, and the generator output matched byte for byte.

| # | Criterion | Score |
| --: | :-- | --: |
| 1 | Factual accuracy | 9 |
| 2 | Verifiability | 9 |
| 3 | First screen | 8 |
| 4 | Information architecture | 8 |
| 5 | Visual design | 9 |
| 6 | Mermaid craft | 8 |
| 7 | Light/dark parity | 9 |
| 8 | Accessibility | 8 |
| 9 | Concision and tone | 7 |
| 10 | Onboarding | 9 |
| 11 | GitHub rendering | 9 |
| 12 | Maintainability | 8 |
| | **Average** | **8.42** |

Fixed after round 6:

* **Spring chart.** The gentle line is now blue-grey `#6b8cae`, distinct in hue and lightness from grey and orange in both themes.
* **JS tile.** It now shows the 116 kB first-load figure, not the flattering 5.5 kB route figure, with alt text giving both.
* **Route count.**
  * The README now gives the prerender manifest's 55 routes: 29 pages, 21 social cards, 404, feed, sitemap, robots and favicon.
  * Next's progress counter (58) is named as what it is.
  * `docs/measurements.md` matches.
* **Sequence diagram.** Adds the `tier · reason` message, so it now shows every `protocol.ts` message type.
* **First screen.** The three-sentence what/who/why paragraph now sits directly under the tagline, above the badges and tiles.
* **Governor rows.** Cooldown, backoff and pause now link `governor.ts:67`, `:68-69` and `:55`.
* **Design decisions.** Three rows that repeated the deep dives were removed.
* **Maintainability.** The Development section lists which numbers to re-check by hand and with which command. The generator command carries the warning flag the npm scripts use.
* **Nits.**
  * The Still → Still self-loop is folded into its edge label.
  * The gantt step "tsc" is now "typecheck" (it runs `next typegen && tsc`).
  * "Flagged its contrast" (the commit's wording).
  * "2,703 lines by `wc -l`".
  * The GPU row has its "never touches" cell.
  * Sequence label "no GPU context in the worker".

Validation of this version:

* mmdc renders 17 × 2 with 0 errors.
* GitHub's viewer renders 17 × light/dark with 0 errors.
* The 7 fallback pairs were regenerated.
* markdownlint reports 0 issues.
* 295 links, 0 broken.

## Round 7: 1,306 lines, 17 diagrams (fresh reviewer)

The reviewer checked 40 claims: 39 hold, and 1 alt-text breakdown did not add up. They re-ran `npm test`, `npm run bench`, the generator and a spring-metrics script, and recounted the codebase.

| # | Criterion | Score |
| --: | :-- | --: |
| 1 | Factual accuracy | 8 |
| 2 | Verifiability | 9 |
| 3 | First screen | 9 |
| 4 | Information architecture | 8 |
| 5 | Visual design | 8 |
| 6 | Mermaid craft | 8 |
| 7 | Light/dark parity | 8 |
| 8 | Accessibility | 8 |
| 9 | Concision and tone | 7 |
| 10 | Onboarding | 9 |
| 11 | GitHub rendering | 9 |
| 12 | Maintainability | 7 |
| | **Average** | **8.17** |

Fixed after round 7:

* **Gantt.**
  * It used to draw an 8.28 s build derived by subtraction. It now shows each step as timed on its own: 1.56 / 1.08 / 0.47 / 8.89 s, 12.0 s in sequence.
  * The 11.39 s `npm run check` total is stated separately.
  * The "faster inside check" claim, which was only an inference, was removed.
* **JS tile alt text.** "Next's figure, including 103 kB shared".
* **Bench figures stated once.** The governor and spring deep dives link to the Hot paths table instead of repeating rounded medians.
* **Spring chart.**
  * Gentle is now a saturated blue `#3d7be0`, clearly different in hue from the grey and the orange.
  * The title maps the colours to the names.
* **Accent.** All diagrams use the site's light accent `#ff4f00`, matching the hero, tiles and divider.
* **Pie replaced by one sentence.**
* **`docs/field-uniforms.md` intro.** "Every block, that one included".
* **Replay wording.** "The same seed and at least n runs", in the prose, the command comment and the flowchart edge.
* **Nits.**
  * "About a fifth" of the budget.
  * A link to the failed CI run.
  * Block diagram row: "a queue write, then one command buffer".
  * Duplicate tier sentence removed.
  * YAML comment shortened, with the excerpt rule as linked prose below it.
  * `[*] --> Paused` inside Ready.
  * Link texts name files.
  * ER accDescr says "selected fields".
  * The motion bullet is split into gated and not-yet-gated parts.

Validation of the final version:

* mmdc 11.17.1 renders 16 blocks × 2 backgrounds with 0 errors.
* GitHub's Mermaid viewer renders 16 × light/dark with 0 errors.
* The 7 fallback pairs were regenerated.
* markdownlint 0.42.2 reports 0 issues.
* 299 links were checked, 0 broken.
* `tsc --noEmit` and ESLint pass with `docs/scripts/` in the tree.

## Status

Seven independent rounds were run, each by a reviewer who had not seen the earlier rounds:

| Round | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
| :-- | --: | --: | --: | --: | --: | --: | --: |
| Average | 6.5 | 6.5 | 7.4 | 8.1 | 8.17 | 8.42 | 8.17 |

The targets, every criterion ≥ 9 and an average ≥ 9.5, were **not met**. Each fresh reviewer found a new set of mostly small defects, and fixing them raised accuracy but not the average past about 8.4.

Concision (7) and maintainability (7–8) stayed the lowest scores. The structural reasons are:

* the README documents five engines in depth;
* its numbers are hand-copied from measurements;
* the rules forbid code changes that would let more of them be generated.

The round-7 fixes have not been re-scored.
