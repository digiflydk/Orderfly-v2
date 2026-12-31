// Retired website routes: still pinned in the payload, but answered with a permanent redirect and left out of the sitemap.
// The Sucuk and Kebab product pages and the offer pages (3-retters menu, Pizza Pazza) are built at response time and added to the sitemap.
const {loadTs}=require('./load-ts.cjs');
const {WEBSITE_REDIRECTS}=loadTs('src/lib/website-redirects.ts'),{FROST_URLS}=loadTs('src/lib/website-frost-products.ts'),{OFFER_URLS}=loadTs('src/lib/website-light-offers.ts'),{NOINDEX_PATHS}=loadTs('src/lib/website-light-seo.ts');
const sitemapUrls=discovery=>discovery.public_urls.filter(url=>!Object.hasOwn(WEBSITE_REDIRECTS,new URL(url).pathname)&&!NOINDEX_PATHS.has(new URL(url).pathname)).concat(FROST_URLS,OFFER_URLS);
module.exports={WEBSITE_REDIRECTS,NOINDEX_PATHS,sitemapUrls};
