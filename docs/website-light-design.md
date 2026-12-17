# Esmeralda website: light design (test environment)

A new, light design for the Esmeralda homepage and a new reviews page `/anmeldelser`. It is shown on the test host **https://web.orderfly.dk/** (noindex) only. www.esmeraldapizza.dk keeps the current site until the owner approves go-live.

## How it works

- `src/lib/website-light-design.ts` builds `/` and `/anmeldelser` at response time from the pinned homepage. It keeps the pinned `<head>` (consent owner script, SEO meta, JSON-LD, GTM, Webflow CSS), the cookie consent fragment and the tail scripts (Webflow runtime, admin script, Club popup), and replaces the visible body with the new header, sections and footer. If any of those anchors are missing in the source page, it throws instead of serving a half-built page.
- `/anmeldelser` gets its own title, description and canonical (`https://www.esmeraldapizza.dk/anmeldelser`).
- Own assets are under `preview/esmeralda/light/`, served at `/_light/*`: `site.css` (all styles scoped to `.lh-root`, because the Webflow CSS forces fonts and colours), `site.js` (menu button and reviews), the logo in a dark and a light version, and self-hosted Fraunces and Inter (SIL Open Font License, the licence files are beside them). The strict CSP stays unchanged, since everything is served from the site itself.
- Reviews come from the existing `/_reviews/customer-reviews.json` (approved five-star reviews). The homepage shows three (those with a comment first) and hides the section when there are none. `/anmeldelser` shows all of them, newest first, ten at a time. Cards are built from text only. A "Se på Google" link appears only for Google reviews whose link points to Google Maps.
- Mobile: a sticky bottom bar with "Book bord" and "Bestil her" (it uses the class `esmeralda-mobile-cta`, so the pinned admin script does not add its old bar as well), a sticky header and a menu button.

## Table booking (`/bordbooking`)

`src/lib/website-light-booking.ts` builds the light booking page for all three step URLs (`/bordbooking`, `/bordbooking/informationer`, `/bordbooking/bekræftelse`; `/book-bord` still redirects). The server inserts the booking flow first, then the light frame moves the booking mount into the light `<main>` byte for byte (only its `<main>` tag becomes a `<div>`, so the page has one main landmark); the booking styles in the pinned head and `/_booking/flow.js` among the kept closing scripts are unchanged, and the "Booking page" section of `site.css` restyles the flow (white card, step bar, large fields and time buttons). Pages without the old mobile order button take their closing scripts from after the cookie consent fragment. The test host's CSP allows no outside connections, so the flow there cannot reach the booking API (as before this design); production is unchanged. Tests: `tests/unit/website-light-booking.cjs` (exact bytes, step URLs, production unchanged, fail closed) and `tests/unit/website-light-booking-browser.cjs` (all steps at 390 and 1440 px with the booking API intercepted).

## Switch

`LIGHT_DESIGN_PUBLIC` in `src/lib/website-light-design.ts` is `false`. The design then shows on the test host only, and production returns 404 for `/anmeldelser`, which is also left out of the sitemap. Go-live is a separate release: set it to `true` (this also adds `/anmeldelser` to the sitemap) and delete the old homepage insertions (campaign banner and review rotation on `/`), because nothing uses them any more.

## Tests

- `tests/unit/website-light-design.cjs`: test host vs production, the parts of the page that are kept, the reviews page SEO, `/_light/*` assets and the fail-closed source check.
- `tests/unit/website-light-design-browser.cjs`: reviews on the homepage and `/anmeldelser` ("Vis flere", only five stars, text only, Google links), the mobile bar, sticky header, menu, and empty and failed review feeds.
- `tests/helpers/website-served-sha.cjs` takes `{light:true}` for the test host, so the exact-bytes tests expect the light pages there.
