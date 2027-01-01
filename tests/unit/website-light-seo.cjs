// Search engine head, dish prices, noindex pages and paused campaigns (src/lib/website-light-seo.ts).
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib');
const {loadTs}=require('../helpers/load-ts.cjs');
const {DISH_PRICES,MENU_PRICE_CHANGES,NOINDEX_PATHS,CATEGORY_SEO,seoSource}=loadTs('src/lib/website-light-seo.ts');
const {WEBSITE_REDIRECTS}=loadTs('src/lib/website-redirects.ts');
const manifest=require('../../preview/esmeralda/manifest.json'),discovery=require('../../preview/esmeralda/production-discovery.json');
const server=loadTs('src/lib/web-design-preview-server.ts',{'../../preview/esmeralda/manifest.json':{default:manifest},'../../preview/esmeralda/production-discovery.json':{default:discovery}});
const payload=JSON.parse(zlib.gunzipSync(Buffer.concat([0,1,2].map(i=>fs.readFileSync(`preview/esmeralda/payload.json.gz.part-00${i}`)))));
const pinned=route=>Buffer.from(payload[route].data,'base64').toString('utf8');
const get=async p=>{process.env.ESMERALDA_PUBLIC_ENABLED='true';try{return await server.webDesignPreviewResponse(new Request('https://backend.internal'+p,{headers:{host:'www.esmeraldapizza.dk','x-forwarded-proto':'https'}}));}finally{delete process.env.ESMERALDA_PUBLIC_ENABLED;}};
const page=async p=>(await get(p)).text();
const title=html=>/<title>([^<]*)<\/title>/.exec(html)[1];
const description=html=>/<meta (?:content="([^"]*)" name="description"|name="description" content="([^"]*)")/.exec(html).slice(1).find(Boolean);
const decoded=text=>text.replace(/&amp;/g,'&');
const ld=html=>[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));

test('dish prices equal the pinned category pages apart from the listed changes, and are shown on every dish page, also in the structured data',async()=>{
 const prices={};
 for(const route of Object.keys(manifest.routes).filter(r=>r.startsWith('/menu/')))
  for(const item of pinned(route).split('<div role="listitem" class="menu-product-item w-dyn-item">').slice(1))
   prices[/href="\/dishes\/([^"]+)"/.exec(item)[1]]=Number(/menu-product-price">([^<]+)/.exec(item)[1]);
 // The sandwiches have no category page; their prices are on /menu.
 for(const [slug,name] of [['34-husets-sandwich','34. Husets sandwich'],['35-kylling-og-bacon','35. Kylling og bacon sandwich']])
  prices[slug]=Number(new RegExp(`menu-card">${name}<[\\s\\S]*?high menu-card">([^<]+)`).exec(pinned('/menu'))[1]);
 for(const path of Object.keys(WEBSITE_REDIRECTS))delete prices[path.replace('/dishes/','')];
 for(const [,from,slug] of MENU_PRICE_CHANGES['/menu/pizza']){assert.equal(prices[slug],from,slug);prices[slug]=95;}
 assert.deepEqual({...DISH_PRICES},prices);
 const dishes=Object.keys(manifest.routes).filter(r=>r.startsWith('/dishes/')&&!Object.hasOwn(WEBSITE_REDIRECTS,r));
 for(const path of dishes){
  const html=await page(path),item=ld(html).find(data=>data['@type']==='MenuItem');
  assert.ok(html.includes(`<span class="lh-price">${DISH_PRICES[path.slice(8)]} kr.</span>`),path);
  assert.equal(item.offers.price,DISH_PRICES[path.slice(8)],path);assert.equal(item.url,'https://www.esmeraldapizza.dk'+path);
 }
});

test('pizza 2-4 cost 95 kr. and the steak burger 139 kr. on every page that shows them, also in the structured data',async()=>{
 const card=(html,name)=>Number(new RegExp(`>${name}</h[23]>[\\s\\S]*?<span class="lh-price">(\\d+) kr\\.`).exec(html)[1]);
 const [menu,pizza,burger,home]=await Promise.all(['/menu','/menu/pizza','/menu/burger','/'].map(page));
 const offers=new Map(JSON.stringify(ld(menu)).match(/"name":"[^"]+","description":"[^"]*","image":"[^"]*","offers":\{"@type":"Offer","price":"\d+"/g).map(text=>[/"name":"([^"]+)"/.exec(text)[1],Number(/"price":"(\d+)"/.exec(text)[1])]));
 for(const name of ['2. Stenovnspizza Italiana','3. Stenovnspizza Hawaii','4. Stenovnspizza Pepperoni'])assert.deepEqual([card(menu,name),card(pizza,name),offers.get(name)],[95,95,95],name);
 assert.deepEqual([card(menu,'41. Steak Burger'),card(burger,'41. Steak Burger'),offers.get('Steak Burger')],[139,139,139]);
 assert.equal(card(home,'Pepperoni'),95);
 assert.equal(card(pizza,'1. Stenovnspizza Margherita \\(V\\)'),79);assert.equal(card(pizza,'5. Stenovnspizza Romana'),105);
 assert.throws(()=>seoSource('/menu/pizza',pinned('/menu/pizza').replace('menu-product-price">99<','menu-product-price">98<')),/menu price/);
});

