# Sucuk and Kebab frost pizzas (www.esmeraldapizza.dk)

Release 1.4.0 adds the Halal Sucuk and Halal Kebab frost pizzas to the website next to Pepperoni and Kylling.

- `src/lib/website-frost-products.ts` builds `/produkter/halal-sucuk-frostpizza` and `/produkter/halal-kebab-frostpizza` at response time from the pinned Pepperoni page (same layout, header, footer and SEO tags), and inserts their cards after Pepperoni on `/produkter`, whose intro now names all four varieties. The pinned payload is unchanged. Every replacement must match its exact expected count, so a changed source page fails the tests instead of serving a half-replaced page.
- Facts come from the product data sheets (OneDrive `Fozen products/Pizza production/Documents/Esmeralda_Produktdatablad_Sucuk.pdf` and `..._Kebab.pdf`): Sucuk 350 g with halal sucuk (garlic sausage of chicken and beef), Kebab 360 g with halal beef kebab, both 26 cm, baked from frozen at 220 °C for about 9–11 minutes (about 8–10 minutes at 200 °C).
- Images: `preview/esmeralda/frost/halal-{sucuk,kebab}-frostpizza.webp` (from the pack photos in the frost pizza introduction deck), served same-origin at `/_frost/…` (CSP `img-src 'self'`).
- Both pages are in `/sitemap.xml` (105 URLs) and link to each other under "Prøv også". The served `/produkter` hash in `tests/helpers/website-served-sha.cjs` includes the insertion.
- Test: `tests/unit/website-frost-products.cjs` (page content, canonical, image, cards order, idempotent insertion, images, sitemap, unknown variant 404).
- When the pages move into the Webflow export, delete the module, its calls in `web-design-preview-server.ts`, the test helpers' entries, the images, the test and this file in one change.
