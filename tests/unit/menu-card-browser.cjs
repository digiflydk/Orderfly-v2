// QR menu card reader (docs/qr-menukort/offentlig-side.md): the real client component with card views
// built by the production buildMenuCardView from loopback fixtures, under the Esmeralda storefront theme.
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const {chromium}=require('@playwright/test');
const {loadTs}=require('../helpers/load-ts.cjs');
const webpackModule=require('next/dist/compiled/webpack/webpack');webpackModule.init();
const root=process.cwd();let dir,server,browser,origin;
const {buildMenuCardView}=loadTs('src/lib/menu-card/pages.ts');
const pizzaSource=require('../fixtures/esmeralda-pizza-images.json')[0];
const brandId=pizzaSource.brandId,locationId='l';
const product=(id,extra)=>({id,brandId,categoryId:'c',productName:id,description:'Tomatsauce, mozzarella og friske råvarer.',price:89,isActive:true,locationIds:[locationId],imageUrl:'/image.svg',...extra});
const products=[
 {...pizzaSource,isActive:true,locationIds:[locationId],description:'Tomatsauce og mozzarella.',price:95,allergenIds:['gluten'],translations:{en:{description:'Tomato sauce and mozzarella.'}}},
 ...Array.from({length:10},(_,i)=>product(`Pizza ${i+2}`,{price:99+i})),
 product('Salat uden foto',{imageUrl:undefined,description:'Hjertesalat, parmesan og croutons.',translations:{en:{productName:'Salad without photo'}}}),
 product('Cola',{description:'',price:0}),product('Fanta',{description:'',price:30}),product('Kildevand',{description:'',price:25,imageUrl:undefined}),
];
const card={brandId,locationId,published:true,coverProductId:pizzaSource.id,coverComboId:null,sections:[
 {id:'pizza',title:{da:'Pizza',en:'Pizzas'},productIds:products.slice(0,11).map(p=>p.id),comboIds:[]},
 {id:'salat',title:{da:'Salater',en:'Salads'},productIds:['Salat uden foto'],comboIds:[]},
 {id:'drikke',title:{da:'Drikkevarer',en:'Drinks'},productIds:['Cola','Fanta','Kildevand'],comboIds:[]},
]};
const allergens=[{id:'gluten',allergenName:'Gluten',isActive:true,translations:{en:{allergenName:'Gluten (wheat)'}}}];
const viewsFor=(list,isV2,options={},value=card)=>Object.fromEntries(['da','en'].map(language=>[language,buildMenuCardView(value,list,allergens,language,{isV2,...options})]));
// The photo variant: a brand without cutouts whose cover dish has an ordinary photo.
const views=viewsFor(products,true),photoViews=viewsFor(products.map((p,i)=>i?p:{...p,imageUrl:'/image.svg'}),false);
// The menu variant: a "Menuer" category with two Combo Deals, one of them on the cover, and a combo-only component.
const week=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
const component=product('Calzone med skinke, champignon og ekstra ost',{comboOnly:true,translations:{en:{productName:'Calzone with ham, mushrooms and extra cheese'}}});
const pizzaIds=products.slice(0,6).map(p=>p.id).concat(component.id);
const combos=[
 {id:'m1',brandId,locationIds:[locationId],comboName:'Weekendmenu for to',description:'To pizzaer og to sodavand.',pickupPrice:249,imageUrl:'/image.svg',isActive:true,activeDays:['friday','saturday','sunday'],activeTimeSlots:[{start:'15:00',end:'22:00'}],
  productGroups:[{id:'g1',groupName:'Vælg 2 pizzaer',productIds:pizzaIds},{id:'g2',groupName:'Vælg 2 sodavand',productIds:['Cola','Fanta']}]},
 {id:'m2',brandId,locationIds:[locationId],comboName:'Frokostmenu',pickupPrice:89,isActive:true,activeDays:week,activeTimeSlots:[{start:'11:00',end:'15:00'}],
  productGroups:[{id:'g',groupName:'Vælg salat',productIds:['Salat uden foto']}]},
];
const menuCard={...card,coverProductId:null,coverComboId:'m1',sections:[{id:'menuer',title:{da:'Menuer',en:'Menus'},productIds:[],comboIds:['m1','m2']},...card.sections]};
const comboOptions={combos,openingHours:Object.fromEntries(week.map(day=>[day,{isOpen:true,open:'11:00',close:'22:00'}]))};
const comboViews=viewsFor([...products,component],true,comboOptions,menuCard);
// The same card with the dish photos turned off (a classic menu card); its menu cover keeps its photo.
const plainViews=viewsFor([...products,component],true,comboOptions,{...menuCard,showImages:false});
function file(name,code){const p=path.join(dir,name+'.js');fs.writeFileSync(p,code);return p;}
before(async()=>{
 dir=fs.mkdtempSync(path.join(os.tmpdir(),'menu-card-browser-'));
 // The server page passes the language from ?lang= and the preview flag; the fixture mirrors that contract.
 const entry=file('entry',`import React from'react';import{createRoot}from'react-dom/client';import{MenuCardReader}from ${JSON.stringify(path.join(root,'src/components/menu-card/menu-card-reader.tsx'))};
 const q=new URLSearchParams(window.location.search);
 createRoot(document.getElementById('root')).render(<div data-commerce-root data-brand-slug="esmeralda" data-storefront-version="2"><MenuCardReader brandName="Esmeralda" locationName="Esmeralda Amager" preview={q.has('preview')} views={q.has('photo')?${JSON.stringify(photoViews)}:q.has('plain')?${JSON.stringify(plainViews)}:q.has('combos')?${JSON.stringify(comboViews)}:${JSON.stringify(views)}} initialLanguage={q.get('lang')==='en'?'en':'da'} languageInLink={q.has('lang')}/></div>);`);
 const loader=file('loader',`const ts=require(${JSON.stringify(require.resolve('typescript'))});module.exports=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;`);
 const cssLoader=file('css-loader','module.exports=()=>"export {};";');
 await new Promise((resolve,reject)=>webpackModule.webpack({mode:'development',devtool:false,entry,output:{path:dir,filename:'bundle.js',publicPath:'/'},resolve:{alias:{'@':path.join(root,'src')},extensions:['.tsx','.ts','.js'],modules:[path.join(root,'node_modules'),'node_modules']},module:{rules:[{test:/\.tsx?$/,exclude:/node_modules/,use:[loader]},{test:/menu-card-browser-.*entry\.js$/,use:[loader]},{test:/\.css$/,use:[cssLoader]}]}}).run((e,s)=>e?reject(e):s.hasErrors()?reject(Error(s.toString({all:false,errors:true}))):resolve()));
 const css=['src/styles/commerce-ui.css','src/styles/storefront-v2.css','src/components/menu-card/menu-card.css'].map(f=>fs.readFileSync(f,'utf8')).join('\n');
 server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/bundle.js'){res.setHeader('Content-Type','application/javascript; charset=utf-8');return res.end(fs.readFileSync(path.join(dir,'bundle.js')));}
  if(url.pathname==='/style.css'){res.setHeader('Content-Type','text/css');return res.end(css);}
  if(url.pathname.startsWith('/images/esmeralda-v2/menu/')&&fs.existsSync('public'+url.pathname)){res.setHeader('Content-Type','image/webp');return res.end(fs.readFileSync('public'+url.pathname));}
  if(url.pathname==='/image.svg'){res.setHeader('Content-Type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#665137"/><circle cx="200" cy="200" r="130" fill="#a1442d"/></svg>');}
  if(url.pathname==='/favicon.ico'){res.statusCode=204;return res.end();}
  if(url.pathname==='/fonts/inter/inter-latin-wght-normal.woff2'){res.setHeader('Content-Type','font/woff2');return res.end(fs.readFileSync('public'+url.pathname));}
  if(url.pathname!=='/'){res.statusCode=404;return res.end();}
  res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><style>body{margin:0}</style></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>');
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CART_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
});
after(async()=>{await browser?.close();await new Promise(r=>server?.close(r));console.log('QA screenshots: '+dir);});

