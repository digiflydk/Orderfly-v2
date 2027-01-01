# Website SEO titles and descriptions (2026-11-15)

## Why
PageSpeed Insights scored the homepage 100 for SEO, but it tests only the URL entered, and its SEO audit checks only that a title exists, not that it is unique or descriptive. 91 of the 104 pages (75 dish pages, 11 menu categories, 3 product pages, `/pages/menukort`, `/pages/spin-og-vind-med-esmeralda`) all had the exported generic title "Esmeralda Pizza & Restaurant" and no meta description or share image. Lighthouse SEO scored those pages 92 (missing meta description). In Google they competed with each other under one meaningless title.

## What
`scripts/website-seo-meta.cjs` builds each page's metadata only from the page's own heading, description and image, so no text is invented:

| Pages | Title | Description | Share image |
| --- | --- | --- | --- |
| Dishes | Dish name without the menu number, e.g. "Stenovnspizza Margherita (V) \| Esmeralda Pizza Amager" | The dish's own description, plus "Bestil takeaway eller book bord hos Esmeralda på Amager." when it fits within 160 characters | The dish image |
| Menu categories | "Pizza – menukort \| Esmeralda Pizza Amager" | "Se pizza på menukortet hos Esmeralda Pizza & Restaurant på Albaniensgade 6, Amager. …" | The first dish image |
| Products and pages | The page heading | The page's first content paragraph | The first content image, never a logo |

Each page gets a `<title>`, `meta description`, Open Graph title, description, type and image, and a Twitter card. The canonical links were already correct and are unchanged. Pages that already had their own title and description (home, `/menu`, `/kontakt`, `/faq`, etc.) are untouched.

## Known content issues (not metadata)
- Fixed 2026-11-15 (see `docs/website-content-fixes.md`): the duplicate "Hjemmelavet Tiramisu" card is removed and `/dishes/hjemmelavet-tiramisu-2` redirects to `/dishes/hjemmelavet-tiramisu`; the repeated word in the Pastrami Speciale heading is removed. The retired page keeps its old title in the payload, but it is never served.
- Seven pages have no content image (e.g. `/produkter/tiramisu`, `/pages/spin-og-vind-med-esmeralda`, some dishes). They share with a summary card and no image.

## How it is built
- `scripts/preview-seo-meta.cjs` applies the metadata once (`manifest.seo_meta`, exactly 91 pages). It refuses a page that already has a description or Open Graph tags, and checks that each change reverses exactly.
- Inserted tags carry `data-es-seo="v1"`. Older pinned baselines reverse the change through `tests/helpers/website-landing-baseline.cjs` (newest change first).
- `tests/unit/website-seo-meta.cjs` (in Orderfly CI) checks:
  - every page has a title of at most 70 characters and a description
  - titles are unique, apart from the known tiramisu duplicate
  - dish titles have no menu number or repeated word
  - share images exist in the payload
  - untouched pages stay untouched

## Response-time SEO (1.29.0, 2026-12-31)

`src/lib/website-light-seo.ts` changes what search engines see without touching the pinned payload. `lightPage` runs `seoSource` on the pinned page first; a head that no longer has what is replaced throws, so the page fails closed.

- **Own title and description** (also in the Open Graph and Twitter tags): `/`, `/ramadan`, `/weekendbrunch`, `/menu/pizza`, `/menu/pasta`, `/menu/burger` and `/menu/a-la-carte`. The four category pages also have their own H1 and introduction (`CATEGORY_SEO`). The homepage targets "pizza Amager" and "italiensk restaurant Amager"; the pizza page targets "stenovnspizza", so the two do not compete.
- **Dish prices** (`DISH_PRICES`): shown on every dish page and in `MenuItem` structured data. They equal the pinned menu pages apart from `MENU_PRICE_CHANGES`; the test compares them.
- **Changed prices** (`MENU_PRICE_CHANGES`, 1.30.3): the pinned payload still has the old price of a few dishes (pizza 2, 3 and 4: 99 kr., now 95 kr.; Steak Burger in the `/menu` data: 159 kr., now 139 kr.). `menuPrices` puts today's price in the dish cards and the structured data; a price that no longer matches throws. To change a dish price, set it in `DISH_PRICES` and list the dish here. The homepage's Pepperoni card reads `DISH_PRICES`.
- **Drinks and dips** (`NOINDEX_PATHS`, 22 pages): `X-Robots-Tag: noindex` on production and left out of the sitemap. They stay linked from the menu.
- **`/menu`** no longer marks up the fixed Google rating (3.9 of 503): Google does not accept ratings copied from other sites.
- **`/ramadan`**: the 2026 menus, prices and dates are gone from the page and its structured data. The 2027 menus are not decided yet; add them in `ramadan()` in `website-light-products.ts`.
- **`/weekendbrunch`**: brunch is on hold (owner, 2026-12-31), and the page says so (`BRUNCH_PAUSE`). The pinned page is still the source of the offer pages.
- **`/book-bord`** redirects permanently (308, was 307) to `/bordbooking` and is left out of the sitemap, which now has 83 addresses.
- **Outdated structured data** (`OUTDATED_FACTS`, 1.29.1): `/om-esmeralda-pizza` and `/kontakt` pointed to an old Google Maps profile, the old order site, a missing booking page and old prices. They now use the profile the owner confirmed (cid 16377112298739895398), Dully, `/bordbooking` and `DISH_PRICES`.

