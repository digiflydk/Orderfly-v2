const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib');
const {loadTs}=require('../helpers/load-ts.cjs');
const {insertCampaignBanner,CAMPAIGN_IMAGES}=loadTs('src/lib/website-campaign-banner.ts');
test('frokost campaign is the first hero slide with a Bestil frokost CTA to Dully',()=>{
 const payload=JSON.parse(zlib.gunzipSync(Buffer.concat([0,1,2].map(i=>fs.readFileSync(`preview/esmeralda/payload.json.gz.part-00${i}`)))));
 const home=Buffer.from(payload['/'].data,'base64').toString('utf8'),html=insertCampaignBanner(home);
 const banner=html.indexOf('id="es-campaign-frokost-70"');
 assert.ok(banner>html.indexOf('class="swiper-wrapper w-dyn-items"')&&banner<html.indexOf('id="pizza-club"'),'first slide of the hero carousel');
 assert.match(html,/<div role="list" class="swiper-wrapper w-dyn-items"><div role="listitem" id="es-campaign-frokost-70"[^>]*class="[^"]*swiper-slide/);
 assert.match(html,/<h2 id="es-campaign-frokost-70-heading" class="es-campaign-heading">/);
 assert.match(html,/<a class="es-campaign-cta" href="https:\/\/esmeralda\.dully\.io\/\?utm_source=website&utm_medium=hero&utm_campaign=frokost-2026-12#category-273282" data-campaign="frokost-70">Bestil frokost<\/a>/);
 assert.equal((html.match(/class="es-club-hero es-campaign /g)||[]).length,1,'one campaign slide');
 assert.equal((html.match(/\.es-campaign\{background:#000/g)||[]).length,1,'style sheet once, inside the slide');
 assert.ok(!html.includes('es-campaign-X')&&!html.includes('3-retter-149'),'no leftover selectors or ended campaign');
 assert.equal(insertCampaignBanner(html),html,'insertion is idempotent');
 assert.throws(()=>insertCampaignBanner('<html></html>'),/hero slides/);
 for(const [route,file] of Object.entries(CAMPAIGN_IMAGES)){assert.ok(html.includes(route));assert.ok(fs.statSync('preview/esmeralda/campaign/'+file).size<100000);}
});
