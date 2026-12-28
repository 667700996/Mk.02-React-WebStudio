# Commonline Studio: next steps

Ideas for the site beyond what it does today. Parts of the original list have shipped since it was written: the RSS feed; generated social cards for projects, posts and source modules; JSON-LD; the sitemap; and CI that runs lint, typecheck, tests and the build. Those parts are left out below. The README's [Roadmap](../README.md#-roadmap) draws on this list.

## 1. Experience polish

- Produce a custom cinematic hero illustration that matches the Commonline narrative (the particle field already supplies the ambient motion)
- Enrich the case-study pages with interactive metrics and embedded demos, beyond the interactive artwork each one already has
- Add a testimonial section, with video or audio snippets in a lightweight media player

## 2. Content engine

- Connect a headless CMS (Sanity, Contentful or Strapi) and migrate the posts to an editorial workflow
- Add author profiles and a series taxonomy to the Insights hub
- Add an MDX component mapping for callouts, charts and responsive media embeds

## 3. Growth stack

- Wire the analytics stub into a provider (Segment, RudderStack or PostHog) with an event dictionary
- Add canonical rules per locale
- Launch an experimentation harness (Splitbee or GrowthBook) for multivariate tests of the hero and the calls to action

## 4. Productised services

- Build a capabilities-matrix CMS model to drive proposals and dynamic brochures
- Add a credentials wall for downloadable assets, synced with a CRM (HubSpot or Salesforce)
- Introduce a client portal with a login, for project roadmaps, sprint reports and artefact delivery

## 5. Operational readiness

- Add Lighthouse budgets to CI, so that they gate every pull request
- Deploy an observability stack (Sentry, LogRocket or Datadog RUM) with release annotations
- Run axe-core in CI, and add quarterly manual accessibility audits
