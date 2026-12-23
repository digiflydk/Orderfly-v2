// Light design for the product and campaign pages (src/lib/website-light-products.ts): every text and
// link of the old page body is kept, production serves the same pages, and a changed source fails closed.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib');
const {loadTs}=require('../helpers/load-ts.cjs');
const {lightPage,currentHours}=loadTs('src/lib/website-light-design.ts'),{frostPage,FROST_ROUTES,FROST_PAGES,FROST_SOURCE}=loadTs('src/lib/website-frost-products.ts');
const payload=JSON.parse(zlib.gunzipSync(Buffer.concat([0,1,2].map(i=>fs.readFileSync(`preview/esmeralda/payload.json.gz.part-00${i}`)))));
// The page the light design is built from: the pinned page with the frost cards inserted.
const source=path=>{const html=Buffer.from(payload[Object.hasOwn(FROST_PAGES,path)?FROST_SOURCE:path].data,'base64').toString();return currentHours(FROST_ROUTES.has(path)?frostPage(path,html):html);};
const manifest=require('../../preview/esmeralda/manifest.json'),discovery=require('../../preview/esmeralda/production-discovery.json');
const server=loadTs('src/lib/web-design-preview-server.ts',{'../../preview/esmeralda/manifest.json':{default:manifest},'../../preview/esmeralda/production-discovery.json':{default:discovery}});
const req=(p,host)=>new Request('https://backend.internal'+p,{headers:{host,'x-forwarded-proto':'https'}});
const preview=async p=>(await server.webDesignPreviewResponse(req(p,'web.orderfly.dk'))).text();
const live=async p=>{process.env.ESMERALDA_PUBLIC_ENABLED='true';try{return await(await server.webDesignPreviewResponse(req(p,'www.esmeraldapizza.dk'))).text();}finally{delete process.env.ESMERALDA_PUBLIC_ENABLED;}};
const PAGES=['/produkter','/produkter/halal-kylling-frostpizza','/produkter/halal-pepperoni-frostpizza','/produkter/halal-sucuk-frostpizza','/produkter/halal-kebab-frostpizza','/produkter/tiramisu','/ramadan','/weekendbrunch'];
// Placeholders of the old body that the new pages leave out: empty Webflow lists, the missing-photo note
// and the resOS widget label (its link stays as the "Book bord" button).
const DROPPED=new Set(['No items found.','MENUER','Produktbillede ikke tilgængeligt','Book a table']);
const decode=s=>s.replace(/&amp;/g,'&').replace(/&quot;/g,'"');
const flat=html=>decode(html.replace(/<br\/?>/g,' ').replace(/<[^>]+>/g,' ')).replace(/\s+/g,' ').toLowerCase();
const oldBody=html=>html.slice(html.indexOf('<main'),html.indexOf('<section class="section_footer">'));
const newBody=html=>html.slice(html.indexOf('<main id="lh-main"'),html.indexOf('</main>',html.indexOf('<main id="lh-main"')));

test('every product and campaign page is in the light design with all texts and links kept, the same on both hosts',async()=>{
 for(const path of PAGES){
  const page=await preview(path),prod=source(path),before=oldBody(prod),after=newBody(page);
  assert.equal(await live(path),page,path+': production serves the same page');
  assert.ok(page.includes('<body class="body lh">')||page.includes('<body class="lh">'),path);
  assert.ok(after.length>1000&&!page.includes('class="section_footer"'),path+': old body replaced');
  const text=flat(after);
  for(const chunk of before.replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g,'').split(/<[^>]+>/).map(s=>decode(s).trim()).filter(s=>/[\p{L}\d]/u.test(s)&&!DROPPED.has(s)))
   assert.ok(text.includes(chunk.replace(/\s+/g,' ').toLowerCase()),`${path}: "${chunk}"`);
  for(const [,href] of before.matchAll(/href="([^"]+)"/g))assert.ok(after.includes(`href="${href}"`),`${path}: ${href}`);
  assert.equal(page.slice(0,page.indexOf('<body')).replace('<link rel="preload" href="/_light/oswald.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/_light/site.css?v=4">',''),prod.slice(0,prod.indexOf('<body')),path+': pinned head kept');
 }
});

test('/produkter keeps the cards for all four frost pizzas and the tiramisu, and the retailer anchors',async()=>{
 const page=newBody(await preview('/produkter'));
 for(const slug of ['halal-kylling-frostpizza','halal-pepperoni-frostpizza','halal-sucuk-frostpizza','halal-kebab-frostpizza'])
  assert.match(page,new RegExp(`<a class="lh-product-card" href="/produkter/${slug}"><img src="/_frost/${slug}.webp"`),slug);
 assert.ok(page.includes('<a class="lh-product-card lh-product-card--text" href="/produkter/tiramisu">'));
 assert.ok(page.includes('id="find-forhandler"')&&page.includes('<div id="forhandler-lokationer"'));
 assert.equal(page.split('<article class="lh-retailer">').length-1,11);
 for(const path of PAGES.slice(1,6))assert.ok(newBody(await preview(path)).includes('id="find-forhandler"'),path);
});

test('a changed source page fails closed',()=>{
 const [brunch,ramadan,tiramisu,overview]=['/weekendbrunch','/ramadan','/produkter/tiramisu','/produkter'].map(source);
 assert.throws(()=>lightPage('/weekendbrunch',brunch.replace('class="heading-style-h2 weekendbrunch-price"','class="heading-style-h2"')),/source changed/);
 assert.throws(()=>lightPage('/weekendbrunch',brunch.replace('<figure class="weekendbrunch-gallery-photo"><img src="/_assets/b88601b7058c1a51ff928bb9.jpeg"','<figure class="weekendbrunch-gallery-photo"><img src="/_assets/new.jpeg"')),/source changed/,'new gallery photos need a place');
 assert.throws(()=>lightPage('/ramadan',ramadan.replace('<div class="w-dyn-empty"><div>No items found.</div></div>','<div role="list"></div>')),/source changed/,'menus with items need a place');
 assert.throws(()=>lightPage('/produkter/tiramisu',tiramisu.replace('data-fmcg-bind="cta-text"','')),/source changed/);
 assert.throws(()=>lightPage('/produkter',overview.replace('<article class="esmeralda-retailer-location"><p class="text-size-regular">Just Halal</p>','<article class="esmeralda-retailer-location"><p>Just Halal</p>')),/source changed/);
});
