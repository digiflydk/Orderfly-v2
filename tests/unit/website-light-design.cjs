// Light design (src/lib/website-light-design.ts): live on both hosts, kept consent/SEO/scripts, own assets.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {loadTs}=require('../helpers/load-ts.cjs');
const {LIGHT_FILES,isLightRoute,lightPage}=loadTs('src/lib/website-light-design.ts');
const manifest=require('../../preview/esmeralda/manifest.json'),discovery=require('../../preview/esmeralda/production-discovery.json');
const server=loadTs('src/lib/web-design-preview-server.ts',{'../../preview/esmeralda/manifest.json':{default:manifest},'../../preview/esmeralda/production-discovery.json':{default:discovery}});
const req=(p,host)=>new Request('https://backend.internal'+p,{headers:{host,'x-forwarded-proto':'https'}});
const preview=p=>server.webDesignPreviewResponse(req(p,'web.orderfly.dk'));
const live=async p=>{process.env.ESMERALDA_PUBLIC_ENABLED='true';try{return await server.webDesignPreviewResponse(req(p,'www.esmeraldapizza.dk'));}finally{delete process.env.ESMERALDA_PUBLIC_ENABLED;}};

test('both hosts show the light homepage with rotating reviews and no reviews page',async()=>{
 const home=await (await preview('/')).text();
 assert.ok(home.includes('<body class="body lh">')&&home.includes('/_light/site.css?v=6')&&home.includes('/_light/site.js?v=6'));
 assert.match(home,/<h1 class="lh-serif">Esmeralda Pizza &amp; Restaurant<\/h1>/);
 assert.ok(home.includes('data-lh-review-section')&&home.includes('data-lh-reviews="10"')&&home.includes('data-lh-pause'));
 assert.ok(home.includes('<b>Alle dage fra kl. 15</b>')&&home.includes('199 kr.')&&!home.includes('Fredag–søndag fra kl. 15'),'the three-course menus are offered every day');
 assert.ok(!home.includes('/anmeldelser'),'no link to a reviews page');
 assert.ok(home.includes('class="esmeralda-mobile-cta lh-bar"'),'own mobile bar stops the pinned script from adding the old one');
 for(const kept of ['<link href="https://www.esmeraldapizza.dk" rel="canonical"/>','flowappz-cookie-consent-container="true"','flowappz-cookie-command="manage-settings"','application/ld+json'])assert.ok(home.includes(kept),kept);
 assert.doesNotMatch(home.slice(home.indexOf('<body')),/class="section_footer|id="es-customer-reviews/,'old body is replaced, not duplicated');
 assert.equal((await preview('/anmeldelser')).status,404);

 const prod=await live('/');assert.equal(prod.status,200);
 assert.equal(await prod.text(),home,'production serves the same light page');
 assert.equal(prod.headers.get('x-robots-tag'),null,'production stays indexable');
 assert.doesNotMatch(home,/id="es-campaign"|_reviews\/rotation\.js/,'the old homepage insertions are gone');
 assert.equal((await live('/anmeldelser')).status,404);
 assert.equal((await live('/_reviews/rotation.js')).status,404);
 assert.ok(!(await (await live('/sitemap.xml')).text()).includes('/anmeldelser'));
 for(const path of Object.keys(LIGHT_FILES))assert.equal((await live(path)).status,200,path);
});

test('every page on both hosts is light, has exactly one sticky mobile bar and no old weekend opening time',async()=>{
 const pages=Object.entries(manifest.routes).filter(([,entry])=>entry.file.endsWith('.html')).map(([path])=>path);
 assert.ok(pages.length>100);assert.deepEqual(pages.filter(path=>!isLightRoute(path)),['/book-bord'],'every page is light (/book-bord redirects)');
 for(const path of pages)for(const get of [preview,live]){const r=await get(path);if(r.status===307||r.status===308)continue;assert.equal(r.status,200,path);const html=await r.text();assert.equal(html.split('class="esmeralda-mobile-cta lh-bar"').length,2,path);assert.doesNotMatch(html,/10\.00 ?[–-] ?(22|14)|"opens":\s*"10:00"|10:00-22:00|kl\. 10\b/,path);}
});

test('light assets are served with their own type, and a changed source page fails closed',async()=>{
 for(const [path,{file,type}] of Object.entries(LIGHT_FILES)){
  const r=await preview(path);assert.equal(r.status,200,path);assert.equal(r.headers.get('content-type'),type);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()),fs.readFileSync('preview/esmeralda/light/'+file));
 }
 assert.throws(()=>lightPage('/','<html><head></head><body class="body"></body></html>'),/source changed/);
});

test('review cards are built from text only and links only go to Google Maps',()=>{
 const js=fs.readFileSync('preview/esmeralda/light/site.js','utf8');
 assert.doesNotMatch(js,/innerHTML|insertAdjacentHTML|document\.write/);
 assert.match(js,/\^https:\\\/\\\/www\\\.google\\\.com\\\/maps\\\//);
});
test('weekend opening shows 11.00–22.00 and weekend brunch 11.00–14.30, in text and structured data',async()=>{
 const contact=await (await live('/kontakt')).text();
 assert.match(contact,/Lørdag–søndag: 11\.00–22\.00/);assert.match(contact,/Mandag–fredag: 11\.00–22\.00/);assert.match(contact,/"opens":\s*"11:00"/);
 assert.match(await (await live('/weekendbrunch')).text(),/lørdag og søndag kl\. 11\.00–14\.30/);
 assert.match(await (await live('/menu')).text(),/Sa-Su 11:00-22:00/);
});