Baseline from Google Search Console, 30 September to 29 December 2026: 1,501 clicks; "pizza amager" 1,753 impressions, 9 clicks, position 9.3; "italiensk restaurant amager" 485, 2, 12.5. Tests: `tests/unit/website-light-seo.cjs`.

## Landing pages and the pasta page (1.30.0, 2026-12-31)

- `src/lib/website-light-landing.ts` adds `/italiensk-restaurant-amager`, `/takeaway-amager`, `/halal-restaurant-amager` and `/glutenfri-pizza-amager`. They are part of `OFFER_PAGES`, so they get their own head, canonical, `BreadcrumbList` and `FAQPage` data and a sitemap line like the offer pages (`docs/website-light-design.md`). The sitemap now has 87 addresses. The footer links to all four on every page, and the homepage text links to the first two.
- **Where the facts come from:** `/faq` (delivery area, halal, parking, transport), the pinned menu and the order page on 2026-12-31 (a gluten-free base on every pizza for 30 kr. extra, free delivery above 200 kr., bread with the pasta). The owner confirmed that no alcohol is served, only mocktails. Change the page when one of these changes.
- **Gluten:** the page must keep saying that the kitchen also uses ordinary flour.
- **`/menu/pasta`** has a guide that links to all nine dishes, a photo and questions below the dishes (`more` in `CATEGORY_SEO`).
- `seoSource` corrects the pinned carbonara text, which called the dish a bolognese.
- Photos: the owner's own from 2026-12-22, in `preview/esmeralda/campaign`.
- **Chefs** (1.30.1): the pinned pages name a former Italian chef or only Susan. `currentChefs` puts in the current chefs, Susan and Dev (owner, 2026-12-31), in text, image descriptions and structured data. When the chefs change, change it there and in the homepage text (`website-light-design.ts`).

## Answers to general searches (1.32.0, 2027-01-01)

Google's own suggestions and the search terms in Google Ads (owner's request, 2026-12-31) showed searches the site did not answer. The answers are on the existing landing pages, not on new ones, because Google advises against many near-identical pages: halal steak (`/halal-restaurant-amager`, `/en`), "udbringning" and opening hours (`/takeaway-amager`), families and Amager Strand (`/italiensk-restaurant-amager`), Copenhagen (`/3-retters-menu`) and halal food near the airport (`/en`).

## English pages, steak & fries, guides and Ramadan (1.31.0, 2026-12-31)

- `website-light-landing.ts` adds `/steak-fries-amager`, `/en` and `/en/gluten-free-pizza-copenhagen`. The sitemap now has 90 addresses (89 since 1.32.3). The footer links to the first two, and `/en` links to the gluten-free page.
- **English:** pages under `/en` have `<html lang="en">`, an English header and footer (`ENGLISH` in `website-light-design.ts`; 1.32.2) and an English heading above the questions. The cookie box and the pages they link to are Danish. `TRANSLATIONS` in `website-light-offers.ts` links each English page with its Danish page (`hreflang`).
- **Hotels:** `/en` names places to stay near the restaurant with walking times only. Never write that Esmeralda works with them.
- **Steak & fries** (149 kr., 200 g entrecote, from 3 pm) is on the QR menu card, not on the online order page, so its page only offers booking and the menu card. The price is written in the page, not in `DISH_PRICES`.
- **Guides:** `guide()` in `website-light-seo.ts` builds the "which one to choose" list, photo and questions on the pasta, pizza, burger and steak pages, with prices from `DISH_PRICES`. Salads, starters, desserts and the children's menu have a title, description and introduction without prices.
- **Position:** `location()` puts Albaniensgade 6 (55.66309, 12.6156) in the structured data of `/kontakt`, `/menu` and `/om-esmeralda-pizza`, which pointed about a kilometre away.
- **`/ramadan`** tells about iftar in the restaurant and at home, the expected dates and sunset in Copenhagen. The 2027 menus and prices are still not decided, and the page says so. Update the text in `ramadan()` when they are, and every year for the dates.