async function open(t,{width=390,query='',locale='da-DK',reducedMotion='reduce'}={}){
 const context=await browser.newContext({viewport:{width,height:width===320?568:844},locale,reducedMotion,hasTouch:false});t.after(()=>context.close());
 const page=await context.newPage();page.setDefaultTimeout(8000);const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});t.after(()=>assert.deepEqual(errors,[]));
 await page.goto(origin+'/'+query);await page.getByRole('heading',{level:1}).waitFor();return page;
}
const noOverflow=page=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
const orderingControls=page=>page.getByRole('button',{name:/bestil|kurv|tilføj|order|cart|add to/i}).or(page.getByRole('link',{name:/bestil|kurv|order|cart/i})).count();
async function smallTargets(page){
 return page.evaluate(()=>[...document.querySelectorAll('button')].filter(b=>b.offsetParent).map(b=>({name:b.getAttribute('aria-label')||b.textContent.trim().slice(0,30),...b.getBoundingClientRect().toJSON()})).filter(b=>b.width<44||b.height<44));
}

const navNames=page=>page.locator('.mc-nav button').evaluateAll(b=>b.map(e=>e.getAttribute('aria-label')));
const nextNameFits=page=>page.locator('.mc-nav-next strong').evaluate(e=>e.scrollWidth<=e.clientWidth&&e.textContent==='Salater');
// The bottom navigation is visible at the bottom of the screen at any scroll position.
const navAtBottom=async page=>{const box=await page.locator('.mc-nav').boundingBox();return Math.round(box.y+box.height)===page.viewportSize().height;};
for(const width of [320,390])test(`full-screen cover → categories → one scrolling page per category → dish sheet at ${width}px`,async t=>{
 const page=await open(t,{width});
 assert.equal(await page.getByRole('heading',{level:1}).textContent(),'Menukort');
 assert.equal(await page.getByText('Esmeralda Amager · 3 kategorier').count(),1);
 assert.equal(await page.locator('.mc-cover-cutout').getAttribute('loading'),null,'the cover image is not lazy');
 const viewport=page.viewportSize();
 assert.ok((await page.locator('.mc-cover-cutout').boundingBox()).height>viewport.height*0.4,'the cover dish fills the screen');
 const openButton=await page.getByRole('button',{name:'Åbn menukortet'}).boundingBox();
 assert.ok(openButton.y+openButton.height>viewport.height-48,'the open button sits at the bottom');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight),true,'the cover never scrolls');
 assert.equal(await page.getByText('Your phone is in English.').count(),0);
 assert.equal(await noOverflow(page),true);assert.equal(await orderingControls(page),0);
 await page.screenshot({path:path.join(dir,`cover-${width}.png`)});

 await page.getByRole('button',{name:'Åbn menukortet'}).click();
 await page.getByRole('heading',{level:1,name:'Kategorier'}).waitFor();
 assert.deepEqual(await page.locator('.mc-section').evaluateAll(rows=>rows.map(r=>r.innerText.replace(/\s+/g,' ').trim())),['Pizza 11 retter','Salater 1 ret','Drikkevarer 3 retter']);
 assert.equal(await page.evaluate(()=>document.activeElement?.textContent),'Kategorier','focus moves to the new screen');
 assert.deepEqual(await smallTargets(page),[]);
 await page.screenshot({path:path.join(dir,`categories-${width}.png`)});

 await page.getByRole('button',{name:/^Pizza/}).click();
 const status=page.locator('.mc-bar-title p');
 await page.getByRole('heading',{level:2,name:'Pizza'}).waitFor();
 assert.equal(await status.textContent(),'1 af 3');
 assert.deepEqual(await navNames(page),['Kategorier','Forrige kategori','Næste: Salater'],'the categories button comes first, then back and forward');
 assert.equal(await page.locator('.mc-bar button').count(),0,'the top bar only names the category');
 assert.equal(await navAtBottom(page),true,'the navigation sits at the bottom of the screen');
 assert.equal(await nextNameFits(page),true,'the next category name is shown in full');
 assert.equal(await page.locator('.mc-dish').count(),11,'all pizzas are on the pizza page');
 assert.equal(await page.locator('.mc-thumb, .mc-progress, .mc-arrow').count(),0,'no page thumbnails');
 assert.equal(await page.getByRole('button',{name:'Forrige kategori'}).isDisabled(),true);
 assert.equal(await noOverflow(page),true);assert.equal(await orderingControls(page),0);
 assert.deepEqual(await smallTargets(page),[]);
 assert.equal(await page.locator('.mc-dish img').first().getAttribute('loading'),'lazy');
 assert.match(await page.locator('.mc-dish img').first().getAttribute('src'),/-192\.webp$|thumb/,'the list uses the small image');
 await page.screenshot({path:path.join(dir,`page-${width}.png`)});
 await page.mouse.wheel(0,5000);
 await page.waitForFunction(()=>scrollY>200);
 assert.equal((await page.locator('.mc-bar').boundingBox()).y,0,'the title bar stays on top while scrolling');
 assert.equal(await navAtBottom(page),true,'the navigation stays at the bottom while scrolling');
 await page.screenshot({path:path.join(dir,`page-scrolled-${width}.png`)});

 await page.getByRole('button',{name:'Kategorier'}).click();
 await page.getByRole('button',{name:'Tilbage'}).click();
 await page.getByRole('heading',{level:2,name:'Pizza'}).waitFor();
 await page.waitForFunction(()=>scrollY>200);
 assert.equal((await page.locator('.mc-bar').boundingBox()).y,0,'"Tilbage" returns to where the guest was reading');
 await page.getByRole('button',{name:'Næste: Salater'}).click();
 await page.getByRole('heading',{level:2,name:'Salater'}).waitFor();
 assert.equal(await page.evaluate(()=>document.activeElement?.textContent),'Salater','focus moves to the new category');
 assert.equal(await status.textContent(),'2 af 3');
 assert.equal(await page.evaluate(()=>scrollY),0,'a new category starts at the top');
 const stage=await page.locator('.mc-paper').boundingBox(),y=stage.y+40;
 const swipe=async(from,to)=>{await page.mouse.move(from,y);await page.mouse.down();await page.mouse.move(to,y,{steps:5});await page.mouse.up();};
 await swipe(stage.x+stage.width*0.8,stage.x+stage.width*0.2);assert.equal(await status.textContent(),'3 af 3','swipe left goes to the next category');
 await swipe(stage.x+stage.width*0.2,stage.x+stage.width*0.8);assert.equal(await status.textContent(),'2 af 3','swipe right goes back');
 assert.equal(await page.getByRole('dialog').count(),0,'a swipe never opens a dish');
 await page.keyboard.press('ArrowRight');assert.equal(await status.textContent(),'3 af 3');
 await page.keyboard.press('ArrowLeft');await page.keyboard.press('ArrowLeft');assert.equal(await status.textContent(),'1 af 3');

 const dishButton=page.locator('.mc-dish').first();
 await dishButton.click();
 const dialog=page.getByRole('dialog',{name:'1. Margherita (V)'});await dialog.waitFor();
 assert.equal(await dialog.locator('img.mc-sheet-cutout').count(),1,'cutouts are contained on the dark background');
 assert.match(await dialog.locator('img').getAttribute('src'),/pizza-.*\.webp$/);
 assert.equal(await dialog.getByText('95 kr.').count(),1);
 assert.equal(await dialog.getByText('Vegetar',{exact:true}).count(),1);
 assert.equal(await dialog.getByRole('heading',{name:'Allergener'}).count(),1);
 assert.equal(await dialog.getByText('Gluten',{exact:true}).count(),1);
 assert.deepEqual(await dialog.getByRole('button').allTextContents().then(names=>names.filter(Boolean)),['Tilbage'],'one text action, no ordering');
 assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Luk','focus moves into the sheet');
 await page.keyboard.press('Tab');await page.keyboard.press('Tab');
 assert.equal(await page.evaluate(()=>!!document.activeElement?.closest('[role=dialog]')),true,'focus stays in the sheet');
 await page.keyboard.press('ArrowRight');assert.equal(await status.textContent(),'1 af 3','arrows do not change category behind the sheet');
 await page.screenshot({path:path.join(dir,`dish-${width}.png`)});
 await page.keyboard.press('Escape');
 assert.equal(await page.getByRole('dialog').count(),0);
 assert.equal(await dishButton.evaluate(e=>e===document.activeElement),true,'focus returns to the dish');

 await page.getByRole('button',{name:'Næste: Salater'}).click();
 await page.getByRole('heading',{level:2,name:'Salater'}).waitFor();
 assert.equal(await page.locator('.mc-dish img').count(),0,'a dish without photo shows no image');
 assert.equal(await page.getByText(/Foto mangler/i).count(),0);
 await page.locator('.mc-dish').first().click();
 const salad=page.getByRole('dialog',{name:'Salat uden foto'});await salad.waitFor();
 assert.equal(await salad.locator('img').count(),0);
 assert.equal(await salad.locator('.mc-allergens').count(),0,'no allergen box without allergen information');
 assert.equal(await salad.getByText(/Allergener/).count(),0);
 await salad.getByRole('button',{name:'Tilbage'}).click();
 await page.keyboard.press('ArrowRight');
 await page.getByRole('heading',{level:2,name:'Drikkevarer'}).waitFor();
 assert.equal(await page.locator('.mc-compact .mc-dish').count(),3);
 assert.equal(await page.locator('.mc-dish-price').first().textContent(),'Inkl.');
 assert.equal(await page.getByRole('button',{name:'Næste',exact:true}).isDisabled(),true,'the last category cannot go further');
 assert.equal(await navAtBottom(page),true,'a short category still has the navigation at the bottom');
 assert.equal(await noOverflow(page),true);

 await page.getByRole('button',{name:'Kategorier'}).click();
 assert.equal(await page.locator('.mc-section[data-active]').innerText().then(t=>t.split('\n')[0]),'Drikkevarer');
 await page.getByRole('button',{name:'Tilbage'}).click();
 await page.getByRole('heading',{level:2,name:'Drikkevarer'}).waitFor();
});

