# Esmeralda website: light design (test environment)

A new, light design for the Esmeralda homepage and a new reviews page `/anmeldelser`. It is shown on the test host **https://web.orderfly.dk/** (noindex) only. www.esmeraldapizza.dk keeps the current site until the owner approves go-live.

## How it works

- `src/lib/website-light-design.ts` builds `/` and `/anmeldelser` at response time from the pinned homepage. It keeps the pinned `<head>` (consent owner script, SEO meta, JSON-LD, GTM, Webflow CSS), the cookie consent fragment and the tail scripts (Webflow runtime, admin script, Club popup), and replaces the visible body with the new header, sections and footer. If any of those anchors are missing in the source page, it throws instead of serving a half-built page.
- `/anmeldelser` gets its own title, description and canonical (`https://www.esmeraldapizza.dk/anmeldelser`).
- Own assets are under `preview/esmeralda/light/`, served at `/_light/*`: `site.css` (all styles scoped to `.lh-root`, because the Webflow CSS forces fonts and colours), `site.js` (menu button and reviews), the logo in a dark and a light version, and self-hosted Fraunces and Inter (SIL Open Font License, the licence files are beside them). The strict CSP stays unchanged, since everything is served from the site itself.
- Reviews come from the existing `/_reviews/customer-reviews.json` (approved five-star reviews). The homepage shows three (those with a comment first) and hides the section when there are none. `/anmeldelser` shows all of them, newest first, ten at a time. Cards are built from text only. A "Se på Google" link appears only for Google reviews whose link points to Google Maps.
- Mobile: a sticky bottom bar with "Book bord" and "Bestil her" (it uses the class `esmeralda-mobile-cta`, so the pinned admin script does not add its old bar as well), a sticky header and a menu button.

- Product and campaign pages (`src/lib/website-light-products.ts`): `/produkter`, the five product pages (Kylling, Pepperoni, Sucuk, Kebab and Tiramisu; the Sucuk and Kebab pages are first built by `website-frost-products.ts`), `/ramadan` and `/weekendbrunch`. Their `<main>` is read from the page's own pinned HTML: product hero with pack photo, facts in cards (toppings, badges, weight, baking), "where to buy" with the `#find-forhandler` anchor and the related product; on `/produkter` all product cards, the frost pizza and tiramisu texts and the eleven retailers with directions; the Ramadan text with its booking link and visit card; the brunch offer, plate, booking and details. Left out are only empty placeholders (the empty Ramadan menu lists, the missing tiramisu photo note, the inert resOS widget script, which the CSP blocks; its link stays as the button) and the brunch gallery, which repeats the hero photo. A page that changes shape, gets menu items or new gallery photos throws. Most pinned pages have no old mobile button, so the closing scripts are taken from the first script after the consent fragment.

## Information pages

`src/lib/website-light-info.ts` builds `/om-esmeralda-pizza`, `/kontakt`, `/faq`, `/nyhedsbrev`, `/handelsbetingelser`, `/privatlivspolitik` and `/pages/spin-og-vind-med-esmeralda` from each page's own pinned markup, so every text and link stays as published. The legal texts, the newsletter text and Spin og vind are the pinned rich text in a white reading card (at most 720 px wide); `/faq` turns its questions into an accordion (each question stays an `<h2>`); the about and contact pages keep their pinned sections with every Webflow class mapped to a light class (an unknown class throws). The contact page keeps its call/e-mail actions, `#kontaktformular` and the map (allowed by the production `/kontakt` CSP; the test host blocks frames). The newsletter keeps its Omnisend mount and consent fallback byte for byte, so `website-consent.js` still drives it. The closing scripts of a subpage start after its cookie-consent fragment, since subpages have no old order button. Tests: `tests/unit/website-light-info.cjs` (text and links equal to the pinned pages, production unchanged, fail closed) and `tests/unit/website-light-info-browser.cjs` (accordion, newsletter fallback, contact anchor, no horizontal scroll at 1440 and 390 px).

## Switch

`LIGHT_DESIGN_PUBLIC` in `src/lib/website-light-design.ts` is `false`. The design then shows on the test host only, and production returns 404 for `/anmeldelser`, which is also left out of the sitemap. Go-live is a separate release: set it to `true` (this also adds `/anmeldelser` to the sitemap) and delete the old homepage insertions (campaign banner and review rotation on `/`), because nothing uses them any more.

## Tests

- `tests/unit/website-light-design.cjs`: test host vs production, the parts of the page that are kept, the reviews page SEO, `/_light/*` assets and the fail-closed source check.
- `tests/unit/website-light-products.cjs`: every text and link of the old product and campaign page bodies on the test host, the four frost cards and retailers on `/produkter`, unchanged production pages and the fail-closed checks.
- `tests/unit/website-light-design-browser.cjs`: reviews on the homepage and `/anmeldelser` ("Vis flere", only five stars, text only, Google links), the mobile bar, sticky header, menu, and empty and failed review feeds.
- `tests/helpers/website-served-sha.cjs` takes `{light:true}` for the test host, so the exact-bytes tests expect the light pages there.
