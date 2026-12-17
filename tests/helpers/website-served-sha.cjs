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
 * pass {light:true} and get `/` and `/anmeldelser` built from the pinned homepage.
 */
function servedSha(manifest,{light=false}={}){
 const {insertWebsiteReviews}=loadTs('src/lib/website-reviews-section.ts'),{insertCampaignBanner}=loadTs('src/lib/website-campaign-banner.ts');
 const {lightPage}=loadTs('src/lib/website-light-design.ts'),{insertWebsiteBooking}=loadTs('src/lib/website-booking-page.ts'),{frostPage,FROST_ROUTES}=loadTs('src/lib/website-frost-products.ts');
 const payload=JSON.parse(zlib.gunzipSync(Buffer.concat([0,1,2].map(i=>fs.readFileSync(`preview/esmeralda/payload.json.gz.part-00${i}`)))));
 const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
 const served={};
 const home=light?html=>lightPage('/',html):html=>insertWebsiteReviews(insertCampaignBanner(html));
 for(const [route,insert] of Object.entries({'/':home,'/bordbooking':insertWebsiteBooking,...Object.fromEntries([...FROST_ROUTES].filter(route=>payload[route]).map(route=>[route,html=>frostPage(route,html)]))})){
  const pinned=Buffer.from(payload[route].data,'base64');
  if(hash(pinned)!==manifest.routes[route].sha256)throw Error(`${route} payload does not match its manifest pin`);
  served[route]=Buffer.from(insert(pinned.toString('utf8')));
 }
 if(light)served['/anmeldelser']=Buffer.from(lightPage('/anmeldelser',Buffer.from(payload['/'].data,'base64').toString('utf8')));
 const sha=route=>served[route]?hash(served[route]):manifest.routes[route].sha256;
 sha.size=route=>served[route]?served[route].length:manifest.routes[route].size;
 return sha;
}
module.exports={servedSha};