for(const width of [320,390])test(`a menu shows its schedule in the list and its contents in the sheet, and can be the cover, at ${width}px`,async t=>{
 const page=await open(t,{width,query:'?combos'});
 assert.equal(await page.locator('.mc-cover-photo').getAttribute('src'),'/image.svg','the menu\'s photo is the cover');
 assert.equal(await page.getByText('Esmeralda Amager · 4 kategorier').count(),1);
 await page.getByRole('button',{name:'Åbn menukortet'}).click();
 assert.equal(await page.locator('.mc-section').first().innerText().then(t=>t.replace(/\s+/g,' ').trim()),'Menuer 2 retter');
 await page.getByRole('button',{name:/^Menuer/}).click();
 await page.getByRole('heading',{level:2,name:'Menuer'}).waitFor();
 assert.deepEqual(await page.locator('.mc-dish').evaluateAll(rows=>rows.map(r=>r.innerText.replace(/\s+/g,' ').trim())),
  ['Weekendmenu for to 249 kr. Fre–søn fra kl. 15 To pizzaer og to sodavand.','Frokostmenu 89 kr. Alle dage kl. 11–15']);
 assert.equal(await noOverflow(page),true);assert.equal(await orderingControls(page),0);
 assert.deepEqual(await smallTargets(page),[]);
 await page.screenshot({path:path.join(dir,`menus-${width}.png`)});
 await page.locator('.mc-dish').first().click();
 const dialog=page.getByRole('dialog',{name:'Weekendmenu for to'});await dialog.waitFor();
 assert.equal(await dialog.getByText('249 kr.').count(),1);
 assert.equal(await dialog.getByText('Fre–søn fra kl. 15').count(),1);
 const contents=dialog.getByRole('list',{name:'Menuen indeholder'});
 assert.deepEqual(await contents.getByRole('listitem').allInnerTexts(),[
  `Vælg 2 pizzaer: ${[...products.slice(0,6),component].map(p=>p.productName).join(' · ')}`,
  'Vælg 2 sodavand: Cola · Fanta',
 ],'one line per group with every choice, combo-only components included');
 assert.equal(await contents.evaluate(list=>[...list.children].every(li=>li.scrollWidth<=li.clientWidth&&li.getBoundingClientRect().right<=innerWidth)),true,'long lines wrap inside the sheet');
 assert.equal(await dialog.locator('.mc-allergens').count(),0);
 assert.deepEqual(await dialog.getByRole('button').allTextContents().then(names=>names.filter(Boolean)),['Tilbage'],'no ordering from the menu sheet');
 assert.equal(await noOverflow(page),true);
 await page.screenshot({path:path.join(dir,`menu-sheet-${width}.png`)});
 await dialog.getByRole('button',{name:'Tilbage'}).click();
 await page.getByRole('button',{name:'Kategorier'}).click();
 await page.getByRole('button',{name:'Skift sprog til engelsk'}).click();
 await page.getByRole('button',{name:/^Menus/}).click();
 await page.locator('.mc-dish').first().click();
 const english=page.getByRole('dialog');
 assert.equal(await english.getByText('Fri–Sun from 15:00').count(),1);
 assert.match((await english.getByRole('list',{name:'The menu includes'}).getByRole('listitem').allInnerTexts())[0],/· Calzone with ham, mushrooms and extra cheese$/,'components use their English names');
});

