# Commonline Studio

Portfolio site for an independent design engineering practice. Built with Next.js 15 (App Router), React 19, and SCSS — no UI framework, no animation library.

## Principles

- **One system.** A single token set (`src/styles/_tokens.scss`): one neutral scale, one signal colour, an 8-pt rhythm, a 12-column grid, two easing curves. Every page — home, case studies, writing, legal — is composed from the same primitives.
- **Server first.** Pages are Server Components. Interactivity lives in small client islands (navigation, command menu, theme switch, artworks, contact form).
- **Motion with a budget.** Artwork loops run on `requestAnimationFrame` only while on screen, write directly to the DOM (no React re-renders per frame), and stop under `prefers-reduced-motion`. Scroll progress uses CSS scroll timelines — zero JavaScript.
- **Progressive by default.** Without JavaScript, nothing is hidden; reveal choreography only applies once the document is marked `.js`.

## Notable pieces

| Area | Where | Notes |
| --- | --- | --- |
| Command menu (⌘K, `/`) | `src/components/CommandMenu.tsx` | Native `<dialog>` (focus trap, inert page), ARIA combobox/listbox, fuzzy ranking with match highlighting (`src/lib/fuzzy.ts`). |
| Theme | `src/lib/theme.ts`, `src/lib/themeScript.ts` | System / light / dark, applied before first paint (no flash), synced across tabs via `useSyncExternalStore` + `storage` events. |
| HALO artwork | `src/components/artwork/HaloArtwork.tsx` | Orbital scene; Kepler-like velocities, occlusion behind the planet, pointer tilts the orbital plane. |
| FLUX artwork | `src/components/artwork/FluxArtwork.tsx` | Variable-font wordmark: idle travelling wave on the `wght` axis; weight follows pointer proximity. |
| AXIOM artwork | `src/components/artwork/AxiomArtwork.tsx` | Provenance graph; hover a source to trace its path to the answer. |
| Live Web Vitals | `src/lib/vitals.ts`, `src/components/LiveVitals.tsx` | LCP, CLS (session windows), INP, TTFB and script weight from `PerformanceObserver` — the home page's engineering claims are shown next to the visitor's own measurements. |
| Instruments | `src/components/DevOverlays.tsx` | Press `G` for the 12-column grid + 8pt rhythm overlay, `P` for a live FPS / vitals monitor. Also in ⌘K. |
| Shared-element transitions | `src/components/ViewTransitions.tsx` | Native View Transitions bridged to the App Router: the update callback stays open until the next route commits, so artwork and titles morph between home and case pages. `←` `→` step through cases. |
| Artwork playground | `src/components/work/ArtworkPlayground.tsx` | Case pages expose each artwork's parameters as accessible controls (sliders, radio group with roving focus). |
| Colophon | `src/app/colophon` | Living spec: token values read from the running theme, type sizes resolved at the current viewport, plotted easing curves, dependency list read from `package.json`. |
| Social images | `src/lib/og.tsx` | Per-case and per-post Open Graph cards generated at build time with `next/og`. |
| Contact | `src/components/contact/ContactForm.tsx`, `src/lib/contact.ts` | Validation shared by client and `/api/contact`; inline errors, focus moves to the first invalid field. The form drafts an email; the API answers 501 until a delivery provider is connected. |
| SEO | `src/app/sitemap.ts`, `src/app/robots.ts`, `layout.tsx` | Typed metadata routes, canonical URLs, JSON-LD. |

## Quality bar

- Lighthouse (desktop): Performance 100 · Accessibility 100 · Best Practices 100 · SEO 100
- Lighthouse (mobile, simulated 4G): Performance 96–98 · others 100
- axe-core: 0 violations across all routes in light and dark themes
- Artwork loops hold a steady 60 fps (p99 frame ≈ 17.6 ms)

## Develop

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # unit tests (node:test, no extra dependencies; Node 22.18+)
npm run check   # lint + types + tests + build
```

Content: case studies in `src/lib/portfolioProjects.ts`, home copy in `src/lib/homeContent.ts`, posts as MDX in `content/posts`.
