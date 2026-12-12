// Retired website routes: still pinned in the payload, but answered with a permanent redirect and left out of the sitemap.
// The Sucuk and Kebab product pages are built at response time and added to the sitemap.
const {loadTs}=require('./load-ts.cjs');
const {WEBSITE_REDIRECTS}=loadTs('src/lib/website-redirects.ts'),{FROST_URLS}=loadTs('src/lib/website-frost-products.ts');
const sitemapUrls=discovery=>discovery.public_urls.filter(url=>!Object.hasOwn(WEBSITE_REDIRECTS,new URL(url).pathname)).concat(FROST_URLS);
module.exports={WEBSITE_REDIRECTS,sitemapUrls};