for(const width of [320,390])test(`a card without photos shows no dish, menu or category pictures and promises no photo, but keeps its cover, at ${width}px`,async t=>{
 const page=await open(t,{width,query:'?plain'});
 assert.equal(await page.locator('.mc-cover-photo').getAttribute('src'),'/image.svg','the cover keeps its photo');
 await page.getByRole('button',{name:'Åbn menukortet'}).click();
 await page.getByRole('heading',{level:1,name:'Kategorier'}).waitFor();
 assert.equal(await page.locator('main img, main .mc-section-image').count(),0,'categories have no pictures and no empty picture boxes');
 assert.deepEqual(await smallTargets(page),[]);
 await page.screenshot({path:path.join(dir,`plain-categories-${width}.png`)});
 for(const name of ['Menuer','Pizza','Drikkevarer']){
  await page.getByRole('button',{name:new RegExp(`^${name}`)}).click();
  await page.getByRole('heading',{level:2,name}).waitFor();
  assert.equal(await page.locator('main img').count(),0,`no dish pictures on ${name}`);
  assert.equal(await page.getByText('Tryk på en ret for detaljer').count(),1);
  assert.equal(await page.getByText(/billede/).count(),0,'the hint does not promise a photo');
  assert.equal(await noOverflow(page),true);
  if(name==='Menuer')await page.screenshot({path:path.join(dir,`plain-page-${width}.png`)});
  await page.getByRole('button',{name:'Kategorier'}).click();
 }
 await page.getByRole('button',{name:/^Menuer/}).click();
 await page.getByRole('button',{name:/^Weekendmenu for to/}).click();
 const dialog=page.getByRole('dialog',{name:'Weekendmenu for to'});await dialog.waitFor();
 assert.equal(await dialog.locator('img').count(),0,'the sheet has no picture');
 assert.equal(await dialog.getByRole('list',{name:'Menuen indeholder'}).count(),1);
 assert.deepEqual(await smallTargets(page),[]);
 await page.screenshot({path:path.join(dir,`plain-sheet-${width}.png`)});
 await dialog.getByRole('button',{name:'Tilbage'}).click();
 await page.getByRole('button',{name:'Kategorier'}).click();
 await page.getByRole('button',{name:'Skift sprog til engelsk'}).click();
 await page.getByRole('button',{name:/^Menus/}).click();
 assert.equal(await page.getByText('Tap a dish for details').count(),1);
 assert.equal(await page.locator('main img').count(),0);
});

