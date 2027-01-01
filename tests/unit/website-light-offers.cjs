// Offer pages and the homepage hero schedule (src/lib/website-light-offers.ts): /3-retters-menu and /pizza-pazza are
// served on both hosts with their own SEO head, are in the sitemap, and the homepage shows Pizza Pazza on Monday
// and Tuesday (Copenhagen time) and the three-course menu on the other days.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');
const {homeOffer,offerPage,OFFER_PAGES}=loadTs('src/lib/website-light-offers.ts');
const {LANDING_PAGES}=loadTs('src/lib/website-light-landing.ts');
const {lightPage}=loadTs('src/lib/website-light-design.ts');
const manifest=require('../../preview/esmeralda/manifest.json'),discovery=require('../../preview/esmeralda/production-discovery.json');
const server=loadTs('src/lib/web-design-preview-server.ts',{'../../preview/esmeralda/manifest.json':{default:manifest},'../../preview/esmeralda/production-discovery.json':{default:discovery}});
const req=(p,host)=>new Request('https://backend.internal'+p,{headers:{host,'x-forwarded-proto':'https'}});
const live=async p=>{process.env.ESMERALDA_PUBLIC_ENABLED='true';try{return await server.webDesignPreviewResponse(req(p,'www.esmeraldapizza.dk'));}finally{delete process.env.ESMERALDA_PUBLIC_ENABLED;}};
const head=html=>html.slice(0,html.indexOf('</head>'));
const count=(html,text)=>html.split(text).length-1;

test('all offer and landing pages are served on both hosts with their own title, description, canonical, image and structured data',async()=>{
 for(const [path,offer] of Object.entries(OFFER_PAGES)){
  for(const response of [await live(path),await server.webDesignPreviewResponse(req(path,'web.orderfly.dk'))]){
   assert.equal(response.status,200,path);
   const html=await response.text(),h=head(html);
   assert.equal(count(h,'<title>'),1);assert.ok(h.includes(`<title>${offer.title}</title>`),path);
   assert.ok(h.includes(`<meta content="${offer.description}" name="description"/>`),path);
   assert.ok(h.includes(`<link href="https://www.esmeraldapizza.dk${path}" rel="canonical"/>`),path);
   assert.equal(count(h,'rel="canonical"'),1,path);
   for(const tag of ['property="og:image"','name="twitter:image"'])assert.ok(h.includes(`<meta content="https://www.esmeraldapizza.dk${offer.image}" ${tag}/>`),path+tag);
   assert.doesNotMatch((h.match(/<title>[^<]*<\/title>|<meta [^>]*>|<link [^>]*rel="canonical"[^>]*>/g)||[]).join(''),/brunch/i,path);
   const ld=JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(h)[1]);
   assert.deepEqual(ld['@graph'].map(node=>node['@type']),['BreadcrumbList','FAQPage']);
   assert.equal(ld['@graph'][0].itemListElement[1].item,'https://www.esmeraldapizza.dk'+path);
   assert.deepEqual(ld['@graph'][1].mainEntity.map(q=>q.name),offer.faq.map(([q])=>q.replace(/&amp;/g,'&')));
   // Every FAQ answer in the structured data is also visible on the page.
   for(const [q,a] of offer.faq)assert.ok(html.includes(`<h3>${q}</h3>`)&&html.includes(`<p>${a}</p>`),q);
   assert.equal(count(html,'<h1 '),1,path);assert.equal(count(html,'<nav class="esmeralda-mobile-cta'),1,path);
   assert.ok(html.includes('<body class="lh">\n<div class="lh-root">'),path);
  }
 }
});

test('offer facts: Pizza Pazza names the six pizzas and where it applies; the three-course page prices and booking',async()=>{
 const pazza=await (await live('/pizza-pazza')).text(),three=await (await live('/3-retters-menu')).text();
 for(const [name,href] of [['1. Margherita (V)','/dishes/1-margherita-v'],['2. Italiana','/dishes/italiana'],['3. Hawaii','/dishes/3-hawaii'],['4. Pepperoni','/dishes/4-pepperoni'],['5. Romana','/dishes/5-romana'],['9. Pollo Speciale','/dishes/9-pollo-speciale']])
  assert.ok(pazza.includes(`<a href="${href}">${name}</a>`),name);
 assert.equal(count(pazza,'<span class="lh-price">59 kr.</span>'),6);
 // No crossed-out "before" prices: the normal prices are on the menu pages.
 assert.ok(!pazza.includes('<s>'));
 assert.ok(pazza.includes('Gælder ikke ved levering')&&pazza.includes('Afhentning og i restauranten'));
 assert.ok(three.includes('<p class="lh-kicker">Med pizza eller pasta</p><p class="lh-offer__price lh-serif">149 kr.</p>')&&three.includes('<p class="lh-kicker">Med entrecote</p><p class="lh-offer__price lh-serif">199 kr.</p>')&&three.includes('<strong>Menu 199 kr.:</strong> entrecote med pommes frites og sauce')&&three.includes('Kun i restauranten ved bordbooking')&&three.includes('href="/bordbooking"'));
 assert.ok(three.includes('src="/_campaign/3-retter-hero.webp"'));
 for(const file of ['3-retter-hero','pizza-pazza','italiensk-restaurant','takeaway','halal','glutenfri','pasta','steak-fries']){const image=await live(`/_campaign/${file}.webp`);assert.equal(image.status,200,file);assert.equal(image.headers.get('content-type'),'image/webp',file);}
});

