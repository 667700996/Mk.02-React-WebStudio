# Commonline: next steps

Ideas for the site beyond what it does today. Parts of the original list have shipped since it was written: the RSS feed; generated social cards for projects, posts and source modules; JSON-LD; the sitemap; and CI that runs lint, typecheck, tests and the build. Those parts are left out below. The README's [Roadmap](../README.md#-roadmap) draws on this list.

## 1. Experience polish

- Produce a hero illustration (the particle field already supplies the ambient motion)
- Enrich the case-study pages with embedded demos, beyond the interactive artwork each one already has

## 2. Content engine

- Connect a headless CMS (Sanity, Contentful or Strapi) to write and publish posts
- Add a series taxonomy to the Insights hub
- Add an MDX component mapping for callouts, charts and responsive media embeds

## 3. Growth stack

- Wire the analytics stub into a provider (Segment, RudderStack or PostHog) with an event dictionary
- Add canonical rules per locale
- Launch an experimentation harness (Splitbee or GrowthBook) for multivariate tests of the hero and the calls to action

## 4. Operational readiness

- Add Lighthouse budgets to CI, so that they gate every pull request
- Deploy an observability stack (Sentry, LogRocket or Datadog RUM) with release annotations
- Run axe-core in CI, and add quarterly manual accessibility audits