test('the language toggle switches to English and back and keeps the category',async t=>{
 const page=await open(t);
 await page.getByRole('button',{name:'Åbn menukortet'}).click();
 await page.getByRole('button',{name:/^Salater/}).click();
 await page.getByRole('button',{name:'Kategorier'}).click();
 await page.getByRole('button',{name:'Skift sprog til engelsk'}).click();
 assert.equal(await page.locator('main').getAttribute('lang'),'en');
 assert.deepEqual(await page.locator('.mc-section').evaluateAll(rows=>rows.map(r=>r.innerText.replace(/\s+/g,' ').trim())),['Pizzas 11 dishes','Salads 1 dish','Drinks 3 dishes']);
 await page.getByRole('button',{name:'Back'}).click();
 await page.getByRole('heading',{level:2,name:'Salads'}).waitFor();
 assert.equal(await page.locator('.mc-bar-title p').textContent(),'2 of 3','the reader stays in the same category');
 await page.locator('.mc-dish').first().click();
 assert.equal(await page.getByRole('dialog',{name:'Salad without photo'}).locator('.mc-allergens').count(),0);
 await page.getByRole('dialog').getByRole('button',{name:'Back'}).click();
 await page.getByRole('button',{name:'Previous category'}).click();
 await page.locator('.mc-dish').first().click();
 const dialog=page.getByRole('dialog');
 assert.equal(await dialog.getByText('Tomato sauce and mozzarella.').count(),1);
 assert.equal(await dialog.getByRole('heading',{name:'Allergens'}).count(),1);
 assert.equal(await dialog.getByText('Gluten (wheat)').count(),1);
 assert.equal(await dialog.getByText('Vegetarian',{exact:true}).count(),1);
 await dialog.getByRole('button',{name:'Back'}).click();
 await page.getByRole('button',{name:'Next: Salads'}).click();
 await page.getByRole('button',{name:'Next: Drinks'}).click();
 assert.equal(await page.locator('.mc-dish-price').first().textContent(),'Incl.');
 await page.screenshot({path:path.join(dir,'english-390.png')});
 await page.getByRole('button',{name:'Categories'}).click();
 await page.getByRole('button',{name:'Change language to Danish'}).click();
 await page.getByRole('button',{name:'Tilbage'}).click();
 await page.getByRole('heading',{level:2,name:'Drikkevarer'}).waitFor();
});