test('drinks and dips are noindex and not in the sitemap; every other page stays indexable',async()=>{
 const drinks=['/menu/drikkevarer','/menu/dyppelse'].flatMap(route=>[...new Set([...pinned(route).matchAll(/href="(\/dishes\/[^"]+)"/g)].map(m=>m[1]))]);
 assert.deepEqual([...NOINDEX_PATHS].sort(),[...drinks,'/dishes/parmesan-baeger'].sort());
 const sitemap=await page('/sitemap.xml');
 for(const path of NOINDEX_PATHS){const r=await get(path);assert.equal(r.status,200);assert.equal(r.headers.get('x-robots-tag'),'noindex',path);assert.ok(!sitemap.includes(`${path}<`),path);}
 for(const path of ['/','/menu','/menu/pizza','/dishes/4-pepperoni','/ramadan','/weekendbrunch','/bordbooking']){assert.equal((await get(path)).headers.get('x-robots-tag'),null,path);assert.ok(sitemap.includes(`<loc>https://www.esmeraldapizza.dk${path==='/'?'':path}</loc>`),path);}
 assert.ok(!sitemap.includes('/book-bord<'));
});

test('home, category and campaign pages have one short, unique title and description, repeated in the share tags',async()=>{
 const titles=new Set();
 for(const path of ['/','/ramadan','/weekendbrunch',...Object.keys(CATEGORY_SEO)]){
  const html=await page(path),head=html.slice(0,html.indexOf('</head>'));
  for(const once of ['<title>','name="description"','property="og:title"','property="og:description"','rel="canonical"'])assert.equal(head.split(once).length,2,`${path} ${once}`);
  assert.ok(decoded(title(head)).length<=65,`${path} title ${decoded(title(head)).length}`);assert.ok(decoded(description(head)).length<=160,`${path} description ${decoded(description(head)).length}`);
  assert.ok(head.includes(`<meta content="${title(head)}" property="og:title"/>`)&&head.includes(`<meta content="${description(head)}" property="og:description"/>`),path);
  titles.add(title(head));assert.equal(html.split('<h1').length,2,path);
 }
 assert.equal(titles.size,11);
 const home=await page('/');
 assert.ok(home.includes('ved køb fra 60 kr.')&&!home.includes('køb fra 100 kr.'));
});

test('category pages and /ramadan tell search engines their place on the site and the questions shown on the page',async()=>{
 for(const [route,trail] of [...Object.entries(CATEGORY_SEO).map(([route,{h1}])=>[route,['Forside','Menukort',h1]]),['/ramadan',['Forside','Ramadan 2027']]]){
  const html=await page(route),graph=ld(html).find(data=>data['@graph'])['@graph'],crumbs=graph[0].itemListElement;
  assert.deepEqual(crumbs.map(c=>c.name),trail,route);assert.equal(crumbs.at(-1).item,'https://www.esmeraldapizza.dk'+route);
  const shown=[...html.matchAll(/<summary><h3>([^<]+)<\/h3><\/summary><div class="lh-faq__a"><p>(.*?)<\/p>/g)].map(m=>[m[1],m[2]]);
  assert.deepEqual((graph[1]?.mainEntity??[]).map(q=>[q.name,q.acceptedAnswer.text]),shown,route);
 }
 const ramadan=await page('/ramadan');
 for(const tag of ['property="og:image"','name="twitter:image"'])assert.equal(ramadan.split(tag).length,2,tag);
});

test('the retired 360 kr. menu is not on the menu pages',async()=>{
 for(const route of ['/menu','/menu/a-la-carte'])assert.doesNotMatch(await page(route),/3 Retters Menu<|360 kr/,route);
});

test('category texts match the pinned dishes they describe',async()=>{
 const dishes=route=>[...pinned(route).matchAll(/menu-product-price">([^<]+)/g)].map(m=>Number(m[1]));
 for(const [route,count,from] of [['/menu/pizza',19,79],['/menu/pasta',9,89],['/menu/burger',4,99]]){
  assert.equal(dishes(route).length,count,route);assert.equal(Math.min(...dishes(route)),from,route);
  assert.ok(CATEGORY_SEO[route].title.includes(`fra ${from} kr.`),route);
 }
 for(const [route,{h1,intro}] of Object.entries(CATEGORY_SEO)){const html=await page(route);assert.ok(html.includes(`>${h1}</h1>`)&&html.includes(intro),route);
  for(const [,href] of intro.matchAll(/href="([^"]+)"/g))assert.equal((await get(href)).status,200,href);}
});

test('the pasta page guides to all nine dishes with its own questions, and no page calls the carbonara a bolognese',async()=>{
 const pasta=await page('/menu/pasta'),guide=pasta.slice(pasta.indexOf('id="lh-pasta-h"'));
 for(const [,href] of pinned('/menu/pasta').matchAll(/href="(\/dishes\/[^"]+)"/g))assert.ok(guide.includes(`href="${href}"`),href);
 assert.match(guide,/fra 89 kr\. for Spaghetti alla Bolognese til 135 kr\. for Penne al Filetto/);
 for(const path of ['/menu','/menu/pasta','/dishes/25-spaghetti-alla-carbonara']){const html=await page(path);assert.ok(html.includes('Spaghetti med kalkunbacon')&&!html.includes('Bolognese med kalkunbacon'),path);}
});

test('the pizza, burger and steak pages have a guide with working links and today\'s prices',async()=>{
 for(const [route,id] of [['/menu/pizza','pizza'],['/menu/burger','burger'],['/menu/a-la-carte','steak']]){
  const html=await page(route),guide=html.slice(html.indexOf(`id="lh-${id}-h"`),html.indexOf('</main>'));
  assert.ok(html.includes(`id="lh-${id}-h"`)&&guide.includes('Spørgsmål og svar'),route);
  for(const [,href] of guide.matchAll(/href="(\/[^"]+)"/g))assert.equal((await get(href)).status,200,href);
  for(const [,src] of guide.matchAll(/src="(\/[^"]+)"/g))assert.equal((await get(src)).status,200,src);
 }
 const [home,burger]=await Promise.all(['/','/menu/burger'].map(page));
 assert.match(burger,/<title>Burger på Amager \|/);assert.match(burger,/<h1[^>]*>\s*Burger på Amager\s*<\/h1>/);
 assert.match(home,/<title>Pizza på Amager \|/);assert.match(home,/<h2[^>]*>Din restaurant på Amager til pizza, pasta, burger og steak<\/h2>/);
 const homeText=home.split('<footer')[0];
 for(const path of ['/menu/pizza','/menu/burger','/menu/pasta','/menu/a-la-carte'])assert.ok(homeText.includes(`<a href="${path}">`),path);
 assert.ok((await page('/menu/burger')).includes(`Steak Burger med oksemørbrad koster ${DISH_PRICES['41-steak-burger']} kr.`));
});

test('structured data places the restaurant at Albaniensgade 6 on every page that has a position',async()=>{
 let found=0;
 for(const path of Object.keys(manifest.routes).filter(r=>manifest.routes[r].file.endsWith('.html')&&!Object.hasOwn(WEBSITE_REDIRECTS,r)))
  for(const [,lat,lng] of (await page(path)).matchAll(/"latitude": ([\d.]+),\s*"longitude": ([\d.]+)/g)){found++;assert.deepEqual([lat,lng],['55.66309','12.6156'],path);}
 assert.equal(found,3);
});

test('the homepage and the menu pages link to the halal page in their text',async()=>{
 for(const path of ['/','/menu/pizza','/menu/pasta','/menu/a-la-carte','/menu/burger'])assert.ok((await page(path)).split('<footer')[0].includes('<a href="/halal-restaurant-amager">'),path);
});

test('every page names today\'s chefs, Susan and Dev, and no page the former Italian chef',async()=>{
 for(const path of Object.keys(manifest.routes).filter(r=>manifest.routes[r].file.endsWith('.html')&&!Object.hasOwn(WEBSITE_REDIRECTS,r)))
  assert.doesNotMatch(await page(path),/Antonio|taliensk(?:e)? kok\b/,path);
 const faq=await page('/faq');
 for(const text of ['<p>Vores kokke, Susan og Dev, og resten af køkkenteamet tilbereder','Susan, Dev og resten af teamet serverer pizza','<p>Susan, Dev og resten af Esmeraldas køkkenteam'])assert.ok(faq.includes(text),text);
 assert.ok((await page('/')).includes('Vores kokke, Susan og Dev, bager'));assert.ok((await page('/om-esmeralda-pizza')).includes('viderefører vores kokke, Susan og Dev, de klassiske'));
 assert.ok((await page('/menu')).includes('lavet af vores kokke Susan og Dev med råvarer'));
});

test('no page names the Black Angus steak, which Esmeralda does not serve (owner, 2027-01-01)',async()=>{
 const {lightPage}=loadTs('src/lib/website-light-design.ts');
 const paths=[...new Set([...Object.keys(manifest.routes).filter(r=>manifest.routes[r].file.endsWith('.html')&&!Object.hasOwn(WEBSITE_REDIRECTS,r)),...[...(await page('/sitemap.xml')).matchAll(/<loc>https:\/\/www\.esmeraldapizza\.dk([^<]*)<\/loc>/g)].map(m=>m[1]||'/'),'/sitemap.xml'])];
 for(const path of paths){const r=await get(path);assert.equal(r.status,200,path);assert.doesNotMatch(await r.text(),/angus/i,path);}
 const steaks=await page('/menu/a-la-carte'),home=await page('/');
 for(const slug of ['43-entrecote','45-oksemorbrad','44-kyllingefilet-2-stk','rodspaettefilet'])assert.ok(steaks.includes(`<a class="lh-mitem" href="/dishes/${slug}">`),slug);
 assert.ok(home.includes('<img src="/_assets/c01787bb3b14d2dd5688257d.avif" alt="Grillet entrecote fra Esmeralda"')&&home.includes(`<span class="lh-price">${DISH_PRICES['43-entrecote']} kr.</span>`));
 const offer=ld(await page('/om-esmeralda-pizza')).flatMap(data=>data['@graph']??data).find(data=>data['@type']==='Restaurant').makesOffer[0].itemOffered;
 assert.deepEqual([offer.name,offer.image],['Entrecote','https://www.esmeraldapizza.dk/_assets/c01787bb3b14d2dd5688257d.avif']);
 assert.ok(!ld(await page('/menu')).some(data=>JSON.stringify(data).includes('Angus')));
 assert.throws(()=>lightPage('/faq',pinned('/faq').replace('Esmeralda Burger med frisk','Black Angus Burger med frisk')),/Black Angus/);
});

test('ramadan has no old menus, prices or dates, brunch is on hold, and /menu marks up no rating',async()=>{
 const ramadan=await page('/ramadan'),brunch=await page('/weekendbrunch'),menu=await page('/menu');
 assert.doesNotMatch(ramadan,/17\. februar|19\. marts|"Menu 1"|"price"|seks forskellige/);assert.match(ramadan,/omkring den 8\. februar/);assert.match(ramadan,/menuer til ramadan 2027 er ikke klar endnu/);assert.doesNotMatch(ramadan.slice(ramadan.indexOf('id="lh-main"'),ramadan.indexOf('</main>')),/\d+ kr\.?/);
 assert.doesNotMatch(brunch,/115 kr|149 kr\. pr\. tallerken|18\.10\.2026/);assert.match(brunch,/holder pause/);
 assert.ok(!menu.includes('aggregateRating'));assert.equal(ld(menu)[0]['@type'],'Restaurant');
});

test('a changed head fails closed',()=>{
 assert.throws(()=>seoSource('/',pinned('/').replace('</title>','')),/source changed/);
 assert.throws(()=>seoSource('/menu',pinned('/menu').replace('"aggregateRating"','"rating"')),/source changed/);
});

test('structured data points to the right Google profile, order and booking pages with current prices',async()=>{
 for(const path of Object.keys(manifest.routes).filter(r=>manifest.routes[r].file.endsWith('.html')&&!Object.hasOwn(WEBSITE_REDIRECTS,r)))
  assert.doesNotMatch(await page(path),/15944159392771879762|order\.site|\/bookbord/,path);
 const about=ld(await page('/om-esmeralda-pizza')).flatMap(data=>data['@graph']??data).find(data=>data['@type']==='Restaurant');
 assert.equal(about.hasMap,'https://www.google.com/maps?cid=16377112298739895398');assert.ok(about.sameAs.includes(about.hasMap));
 assert.deepEqual(about.potentialAction.map(a=>a.target.urlTemplate),['https://esmeralda.dully.io/','https://www.esmeraldapizza.dk/bordbooking']);
 assert.deepEqual(about.makesOffer.map(o=>Number(o.itemOffered.offers.price)),['43-entrecote','39-esmeralda-burger','7-rocco','24-spaghetti-alla-bolognese'].map(slug=>DISH_PRICES[slug]));
 assert.throws(()=>seoSource('/kontakt',pinned('/kontakt').replaceAll('order.site','x.site')),/seo fact/);
});
