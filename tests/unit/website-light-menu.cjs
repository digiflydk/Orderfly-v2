// Light menu pages (src/lib/website-light-menu.ts): every owned page keeps its head, text, links and
// closing scripts; production serves the same light pages; a changed source fails closed.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib');
const {loadTs}=require('../helpers/load-ts.cjs');
const {lightPage,isLightRoute,currentHours}=loadTs('src/lib/website-light-design.ts');
const manifest=require('../../preview/esmeralda/manifest.json'),discovery=require('../../preview/esmeralda/production-discovery.json');
const server=loadTs('src/lib/web-design-preview-server.ts',{'../../preview/esmeralda/manifest.json':{default:manifest},'../../preview/esmeralda/production-discovery.json':{default:discovery}});
const payload=JSON.parse(zlib.gunzipSync(Buffer.concat([0,1,2].map(i=>fs.readFileSync(`preview/esmeralda/payload.json.gz.part-00${i}`)))));
// The pinned page with today's opening hours (currentHours is the light design's only text change).
const pinned=route=>currentHours(Buffer.from(payload[route].data,'base64').toString('utf8'));
const req=(p,host)=>new Request('https://backend.internal'+p,{headers:{host,'x-forwarded-proto':'https'}});
const {WEBSITE_REDIRECTS}=loadTs('src/lib/website-redirects.ts');
const {CATEGORY_SEO,seoSource,currentChefs,withoutBlackAngus}=loadTs('src/lib/website-light-seo.ts');
const routes=Object.keys(manifest.routes).filter(r=>/^\/(pages\/menukort|menu|menu\/[^/]+|dishes\/[^/]+)$/.test(r));
// Old controls the light page replaces with its own wording, and the old pages' empty-state text (BESTL is a typo of one old order button). Text is compared
// without case, since the old buttons were in capitals. Hidden CMS slug helpers are not page text.
const REPLACED=new Set(['all','kr','BESTL','&lt; Back to Menu','Læs mere','← Tilbage til menukort','This Item Not Available',
 'Thank you! Your submission has been received!','Oops! Something went wrong while submitting the form.']);
