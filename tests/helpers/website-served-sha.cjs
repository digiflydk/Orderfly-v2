const fs=require('node:fs'),zlib=require('node:zlib'),crypto=require('node:crypto');
const {loadTs}=require('./load-ts.cjs');
/**
 * SHA256 (and .size) of the bytes the public host serves for a packaged route. Some pages get
 * content inserted at response time: `/` the campaign slide and customer reviews
 * (website-campaign-banner.ts, website-reviews-section.ts), `/bordbooking` the booking flow
 * (website-booking-page.ts) and `/produkter` and the frost pizza pages the Sucuk and Kebab cards
 * and pack photos (website-frost-products.ts).
 * Their served bytes are the pinned manifest bytes plus those exact insertions. Hosts that show the
 * light design (website-light-design.ts: the test host always, production once LIGHT_DESIGN_PUBLIC)
 * pass {light:true} and get every light route (isLightRoute) built by lightPage.
 */
function servedSha(manifest,{light=false}={}){
 const {insertWebsiteReviews}=loadTs('src/lib/website-reviews-section.ts'),{insertCampaignBanner}=loadTs('src/lib/website-campaign-banner.ts');
 const {lightPage,isLightRoute,lightSource}=loadTs('src/lib/website-light-design.ts'),{insertWebsiteBooking}=loadTs('src/lib/website-booking-page.ts'),{frostPage,FROST_ROUTES,FROST_PAGES,FROST_SOURCE}=loadTs('src/lib/website-frost-products.ts');
 const payload=JSON.parse(zlib.gunzipSync(Buffer.concat([0,1,2].map(i=>fs.readFileSync(`preview/esmeralda/payload.json.gz.part-00${i}`)))));
 const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
 const served={};
 const routes=[...new Set([...Object.keys(manifest.routes),...FROST_ROUTES,...(light?['/anmeldelser']:[])])];
 for(const route of routes){
  const lit=light&&isLightRoute(route),source=Object.hasOwn(FROST_PAGES,route)?FROST_SOURCE:lit?lightSource(route):route;
  if(!payload[source]||!/\.html$/.test(manifest.routes[source]?.file??''))continue;
  const pinned=Buffer.from(payload[source].data,'base64');
  if(hash(pinned)!==manifest.routes[source].sha256)throw Error(`${source} payload does not match its manifest pin`);
  let html=pinned.toString('utf8');
  if(route==='/bordbooking')html=insertWebsiteBooking(html);
  if(FROST_ROUTES.has(route))html=frostPage(route,html);
  if(lit)html=lightPage(route,html);else if(route==='/')html=insertWebsiteReviews(insertCampaignBanner(html));
  if(html!==pinned.toString('utf8'))served[route]=Buffer.from(html);
 }
 const sha=route=>served[route]?hash(served[route]):manifest.routes[route].sha256;
 sha.size=route=>served[route]?served[route].length:manifest.routes[route].size;
 return sha;
}
module.exports={servedSha};