test('a photo cover fills the whole screen under a dark toning',async t=>{
 const page=await open(t,{query:'?photo'});
 const photo=await page.locator('.mc-cover-photo').boundingBox(),viewport=page.viewportSize();
 assert.deepEqual([photo.x,photo.y,photo.width,photo.height],[0,0,viewport.width,viewport.height]);
 assert.deepEqual(await page.evaluate(()=>document.elementsFromPoint(innerWidth/2,innerHeight*0.6).map(e=>e.className).filter(c=>/mc-cover/.test(c)).slice(0,3)),['mc-cover-main','mc-screen mc-cover','mc-cover-photo'],'the toning (::before of the cover) lies over the photo, the text over the toning');
 assert.equal(await page.evaluate(()=>{const h=document.querySelector('h1').getBoundingClientRect();return document.elementFromPoint(h.x+h.width/2,h.y+h.height/2)?.tagName;}),'H1','the title lies over the toning');
 await page.screenshot({path:path.join(dir,'cover-photo-390.png')});
});

test('the slim cookie line at the top never hides the menu card controls',async t=>{
 const page=await open(t);
 // The brand layout renders the cookie banner as this fixed 56px line on the menu card (cookie-consent.tsx, bar).
 await page.evaluate(()=>{const s=document.createElement('section');s.dataset.cookieBanner='bar';s.style.cssText='position:fixed;inset:0 0 auto 0;height:56px;z-index:50;background:#fff';document.body.append(s);});
 const lang=await page.getByRole('button',{name:'Skift sprog til engelsk'}).boundingBox();assert.ok(lang.y>=56,'the language button sits below the cookie line');
 const openButton=await page.getByRole('button',{name:'Åbn menukortet'}).boundingBox();assert.ok(openButton.y+openButton.height>page.viewportSize().height-48);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight),true,'the cover still fits the screen');
 await page.getByRole('button',{name:'Åbn menukortet'}).click();
 assert.ok((await page.getByText('Vælg en kategori',{exact:false}).boundingBox()).y>=56+44,'the categories hint is not hidden');
 await page.getByRole('button',{name:/^Pizza/}).click();
 assert.equal((await page.locator('.mc-bar').boundingBox()).y,56);
 const bar=await page.locator('.mc-bar').boundingBox(),paper=await page.locator('.mc-paper').boundingBox();
 assert.ok(paper.y>=bar.y+bar.height,'the page starts below the title bar');
 assert.equal(await page.getByRole('navigation',{name:'Bladr i menukortet'}).count(),1);
 await page.mouse.wheel(0,5000);await page.waitForFunction(()=>scrollY>200);
 assert.equal((await page.locator('.mc-bar').boundingBox()).y,56,'the title bar stays below the cookie line');
 assert.equal(await navAtBottom(page),true);
 await page.screenshot({path:path.join(dir,'cookie-line-390.png')});
});