// The pinned page without the retired "3 Retters Menu" (360 kr.) card, which starts a list item and ends where the next one starts.
const current=html=>html.split(/(?=<div role="listitem" class="(?:collection-item-3|menu-product-item) w-dyn-item">)/).map(part=>part.includes('>3 Retters Menu<')?part.replace(/>[^<]+</g,'><').replace(/ href="[^"]*"/g,''):part).join('');
const squash=s=>s.replace(/<\/?em>/g,'').replace(/\s+/g,' ');

test('the menu group owns all 88 menu, category and dish pages',()=>{
 assert.equal(routes.length,88);
 assert.equal(routes.filter(r=>r.startsWith('/dishes/')).length,75);
 assert.equal(routes.filter(r=>r.startsWith('/menu/')).length,11);
 for(const r of routes)assert.ok(isLightRoute(r),r);
 assert.equal(isLightRoute('/menu/pizza/x'),false);
});

test('every menu page keeps its head, text, prices, links and closing scripts on the test host',async()=>{
 for(const route of routes.filter(r=>!Object.hasOwn(WEBSITE_REDIRECTS,r))){
  const source=pinned(route),response=await server.webDesignPreviewResponse(req(route,'web.orderfly.dk'));
  assert.equal(response.status,200,route);
  const html=await response.text();
  assert.match(html,/<body class="[^"]*\blh">/,route);
  const today=seoSource(route,source),head=today.slice(0,today.indexOf('<body'));
  assert.equal(html.slice(0,html.indexOf('<body')).replace(/(?:<link rel="preload" href="\/_light\/[^>]*>)+<link rel="stylesheet" href="\/_light\/site\.css[^>]*>/,''),head,`${route} head`);
  const jquery=source.lastIndexOf('<script',source.indexOf('/_assets/7dd5e0f0d6218a923ffff42c.js'));
  assert.ok(html.endsWith(source.slice(jquery)),`${route} closing scripts`);
  const main=html.slice(html.indexOf('<main id="lh-main"'),html.indexOf('</main>'));
  assert.equal((main.match(/<h1[ >]/g)||[]).length,1,`${route} one h1`);
  const start=source.includes('<section class="section_home-hero">')?source.indexOf('<section class="section_home-hero">'):source.indexOf('<div class="main-wrapper');
  // The pinned carbonara text calls the dish a bolognese; seoSource corrects it.
  const old=current(withoutBlackAngus(currentChefs(source.slice(start,source.indexOf('<section class="section_footer">'))))).replaceAll('Spaghetti alla Bolognese med kalkunbacon','Spaghetti med kalkunbacon');
  const text=squash(main).toLowerCase();
  for(const chunk of old.replace(/<svg[\s\S]*?<\/svg>|<style[\s\S]*?<\/style>|<div class="menu-(?:cms|dish-slug)-helper">[^<]*<\/div>/g,'').split(/<[^>]*>/).map(t=>squash(t).trim()).filter(Boolean)){
   if(REPLACED.has(chunk))continue;
   // These categories have their own H1 and introduction (website-light-seo.cjs checks them).
   if(CATEGORY_SEO[route]&&(old.includes(`<h1 class="menu-category-heading">${chunk}</h1>`)||old.includes(`menu-category-description w-richtext"><p>${chunk}</p>`)))continue;
   assert.ok(text.includes(chunk.toLowerCase()),`${route} keeps "${chunk}"`);
  }
  for(const [,href] of old.matchAll(/href="([^"#][^"]*)"/g))assert.ok(main.includes(`href="${href}"`),`${route} keeps link ${href}`);
 }
});

test('/menu keeps the category filter markup the pinned Finsweet script and inline script use',async()=>{
 const html=await (await server.webDesignPreviewResponse(req('/menu','web.orderfly.dk'))).text();
 assert.ok(html.includes('<script async src="/_assets/8ed03d6313b46c7ca3d10f33.js"></script>'));
 assert.match(html,/<div class="w-form lh-mchips"><form fs-cmsfilter-element="filters"/);
 assert.match(html,/<button type="button" class="all-text-wrapper lh-chip" fs-cmsfilter-element="clear">/);
 assert.equal((html.match(/<label class="w-radio lh-chip"><input type="radio"/g)||[]).length,11);
 // 75 pinned dishes less the retired 360 kr. menu and the Black Angus steak, which Esmeralda does not serve.
 assert.equal((html.match(/<div role="listitem" class="w-dyn-item">/g)||[]).length,73);
 assert.match(html,/fs-cmsfilter-element="list" role="list" class="w-dyn-items/);
});

test('production serves the same light menu pages as the test host',async()=>{
 process.env.ESMERALDA_PUBLIC_ENABLED='true';
 try{
  for(const route of ['/pages/menukort','/menu','/menu/pizza','/dishes/1-margherita-v']){
   const html=await (await server.webDesignPreviewResponse(req(route,'www.esmeraldapizza.dk'))).text();
   assert.ok(html.includes('class="lh-root"'),route);
   assert.equal(html,await (await server.webDesignPreviewResponse(req(route,'web.orderfly.dk'))).text(),route);
  }
 }finally{delete process.env.ESMERALDA_PUBLIC_ENABLED;}
});

test('a menu page whose source changed fails closed',async()=>{
 for(const [route,from] of [['/pages/menukort','menu-overview-label'],['/menu','light-block'],['/menu/pizza','menu-product-price'],['/dishes/1-margherita-v','recommend-item']])
  assert.throws(()=>lightPage(route,pinned(route).replaceAll(from,'changed')),/source changed/,route);
 const shown=pinned('/dishes/1-margherita-v').replace('overview-wrapper w-condition-invisible','overview-wrapper');
 assert.throws(()=>lightPage('/dishes/1-margherita-v',shown),/allergens/);
});
