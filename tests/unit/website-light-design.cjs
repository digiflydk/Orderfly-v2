// Light design (src/lib/website-light-design.ts): test host only until LIGHT_DESIGN_PUBLIC, kept consent/SEO/scripts, own assets.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {loadTs}=require('../helpers/load-ts.cjs');
const {LIGHT_DESIGN_PUBLIC,LIGHT_FILES,isLightRoute,lightPage}=loadTs('src/lib/website-light-design.ts');
const manifest=require('../../preview/esmeralda/manifest.json'),discovery=require('../../preview/esmeralda/production-discovery.json');
const server=loadTs('src/lib/web-design-preview-server.ts',{'../../preview/esmeralda/manifest.json':{default:manifest},'../../preview/esmeralda/production-discovery.json':{default:discovery}});
const req=(p,host)=>new Request('https://backend.internal'+p,{headers:{host,'x-forwarded-proto':'https'}});
const preview=p=>server.webDesignPreviewResponse(req(p,'web.orderfly.dk'));
const live=async p=>{process.env.ESMERALDA_PUBLIC_ENABLED='true';try{return await server.webDesignPreviewResponse(req(p,'www.esmeraldapizza.dk'));}finally{delete process.env.ESMERALDA_PUBLIC_ENABLED;}};

test('the test host shows the light homepage and reviews page; production keeps the current site',async()=>{
 assert.equal(LIGHT_DESIGN_PUBLIC,false,'go-live is a separate release');
 const home=await (await preview('/')).text();
 assert.ok(home.includes('<body class="body lh">')&&home.includes('/_light/site.css?v=2')&&home.includes('/_light/site.js?v=2'));
 assert.match(home,/<h1 class="lh-serif">Esmeralda Pizza &amp; Restaurant<\/h1>/);
 assert.ok(home.includes('data-lh-review-section')&&home.includes('href="/anmeldelser"'));
 assert.ok(home.includes('class="esmeralda-mobile-cta lh-bar"'),'own mobile bar stops the pinned script from adding the old one');
 for(const kept of ['<link href="https://www.esmeraldapizza.dk" rel="canonical"/>','flowappz-cookie-consent-container="true"','flowappz-cookie-command="manage-settings"','application/ld+json'])assert.ok(home.includes(kept),kept);
 assert.doesNotMatch(home.slice(home.indexOf('<body')),/class="section_footer|id="es-customer-reviews/,'old body is replaced, not duplicated');
 const reviews=await preview('/anmeldelser');assert.equal(reviews.status,200);
 const page=await reviews.text();
 assert.ok(page.includes('<title>Anmeldelser | Esmeralda Pizza &amp; Restaurant</title>')&&page.includes('<link href="https://www.esmeraldapizza.dk/anmeldelser" rel="canonical"/>'));
 assert.ok(page.includes('data-lh-reviews="0"')&&page.includes('data-lh-more'));
 assert.equal((await preview('/anmeldelser')).headers.get('x-robots-tag'),'noindex, nofollow, noarchive');

 const prod=await (await live('/')).text();
 assert.ok(!prod.includes('body class="body lh"')&&!prod.includes('/_light/'),'production homepage is unchanged');
 assert.equal((await live('/anmeldelser')).status,404);
 assert.ok(!(await (await live('/sitemap.xml')).text()).includes('/anmeldelser'));
 for(const path of Object.keys(LIGHT_FILES))assert.equal((await live(path)).status,404,path);
});

test('every light page has exactly one sticky mobile bar',async()=>{
 const paths=Object.keys(manifest.routes).filter(isLightRoute);assert.ok(paths.length>100);
 for(const path of paths){const r=await preview(path);if(r.status===308)continue;assert.equal(r.status,200,path);const html=await r.text();assert.equal(html.split('class="esmeralda-mobile-cta lh-bar"').length,2,path);}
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