test('an English phone gets a suggestion, never an automatic switch; ?lang=en opens in English',async t=>{
 const page=await open(t,{locale:'en-US'});
 assert.equal(await page.getByRole('heading',{level:1}).textContent(),'Menukort','still Danish');
 assert.equal(await page.getByText('Your phone is in English.').count(),1);
 await page.screenshot({path:path.join(dir,'suggestion-390.png')});
 await page.getByRole('button',{name:'Luk forslag'}).click();
 assert.equal(await page.getByText('Your phone is in English.').count(),0);
 assert.equal(await page.getByRole('heading',{level:1}).textContent(),'Menukort');

 const accepted=await open(t,{locale:'en-GB'});
 await accepted.getByRole('button',{name:'Yes',exact:true}).click();
 await accepted.getByRole('button',{name:'Open the menu'}).waitFor();
 assert.equal(await accepted.getByText('Your phone is in English.').count(),0);

 const linked=await open(t,{locale:'en-US',query:'?lang=en'});
 assert.equal(await linked.getByRole('heading',{level:1}).textContent(),'Menu');
 assert.equal(await linked.getByText('Your phone is in English.').count(),0);
 const danishLink=await open(t,{locale:'en-US',query:'?lang=da'});
 assert.equal(await danishLink.getByText('Your phone is in English.').count(),0,'a language chosen in the link is respected');
});

