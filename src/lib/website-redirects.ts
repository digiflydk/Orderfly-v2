// Permanent redirects for www.esmeraldapizza.dk pages that were removed from the site but stay in the
// pinned payload (scripts/website-content-fixes.cjs). Exact paths only; the query string is kept.
// A redirected page is left out of the sitemap, so search engines index only its target.
export const WEBSITE_REDIRECTS: Readonly<Record<string, string>> = Object.freeze({
  // The old booking address (2026-12-31: permanent, so Google moves its listing to /bordbooking).
  '/book-bord': '/bordbooking',
  // Duplicate of the same dessert (2026-11-15); the dessert menu lists only the original.
  '/dishes/hjemmelavet-tiramisu-2': '/dishes/hjemmelavet-tiramisu',
  // The old three-course dish page described a menu that is no longer served (2026-12-30); the offer page replaces it.
  '/dishes/3-retters-menu': '/3-retters-menu',
  // Esmeralda does not serve Black Angus steak (owner, 2027-01-01); the steak page lists the steaks it does serve.
  '/dishes/46-black-angus-steak': '/menu/a-la-carte',
});
