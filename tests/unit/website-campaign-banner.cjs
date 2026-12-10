const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib');
const {loadTs}=require('../helpers/load-ts.cjs');
const {insertCampaignBanner,CAMPAIGN_IMAGES}=loadTs('src/lib/website-campaign-banner.ts');
test('homepage campaign banner sits after the hero with a Book bord CTA',()=>{
 const payload=JSON.parse(zlib.gunzipSync(Buffer.concat([0,1,2].map(i=>fs.readFileSync(`preview/esmeralda/payload.json.gz.part-00${i}`)))));
 const home=Buffer.from(payload['/'].data,'base64').toString('utf8'),html=insertCampaignBanner(home);
 const banner=html.indexOf('id="es-campaign"');
 assert.ok(banner>html.indexOf('class="section_home-hero"')&&banner<html.indexOf('aria-labelledby="es-club-how-heading"'));
 assert.match(html,/<a class="es-campaign-cta" href="\/bordbooking"[^>]*>Book bord<\/a>/);
 assert.equal(insertCampaignBanner(html),html,'insertion is idempotent');
 assert.throws(()=>insertCampaignBanner('<html></html>'),/hero boundary/);
 for(const [route,file] of Object.entries(CAMPAIGN_IMAGES)){assert.ok(html.includes(route));assert.ok(fs.statSync('preview/esmeralda/campaign/'+file).size<100000);}
});
