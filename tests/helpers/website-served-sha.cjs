const fs=require('node:fs'),zlib=require('node:zlib'),crypto=require('node:crypto');
const {loadTs}=require('./load-ts.cjs');
/**
 * SHA256 (and .size) of the bytes the website (both hosts) serves for a packaged route. Pages are
 * built at response time: `/bordbooking` gets the booking flow (website-booking-page.ts), `/produkter`
 * and the frost pizza pages the Sucuk and Kebab cards and pack photos (website-frost-products.ts), and
 * every light route (isLightRoute) its light design (website-light-design.ts, lightPage). A redirected
 * route (website-redirects.ts) serves no page and keeps its pin.
 */
function servedSha(manifest,now=new Date()){
 const {lightPage,isLightRoute}=loadTs('src/lib/website-light-design.ts'),{insertWebsiteBooking}=loadTs('src/lib/website-booking-page.ts'),{frostPage,FROST_ROUTES,FROST_PAGES,FROST_SOURCE}=loadTs('src/lib/website-frost-products.ts'),{offerPage,OFFER_PAGES,OFFER_SOURCE}=loadTs('src/lib/website-light-offers.ts'),{WEBSITE_REDIRECTS}=loadTs('src/lib/website-redirects.ts');
 const payload=JSON.parse(zlib.gunzipSync(Buffer.concat([0,1,2].map(i=>fs.readFileSync(`preview/esmeralda/payload.json.gz.part-00${i}`)))));
 const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
 const served={};
 const routes=[...new Set([...Object.keys(manifest.routes),...FROST_ROUTES,...Object.keys(OFFER_PAGES)])];
 for(const route of routes){
  const source=Object.hasOwn(FROST_PAGES,route)?FROST_SOURCE:Object.hasOwn(OFFER_PAGES,route)?OFFER_SOURCE:route;
  if(!payload[source]||!/\.html$/.test(manifest.routes[source]?.file??'')||Object.hasOwn(WEBSITE_REDIRECTS,route))continue;
  const pinned=Buffer.from(payload[source].data,'base64');
  if(hash(pinned)!==manifest.routes[source].sha256)throw Error(`${source} payload does not match its manifest pin`);
  let html=pinned.toString('utf8');
  if(route==='/bordbooking')html=insertWebsiteBooking(html);
  if(FROST_ROUTES.has(route))html=frostPage(route,html);
  if(Object.hasOwn(OFFER_PAGES,route))html=offerPage(route,html);
  if(isLightRoute(route))html=lightPage(route,html,now);
  if(html!==pinned.toString('utf8'))served[route]=Buffer.from(html);
 }
 const sha=route=>served[route]?hash(served[route]):manifest.routes[route].sha256;
 sha.size=route=>served[route]?served[route].length:manifest.routes[route].size;
 return sha;
}
module.exports={servedSha};