## No Black Angus steak (1.32.3, 2027-01-01)

Esmeralda does not serve Black Angus steak (owner, 2027-01-01), but the pinned pages had it on the menu, in the texts and in the structured data.
- `withoutBlackAngus` (in `seoSource`, so on every light page) removes its dish card from `/menu`, `/menu/a-la-carte` and the recommendations on the dish pages, removes it from the `/menu` structured data, offers the entrecote in its place on `/om-esmeralda-pizza` (`makesOffer`), turns "Black Angus steaks" into "steaks" in the texts and names the entrecote in the `/faq` list of popular dishes.
- The own copy (homepage "Vi anbefaler" card and texts, the steak page head, introduction and guide, the landing pages) names entrecote and oksemørbrad. The homepage card uses the pinned entrecote photo.
- `/dishes/46-black-angus-steak` redirects permanently to `/menu/a-la-carte` and is left out of the sitemap, which now has 89 addresses. Its price is no longer in `DISH_PRICES`.
- `lightPage` refuses (503) a page that still names Black Angus, so a new mention cannot slip through. `tests/unit/website-light-seo.cjs` checks every served page and the sitemap.
- The Orderfly catalogue and QR menu card are not changed here.

## Corrections after the review of the new pages (1.32.2, 2027-01-01)

- **Structured data:** the menu category pages and `/ramadan` now have `BreadcrumbList`, and `FAQPage` where the page shows questions, from the same `pageData` helper as the offer pages. The questions are read from the ones on the page. Google shows FAQ results for few sites, so this mainly helps it understand the page.
- **`/ramadan`** has a share image. Its questions are in `RAMADAN_FAQ`.
- **The 360 kr. "3 Retters Menu"** is left out of `/menu` and `/menu/a-la-carte` (`RETIRED` in `website-light-menu.ts`). It is not on the order page or the QR menu card, and its dish page redirects to `/3-retters-menu` (149 and 199 kr.).
- `/steak-fries-amager` no longer says "Halal steak" in its title, so it does not compete with `/menu/a-la-carte`.
- **Checked facts:** the sides and sauces with a steak are on the QR menu card and the order page; street parking and the walk to Amager Bio are on `/faq`.

## Links to the halal page (1.32.5, 2027-01-01)

- `/halal-restaurant-amager` was only linked from the footer. The homepage text, the introductions on pizza, pasta, steak and burgers and the halal line on the dish pages now link to it.
- The page also answers "halal mad på Amager" and "halal italiensk restaurant København", and has cards for takeaway and children. There is one page for the subject: do not add a second one.
- Phrases guests search for that no page used are now answered on the existing pages: "mad ud af huset" and "aftensmad" (`/takeaway-amager`), "steakhouse" (`/menu/a-la-carte`), "steak frites" (`/steak-fries-amager`), pizza without pork (`/menu/pizza`) and "spisested" (`/italiensk-restaurant-amager`).

## English halal page (1.33.0, 2027-01-01)

- `/en/halal-restaurant-copenhagen` answers the English halal searches (restaurant, food, steak, pizza, burger, airport). It is the English version of `/halal-restaurant-amager` (hreflang both ways) and is linked from the text on `/en` and from the footer of the English pages. The sitemap now has 90 addresses.
- The questions about halal steak and food near the airport moved from `/en` to this page, so the two do not compete.

## Most searched words on Amager (1.33.1, 2027-01-01)

- Google Keyword Planner, Amager Øst and Amager Vest together, rounded searches a month: pizza 5,400, burger 1,900, "restaurant amager" 1,300, "pizza amager" 720, pasta 720, steak 210. Google gives no figures for a 2 km radius or for postcode 2300.
- `/menu/burger` therefore leads with "Burger på Amager" in the title, H1 and introduction (halal comes second).
- The homepage keeps its title and H1 for "pizza Amager" and "italiensk restaurant Amager". "Restaurant på Amager" and "pizzaria" are in the description and the visit section, and the text links to the four category pages.