test('preview banner, and the category change animates only without reduced motion',async t=>{
 const preview=await open(t,{query:'?preview=1'});
 assert.equal(await preview.getByRole('status').textContent(),'Forhåndsvisning – ikke publiceret');
 await preview.getByRole('button',{name:'Åbn menukortet'}).click();await preview.getByRole('button',{name:/^Pizza/}).click();
 await preview.mouse.wheel(0,5000);await preview.waitForFunction(()=>scrollY>200);
 const banner=await preview.getByRole('status').boundingBox(),bar=await preview.locator('.mc-bar').boundingBox();
 assert.equal(banner.y,0);assert.ok(bar.y>=banner.height-1,'the menu bar stays below the preview banner');
 const reduced=await open(t);
 assert.equal(await reduced.getByRole('status').count(),0);
 await reduced.getByRole('button',{name:'Åbn menukortet'}).click();await reduced.getByRole('button',{name:/^Pizza/}).click();
 await reduced.getByRole('button',{name:'Næste: Salater'}).click();
 assert.equal(await reduced.locator('.mc-paper').evaluate(e=>getComputedStyle(e).animationName),'none');
 const motion=await open(t,{reducedMotion:'no-preference'});
 await motion.getByRole('button',{name:'Åbn menukortet'}).click();await motion.getByRole('button',{name:/^Pizza/}).click();
 await motion.getByRole('button',{name:'Næste: Salater'}).click();
 assert.equal(await motion.locator('.mc-paper').evaluate(e=>getComputedStyle(e).animationName),'mc-turn-next');
});
