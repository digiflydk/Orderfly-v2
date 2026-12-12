// Frost pizzas (src/lib/website-frost-products.ts): Sucuk and Kebab pages, cards on /produkter, matching pack photos, images and sitemap.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {loadTs}=require('../helpers/load-ts.cjs');
const {FROST_PAGES,FROST_IMAGES,frostPage}=loadTs('src/lib/website-frost-products.ts');
const manifest=require('../../preview/esmeralda/manifest.json'),discovery=require('../../preview/esmeralda/production-discovery.json');
const server=loadTs('src/lib/web-design-preview-server.ts',{'../../preview/esmeralda/manifest.json':{default:manifest},'../../preview/esmeralda/production-discovery.json':{default:discovery}});
const req=p=>new Request('https://backend.internal'+p,{headers:{host:'www.esmeraldapizza.dk','x-forwarded-proto':'https'}});
const get=async p=>{process.env.ESMERALDA_PUBLIC_ENABLED='true';try{return await server.webDesignPreviewResponse(req(p));}finally{delete process.env.ESMERALDA_PUBLIC_ENABLED;}};
const facts={'/produkter/halal-sucuk-frostpizza':['Halal Sucuk Frostpizza','hvidløgspølse af kylling og oksekød','350 g','/produkter/halal-kebab-frostpizza'],
 '/produkter/halal-kebab-frostpizza':['Halal Kebab Frostpizza','halal oksekebab','360 g','/produkter/halal-sucuk-frostpizza']};

test('Sucuk and Kebab product pages are served with their own name, toppings, image and canonical address',async()=>{
 assert.deepEqual(Object.keys(FROST_PAGES),Object.keys(facts));
 for(const [path,[name,topping,weight,related]] of Object.entries(facts)){
  const r=await get(path);assert.equal(r.status,200,path);
  const html=await r.text();
  assert.match(html,new RegExp(`<h1[^>]*>${name}</h1>`));
  assert.ok(html.includes(`<title>${name} | Esmeralda Pizza Amager`));
  assert.ok(html.includes(`<link href="https://www.esmeraldapizza.dk${path}" rel="canonical"/>`));
  assert.ok(html.includes(`src="/_frost/${path.split('/').pop()}.webp"`));
  assert.ok(html.includes(topping)&&html.includes(weight)&&html.includes(`href="${related}"`),path);
  assert.doesNotMatch(html,/[Pp]epperoni|1d619fe8e9187d8e424d8748/,'nothing left of the Pepperoni source page');
 }
 assert.throws(()=>frostPage('/produkter/halal-sucuk-frostpizza','<html></html>'),/source changed/);
});

test('/produkter names all four varieties and lists the Sucuk and Kebab cards after Pepperoni',async()=>{
 const html=await(await get('/produkter')).text();
 assert.ok(html.includes('<img src="/_frost/produkter-hero.webp" loading="lazy" alt="Esmeralda halal frostpizza: Kylling, Pepperoni, Sucuk og Kebab"'),'hero shows all four pizzas');
 assert.ok(!html.includes('d52e8d371c3dc2422e85a6c0'),'old Pepperoni + Kylling hero is gone');
 assert.ok(html.includes('i fire varianter – Kylling, Pepperoni, Sucuk og Kebab – samt'));
 assert.ok(html.includes('halal frostpizza med kylling, pepperoni, sucuk og kebab samt tiramisu'),'meta description');
 const at=href=>html.indexOf(`<a href="${href}" data-wf-mark="product-card-link"`);
 assert.ok(at('/produkter/halal-pepperoni-frostpizza')>0&&at('/produkter/halal-pepperoni-frostpizza')<at('/produkter/halal-sucuk-frostpizza')&&at('/produkter/halal-sucuk-frostpizza')<at('/produkter/halal-kebab-frostpizza'));
});

test('all four frost pizzas show the matching pack photos instead of the old pinned ones',async()=>{
 const slugs=['halal-kylling-frostpizza','halal-pepperoni-frostpizza','halal-sucuk-frostpizza','halal-kebab-frostpizza'];
 assert.deepEqual(Object.values(FROST_IMAGES).sort(),[...slugs,'produkter-hero'].map(s=>s+'.webp').sort());
 const overview=await(await get('/produkter')).text();
 for(const slug of slugs){
  assert.ok(overview.includes(`<img src="/_frost/${slug}.webp"`),slug);
  const page=await(await get('/produkter/'+slug)).text();
  assert.equal(page.split(`/_frost/${slug}.webp`).length-1,3,slug+': hero, og:image and twitter:image');
 }
 for(const html of [overview,await(await get('/produkter/halal-pepperoni-frostpizza')).text(),await(await get('/produkter/halal-kylling-frostpizza')).text()])
  assert.doesNotMatch(html,/1d619fe8e9187d8e424d8748|ee644668d34abc0a9ca173c9/);
});

test('frost images are served same-origin and both pages are in the sitemap',async()=>{
 for(const [route,file] of Object.entries(FROST_IMAGES)){
  const r=await get(route),bytes=Buffer.from(await r.arrayBuffer());
  assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/webp');
  assert.ok(bytes.equals(fs.readFileSync('preview/esmeralda/frost/'+file))&&bytes.length<250000,route);
 }
 const sitemap=await(await get('/sitemap.xml')).text();
 for(const path of Object.keys(facts))assert.ok(sitemap.includes(`<loc>https://www.esmeraldapizza.dk${path}</loc>`),path);
 assert.equal((await get('/produkter/halal-falafel-frostpizza')).status,404);
});