test('landing pages: short unique head, working links, in the sitemap and linked from every footer',async()=>{
 const paths=Object.keys(LANDING_PAGES),sitemap=await (await live('/sitemap.xml')).text(),home=await (await live('/')).text(),heads=new Set();
 assert.equal(paths.length,8);
 for(const path of paths){
  const offer=LANDING_PAGES[path],text=value=>value.replace(/&amp;/g,'&');
  assert.ok(text(offer.title).length<=70&&text(offer.description).length<=160,path);heads.add(offer.title).add(offer.description);
  assert.ok(sitemap.includes(`<loc>https://www.esmeraldapizza.dk${path}</loc>`)&&(path.startsWith('/en/')?LANDING_PAGES['/en'].main:home.slice(home.indexOf('<footer'))).includes(`href="${path}"`),path);
  assert.doesNotMatch(offer.main,/brunch|øl\b|vin\b|cocktail(?<!mocktail)/i,path);
  for(const [,href] of offer.main.matchAll(/href="(\/[^"]*)"/g))assert.equal((await live(href)).status,200,href);
 }
 assert.equal(heads.size,16);
 // The gluten-free page warns about flour in the kitchen, also in the answer search engines show.
 const gluten=LANDING_PAGES['/glutenfri-pizza-amager'];
 assert.match(gluten.main,/ikke love, at den er helt fri for spor af gluten/);assert.match(gluten.faq.find(([q])=>q.includes('cøliaki'))[1],/spor af gluten/);
});

test('the English pages are marked as English, linked with their Danish page, and warn about gluten',async()=>{
 for(const [da,en] of [['/italiensk-restaurant-amager','/en'],['/glutenfri-pizza-amager','/en/gluten-free-pizza-copenhagen'],['/halal-restaurant-amager','/en/halal-restaurant-copenhagen']]){
  for(const path of [da,en]){const h=head(await (await live(path)).text());
   for(const [lang,href] of [['da',da],['en',en]])assert.ok(h.includes(`<link href="https://www.esmeraldapizza.dk${href}" hreflang="${lang}" rel="alternate"/>`),path+lang);}
  assert.ok(LANDING_PAGES[en].main.includes('Questions and answers')&&!LANDING_PAGES[en].main.includes('Spørgsmål'),en);
  // The whole page is English, also the header and footer, apart from the link to the Danish homepage; the cookie box after them is Danish.
  const html=await (await live(en)).text(),danish=await (await live(da)).text(),shell=html.slice(html.indexOf('<div class="lh-root">'),html.indexOf('</footer>')).replace('>På dansk<','><').replaceAll('København','');
  assert.match(html,/<html [^>]*lang="en"/);assert.doesNotMatch(shell.replace(/<[^>]*>/g,' '),/[æøåÆØÅ]|\b(og|bord|Bestil|Kontakt|Alle|Adresse|Tlf|Menukort|Produkter)\b/,en);
  assert.match(danish,/<html [^>]*lang="da-DK"/);assert.ok(danish.includes('>In English<')&&danish.includes('>Kontakt os<'),da);
 }
 const gluten=LANDING_PAGES['/en/gluten-free-pizza-copenhagen'];
 assert.match(gluten.main,/cannot guarantee that the pizza is free from traces of gluten/);assert.match(gluten.faq.find(([q])=>q.includes('coeliacs'))[1],/traces of gluten/);
 assert.doesNotMatch(LANDING_PAGES['/en'].main,/partner|cooperat/i);
});

test('the homepage hero shows Pizza Pazza on Monday and Tuesday in Copenhagen and the three-course menu otherwise',()=>{
 const pazza=at=>homeOffer(new Date(at)).includes('href="/pizza-pazza"');
 const three=at=>homeOffer(new Date(at)).includes('href="/3-retters-menu"');
 // Monday, Tuesday, Monday 00:30 local (Sunday in UTC), Monday 00:30 summer time.
 for(const at of ['2026-12-28T10:00:00Z','2026-12-29T10:00:00Z','2026-12-27T23:30:00Z','2026-07-05T22:30:00Z'])assert.ok(pazza(at)&&!three(at),at);
 // Wednesday, Sunday, Wednesday 00:30 local (Tuesday in UTC), Wednesday 00:30 summer time.
 for(const at of ['2026-12-30T10:00:00Z','2026-12-27T10:00:00Z','2026-12-29T23:30:00Z','2026-07-07T22:30:00Z'])assert.ok(three(at)&&!pazza(at),at);
});

test('homepage links the offer pages from the strip, offer cards, hero and footer',async()=>{
 const source=Buffer.from(JSON.parse(require('node:zlib').gunzipSync(Buffer.concat([0,1,2].map(i=>require('node:fs').readFileSync(`preview/esmeralda/payload.json.gz.part-00${i}`)))))['/'].data,'base64').toString();
 for(const at of ['2026-12-28T10:00:00Z','2026-12-30T10:00:00Z']){
  const home=lightPage('/',source,new Date(at));
  assert.ok(home.includes('<a href="/3-retters-menu">3 retter fra 149 kr. pr. person</a>')&&home.includes('<a class="lh-btn lh-btn--dark" href="/pizza-pazza">Se Pizza Pazza</a>'));
  assert.ok(home.includes('<li><a href="/3-retters-menu">3 retters menu</a></li><li><a href="/pizza-pazza">Pizza Pazza</a></li>'));
  assert.ok(!home.includes('59 kr.*'));
  assert.ok(home.includes('<a class="lh-btn" href="/3-retters-menu">Se 3-retters menuen</a>'));
 }
});

test('a changed source head fails closed instead of serving the wrong SEO',()=>{
 assert.throws(()=>offerPage('/pizza-pazza','<html><head><title>x</title></head><body></body></html>'),/Light design source changed/);
});
