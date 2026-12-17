# Esmeralda website: light design (test environment)

A new, light design for the Esmeralda homepage and a new reviews page `/anmeldelser`. It is shown on the test host **https://web.orderfly.dk/** (noindex) only. www.esmeraldapizza.dk keeps the current site until the owner approves go-live.

## How it works

- `src/lib/website-light-design.ts` builds `/` and `/anmeldelser` at response time from the pinned homepage. It keeps the pinned `<head>` (consent owner script, SEO meta, JSON-LD, GTM, Webflow CSS), the cookie consent fragment and the tail scripts (Webflow runtime, admin script, Club popup), and replaces the visible body with the new header, sections and footer. If any of those anchors are missing in the source page, it throws instead of serving a half-built page.
- `/anmeldelser` gets its own title, description and canonical (`https://www.esmeraldapizza.dk/anmeldelser`).
- Own assets are under `preview/esmeralda/light/`, served at `/_light/*`: `site.css` (all styles scoped to `.lh-root`, because the Webflow CSS forces fonts and colours), `site.js` (menu button and reviews), the logo in a dark and a light version, and self-hosted Fraunces and Inter (SIL Open Font License, the licence files are beside them). The strict CSP stays unchanged, since everything is served from the site itself.
- Reviews come from the existing `/_reviews/customer-reviews.json` (approved five-star reviews). The homepage shows three (those with a comment first) and hides the section when there are none. `/anmeldelser` shows all of them, newest first, ten at a time. Cards are built from text only. A "Se på Google" link appears only for Google reviews whose link points to Google Maps.
- Mobile: a sticky bottom bar with "Book bord" and "Bestil her" (it uses the class `esmeralda-mobile-cta`, so the pinned admin script does not add its old bar as well), a sticky header and a menu button.

## Menu pages

`src/lib/website-light-menu.ts` gives `/pages/menukort`, `/menu`, the eleven category pages `/menu/*` and the 75 dish pages `/dishes/*` the light design. Every page is built from its own pinned markup: headings, intro texts, dish names, descriptions, tags, prices, images and links (dish pages, order links to esmeralda.dully.io) are taken over unchanged; only the old buttons get Danish wording ("Alle", "Bestil", "Tilbage til menukort"). `/menu` keeps its category filter: the pinned Finsweet CMS filter script and inline script still run, so the new chips and cards carry the attributes and Webflow classes they read. Pages without the fixed order button (all menu pages) keep their closing scripts from the first script after the consent fragment. If a pinned menu page lacks anything that is read, or a dish page shows allergens, the page fails closed (503). Tests: `tests/unit/website-light-menu.cjs` (head, text, links and scripts kept on all pages, production unchanged, fail closed) and `tests/unit/website-light-menu-browser.cjs` (filter by keyboard and pointer, no horizontal scroll at 390 and 1440 px).

## Switch

`LIGHT_DESIGN_PUBLIC` in `src/lib/website-light-design.ts` is `false`. The design then shows on the test host only, and production returns 404 for `/anmeldelser`, which is also left out of the sitemap. Go-live is a separate release: set it to `true` (this also adds `/anmeldelser` to the sitemap) and delete the old homepage insertions (campaign banner and review rotation on `/`), because nothing uses them any more.

## Tests

- `tests/unit/website-light-design.cjs`: test host vs production, the parts of the page that are kept, the reviews page SEO, `/_light/*` assets and the fail-closed source check.
- `tests/unit/website-light-design-browser.cjs`: reviews on the homepage and `/anmeldelser` ("Vis flere", only five stars, text only, Google links), the mobile bar, sticky header, menu, and empty and failed review feeds.
- `tests/helpers/website-served-sha.cjs` takes `{light:true}` for the test host, so the exact-bytes tests expect the light pages there.
