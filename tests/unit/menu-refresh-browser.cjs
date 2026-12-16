// #756: real ordering components and cart state, with loopback-only catalog fixtures.
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const {chromium}=require('@playwright/test');
const {loadTs}=require('../helpers/load-ts.cjs');
const webpackModule=require('next/dist/compiled/webpack/webpack');webpackModule.init();
const root=process.cwd();let dir,server,browser,origin;
const pizzaSources=require('../fixtures/esmeralda-pizza-images.json');
const catalogSources=require('../fixtures/esmeralda-catalog-images.json');
const brand={id:'b',slug:'esmeralda',name:'Esmeralda Pizza',bagFee:4,adminFee:0,vatPercentage:25,logoUrl:'/image.svg'};
const location={id:'l',brandId:'b',slug:'amager',name:'Esmeralda Pizza Amager',street:'Albaniensgade 6',zipCode:'2300',city:'København S',imageUrl:'/image.svg',contactPhone:'+45 12 34 56 78',contactEmail:'amager@example.test',isActive:true,minOrder:100,deliveryFee:39,deliveryTypes:['pickup','delivery'],allowPreOrder:true,prep_time:20,delivery_time:20,openingHours:Object.fromEntries(['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].map(day=>[day,{isOpen:true,open:'00:00',close:'23:59'}]))};
const names=['Pizza','Pasta','Burgere','Sandwich','A la Carte','Salat','Forretter','Tilbehør','Dyppelse','Desserter','Børnemenu','Vand','Sodavand','Italiensk sodavand'];
const categories=names.map((categoryName,i)=>({id:'c'+i,brandId:'b',categoryName,sortOrder:i,isActive:true}));
const products=categories.flatMap((c,i)=>Array.from({length:3},(_,j)=>({id:'p'+i+'-'+j,brandId:'b',locationIds:['l'],isActive:true,productName:i===0?['Margherita','Pepperoni','Hawaii'][j]:c.categoryName+' '+(j+1),description:'Tomatsauce, mozzarella og friske råvarer.',categoryId:c.id,price:79,priceDelivery:89,imageUrl:'/image.svg',toppingGroupIds:[]})));
function file(name,code){const p=path.join(dir,name+'.js');fs.writeFileSync(p,code);return p;}
before(async()=>{
 dir=fs.mkdtempSync(path.join(os.tmpdir(),'menu-refresh-browser-'));
 const entry=file('entry',`import React from'react';import{createRoot}from'react-dom/client';import{CartProvider}from'@/context/cart-context';import{StorefrontV2Provider}from'@/context/storefront-v2-context';import{MenuHeader}from'@/components/layout/menu-header';import{DeliveryPriceProvider}from'@/context/delivery-price-context';import{MenuClient}from ${JSON.stringify(path.join(root,'src/app/[brandSlug]/[locationSlug]/menu-client.tsx'))};
 const brand=${JSON.stringify(brand)},location=${JSON.stringify(location)},products=${JSON.stringify(products)};const q=new URLSearchParams(window.location.search);if(q.has('other'))brand.slug='other';if(q.has('pickupOnly'))location.deliveryTypes=['pickup'];const mode=q.get('deliveryMethod')==='delivery'?'delivery':'pickup';
 if(q.has('catalogCutouts')){const sources=${JSON.stringify(catalogSources)};brand.id=sources[0].brandId;location.brandId=brand.id;products.forEach(p=>p.brandId=brand.id);products.push(...sources.map(source=>({...products[3],...source,displayCategoryId:'c1',price:50,priceDelivery:50})));}
 const combos=[];if(q.has('pizzaCutouts')){const source=${JSON.stringify(pizzaSources[0])};Object.assign(products[0],source,{productName:'Margherita',displayCategoryId:'c0'});brand.id=source.brandId;location.brandId=source.brandId;products.forEach(p=>p.brandId=source.brandId);combos.push({id:'cutout-menu',imageUrl:'/image.svg',brandId:source.brandId,locationIds:['l'],isActive:true,comboName:'Pizza og drik',pickupPrice:99,deliveryPrice:99,upgradeProductIds:[source.id],orderTypes:['pickup','delivery'],productGroups:[{id:'main',groupName:'Pizza',productIds:[source.id],minSelection:1,maxSelection:1},{id:'drink',groupName:'Drik',productIds:[products[3].id],minSelection:1,maxSelection:1}]});}
 const soldOut=q.has('soldOut')?['p0-1']:[];if(q.has('soldOut'))for(const [id,comboName,productIds] of [['pepperoni-menu','Pepperonimenu',['p0-1']],['pizza-menu','Pizzamenu',['p0-0','p0-1']]])combos.push({id,comboName,imageUrl:'/image.svg',brandId:'b',locationIds:['l'],isActive:true,pickupPrice:99,deliveryPrice:99,orderTypes:['pickup','delivery'],productGroups:[{id:'main',groupName:'Pizza',productIds,minSelection:1,maxSelection:1}]});
 createRoot(document.getElementById('root')).render(<StorefrontV2Provider enabled={q.has('v2')}><div data-commerce-root data-brand-slug={brand.slug} data-storefront-version={q.has('v2')?'2':undefined}><CartProvider><DeliveryPriceProvider managed={q.has('managed')}><MenuHeader brand={brand} initialLocation={location} initialNow={Date.now()}/><main><MenuClient brand={brand} location={location} initialDeliveryType={mode} initialCategories={${JSON.stringify(categories)}} initialProducts={products} initialActiveCombos={combos} initialActiveStandardDiscounts={[]} soldOutProductIds={soldOut}/></main></DeliveryPriceProvider></CartProvider></div></StorefrontV2Provider>);`);
 const aliases={
  '@/lib/time-slots':file('timing-probe',`import {calculateTimeSlots as calculate} from ${JSON.stringify(path.join(root,'src/lib/time-slots.ts'))};export function calculateTimeSlots(...args){window.fixtureSlotCalculationCount=(window.fixtureSlotCalculationCount||0)+1;return calculate(...args);}`),
  '@/context/analytics-context':file('analytics',`const trackEvent=()=>false;export const useAnalytics=()=>({trackEvent,measurementKey:'fixture'});`),
  '@/components/feedback/public-reviews-link':file('reviews','export const PublicReviewsLink=()=>null;'),
  '@/app/club-session-actions':file('club-session','export const getClubSessionProfileAction=async()=>window.fixtureClubSignedIn?{signedIn:true,firstName:"Ole",name:"Ole Hansen",email:window.fixtureClubEmail||"ole@example.test",phone:"+4512345678"}:{signedIn:false};export const getClubSessionStatusAction=async()=>({signedIn:!!window.fixtureClubSignedIn});'),
  '@/app/cart-actions':file('restore',`export const restoreCartAction=async input=>fetch('/restore',{method:'POST',body:JSON.stringify(input)}).then(r=>r.json());`),
  '@/hooks/use-toast':file('toast','export const useToast=()=>({toast:()=>{}});'),
  'next/navigation':file('navigation',`import{useMemo}from'react';export const useSearchParams=()=>useMemo(()=>new URLSearchParams(window.location.search),[]);export const usePathname=()=>window.location.pathname;export const useRouter=()=>({push:href=>location.assign(href)});`),
  'next/image':file('image',`import React from'react';export default function Image({fill,priority,style,...props}){return <img {...props} style={fill?{position:'absolute',width:'100%',height:'100%',inset:0,...style}:style}/>;}`),
  'next/link':file('link',`import React from'react';export const useLinkStatus=()=>({pending:false});export default function Link(props){return <a {...props}/>;}`),
  '@':path.join(root,'src'),
 };
 const loader=file('loader',`const ts=require(${JSON.stringify(require.resolve('typescript'))});module.exports=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;`);
 await new Promise((resolve,reject)=>webpackModule.webpack({mode:'development',devtool:false,entry,output:{path:dir,filename:'bundle.js',publicPath:'/'},resolve:{alias:aliases,extensions:['.tsx','.ts','.js'],modules:[path.join(root,'node_modules'),'node_modules']},module:{rules:[{test:/\.tsx?$/,exclude:/node_modules/,use:[loader]},{test:/menu-refresh-browser-.*\.js$/,use:[loader]}]}}).run((e,s)=>e?reject(e):s.hasErrors()?reject(Error(s.toString({all:false,errors:true}))):resolve()));
 const css=(await require('postcss')([require('tailwindcss')({...loadTs('tailwind.config.ts',{'tailwindcss-animate':{default:require('tailwindcss-animate')}}).default,content:[path.join(root,'src/**/*.{ts,tsx}')]})]).process(fs.readFileSync('src/app/globals.css','utf8'),{from:undefined})).css+'\n'+fs.readFileSync('src/styles/commerce-ui.css','utf8')+'\n'+fs.readFileSync('src/styles/storefront-v2.css','utf8')+'\n'+fs.readFileSync('src/styles/storefront-v2-checkout.css','utf8')+'\n'+fs.readFileSync('src/components/product/product-dialog-v2.css','utf8');
 server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname.endsWith('.js')){const p=path.join(dir,path.basename(url.pathname));if(fs.existsSync(p)){res.setHeader('Content-Type','application/javascript; charset=utf-8');return res.end(fs.readFileSync(p));}}
  if(url.pathname.startsWith('/images/esmeralda-v2/menu/')&&fs.existsSync('public'+url.pathname)){res.setHeader('Content-Type','image/webp');return res.end(fs.readFileSync('public'+url.pathname));}
  if(url.pathname==='/style.css'){res.setHeader('Content-Type','text/css');return res.end(css);}
  if(url.pathname==='/fonts/inter/inter-latin-wght-normal.woff2'){res.setHeader('Content-Type','font/woff2');return res.end(fs.readFileSync('public'+url.pathname));}
  if(url.pathname==='/image.svg'){res.setHeader('Content-Type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="400"><defs><linearGradient id="g"><stop stop-color="#665137"/><stop offset="1" stop-color="#28241b"/></linearGradient></defs><rect width="1000" height="400" fill="url(#g)"/><circle cx="740" cy="180" r="130" fill="#bd8c4b"/><circle cx="740" cy="180" r="110" fill="#a1442d"/></svg>');}
  if(url.pathname==='/restore'){let raw='';for await(const c of req)raw+=c;const input=JSON.parse(raw);const out=loadTs('src/lib/cart-restore.ts').restoreCartItems(input.choices,{products,combos:[],toppings:[],groups:[],discounts:[],upsells:[]},input);res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({...out,discounts:[]}));}
  if(url.pathname.startsWith('/api/')){res.setHeader('Content-Type','application/json');return res.end(url.pathname.includes('upsell')?'null':'[]');}
  res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>');
 });
 await new Promise(r=>server.listen(0,'0.0.0.0',r));origin='http://127.0.0.1:'+server.address().port;
 if(process.env.MENU_FIXTURE_ONLY){console.log('FIXTURE_URL='+origin);await new Promise(()=>{});}
 browser=await chromium.launch({headless:true,executablePath:process.env.CART_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
});
after(async()=>{await browser?.close();await new Promise(r=>server?.close(r));console.log('QA screenshots: '+dir);});
async function setup(t,width,query=''){
 const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});t.after(()=>context.close());const page=await context.newPage();page.setDefaultTimeout(8000);const errors=[];page.on('pageerror',e=>errors.push(e.message));t.after(()=>assert.deepEqual(errors,[]));await page.goto(origin+'/esmeralda/amager?deliveryMethod=pickup'+query);await page.getByRole('button',{name:'Tilføj Margherita',exact:true}).waitFor().catch(async e=>{console.log('DOM failure',await page.locator('body').innerText(),errors);await page.screenshot({path:path.join(dir,'failure-'+width+'.png')});throw e});await page.waitForFunction(()=>document.querySelector('button[aria-label="Tilføj Margherita"]')?.disabled===false);await page.evaluate(()=>document.fonts.ready);return page;
}
for(const width of [320,390,768,1280,1600])test(`menu frame, Inter, sticky navigation and cart (${width}px)`,async t=>{
 const page=await setup(t,width);const header=page.locator('[data-storefront-header]'),hero=page.locator('[data-menu-hero]'),frame=page.locator('main .storefront-frame');
 assert.ok((await hero.boundingBox()).y>=(await header.boundingBox()).height);
 assert.equal(Math.round((await hero.boundingBox()).width),Math.round((await frame.boundingBox()).width));
 assert.ok((await hero.boundingBox()).width<=1540);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.match(await page.getByRole('heading',{level:1}).evaluate(e=>getComputedStyle(e).fontFamily),/Esmeralda Inter/);
 assert.equal(await page.evaluate(()=>[...document.fonts].some(font=>font.family==='Esmeralda Inter'&&font.status==='loaded')),true);
 assert.equal(await page.getByText(/Leveringspris beregnes|Levering fra:|Minimumsbestilling:/).count(),0);
 await page.screenshot({path:path.join(dir,'menu-'+width+'.png'),fullPage:false});
 await page.getByRole('button',{name:'Tilføj Margherita',exact:true}).click();
 await header.getByRole('button',{name:'Se kurv · 1',exact:true}).click();
 const dialog=page.getByRole('dialog');await dialog.waitFor();assert.equal(await dialog.getByRole('heading',{name:'Margherita',exact:true}).count(),1);
 await dialog.getByRole('button',{name:'Tilføj én Margherita',exact:true}).click();await dialog.getByRole('button',{name:'Rediger Margherita',exact:true}).click();
 await page.getByRole('dialog').getByRole('heading',{name:'Margherita',exact:true}).waitFor();await page.getByRole('dialog').getByRole('button',{name:'Luk',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:'Til kassen',exact:true}).waitFor();await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Vis flere kategorier'}).click();
 await page.getByRole('button',{name:'Italiensk sodavand',exact:true}).click();
 const heading=page.getByRole('heading',{name:'Italiensk sodavand',exact:true});const y=(await heading.boundingBox()).y;const navBox=await page.locator('[data-storefront-categories]').boundingBox();assert.ok(y>=navBox.y+navBox.height-1,`heading ${y} below nav ${JSON.stringify(navBox)}`);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
});
test('search empty state and keyboard reset, fulfillment labels, minimum and checkout',async t=>{
 const page=await setup(t,1280,'&managed');const search=page.getByRole('searchbox',{name:'Søg i menuen'});await search.fill('nothingmatches');await page.getByRole('status').filter({hasText:'Ingen varer matcher'}).waitFor();await page.getByRole('button',{name:'Ryd menusøgning'}).click();assert.equal(await search.inputValue(),'');
 await page.getByRole('button',{name:'Levering',exact:true}).click();await page.getByText('Leveringspris beregnes i kassen').waitFor();await page.getByRole('button',{name:'Tilføj Margherita',exact:true}).click();assert.equal(await page.getByRole('complementary',{name:'Din kurv'}).getByRole('button',{name:'Til kassen'}).isEnabled(),false);
 await page.getByRole('button',{name:'Afhentning',exact:true}).click();assert.equal(await page.getByText('Leveringspris beregnes i kassen').count(),0);await page.getByRole('button',{name:'Ændre tidspunkt',exact:true}).click();await page.getByRole('dialog').waitFor();await page.getByRole('button',{name:'Gem tidspunkt',exact:true}).click();await page.getByRole('complementary',{name:'Din kurv'}).getByRole('button',{name:'Til kassen'}).click();await page.waitForURL('**/esmeralda/amager/checkout');
});
test('pickup-only and other-brand boundary',async t=>{
 const page=await setup(t,390,'&pickupOnly');assert.equal(await page.getByRole('button',{name:'Levering',exact:true}).isEnabled(),false);
 await page.goto(origin+'/other/amager?deliveryMethod=pickup&other');await page.getByRole('button',{name:'Afhentning',exact:true}).waitFor();assert.equal(await page.locator('[data-menu-refresh],[data-menu-hero]').count(),0);assert.doesNotMatch(await page.getByRole('heading',{level:1}).evaluate(e=>getComputedStyle(e).fontFamily),/Esmeralda Inter/);
});

// V2 uses the same production components and cart. Catalog and images here are
// synthetic fixtures, so these screenshots establish layout, not catalog accuracy.
for(const width of [320,390,1280])test(`V2 compact menu and product-to-cart geometry (${width}px)`,async t=>{
 const page=await setup(t,width,'&v2');
 const screenshotDir=process.env.V2_DESIGN_SCREENSHOT_DIR||dir;
 fs.mkdirSync(screenshotDir,{recursive:true});
 const take=async name=>page.screenshot({path:path.join(screenshotDir,`v2-${name}-${width}.png`),fullPage:false});
 const noOverflow=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no horizontal document overflow');
 await noOverflow();
 const header=page.locator('[data-storefront-header]');
 const firstProduct=page.locator('[data-v2-product-card]').first();
 await firstProduct.waitFor();
 assert.ok((await firstProduct.boundingBox()).y<600,'menu products appear without a large restaurant hero');
 assert.equal(await page.locator('[data-menu-hero]:visible').count(),0,'V2 removes the legacy restaurant hero');
 const add=page.getByRole('button',{name:'Tilføj Margherita',exact:true});
 assert.equal(await add.innerText(),'Tilføj');
 assert.ok(parseFloat(await add.evaluate(el=>getComputedStyle(el).borderRadius))<=10,'rectangular Add action');
 await take('menu');
 // Tilføj adds a dish without option groups directly (a2e08ce); the title still opens its details.
 await page.getByRole('button',{name:'Se Margherita',exact:true}).click();
 const product=page.getByRole('dialog');await product.getByRole('heading',{name:'Margherita',exact:true}).waitFor();
 await product.getByRole('button',{name:/Læg i pose|Tilføj til kurv/}).click();
 await product.waitFor({state:'hidden'});
 if(width>=1024){
  const sidebar=page.getByRole('complementary',{name:'Din kurv'});
  await sidebar.getByRole('heading',{name:'Margherita',exact:true}).waitFor();
  assert.equal(await sidebar.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'desktop cart has no horizontal overflow');
  await take('cart');
  await sidebar.getByRole('button',{name:'Tilføj én Margherita',exact:true}).click();
  await page.reload();await sidebar.getByRole('heading',{name:'Margherita',exact:true}).waitFor();
  await noOverflow();return;
 }
 const cartButton=page.locator('[data-v2-cart-bar]');
 await cartButton.waitFor();
 await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
 const bar=await cartButton.boundingBox();assert.ok(bar.y>=0&&bar.y+bar.height<=901,'cart action remains within viewport after scrolling');
 await noOverflow();await take('menu-scrolled');
 await cartButton.click();
 const cart=page.getByRole('dialog');await cart.getByRole('heading',{name:'Din kurv',exact:true}).waitFor();
 // Radix's entrance animation can still be translating the sheet after its
 // heading is visible. Wait for final geometry, then enforce full-height layout.
 await page.waitForFunction(()=>{const el=document.querySelector('[data-commerce-panel="cart"][data-state="open"]');if(!el)return false;const box=el.getBoundingClientRect();return box.y<=1&&box.height>=innerHeight-1;},null,{timeout:2000});
 const cartBox=await cart.boundingBox();assert.ok(cartBox.y<=1&&cartBox.height>=899,`V2 cart fills mobile viewport: ${JSON.stringify(cartBox)}`);
 assert.equal(await cart.getByRole('heading',{name:'Margherita',exact:true}).count(),1);
 assert.equal(await cart.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'cart panel has no horizontal overflow');
 const checkout=cart.getByRole('button',{name:/Til kassen|Gå til checkout|Gå til betaling/});
 await checkout.waitFor();
 const cta=await checkout.boundingBox();assert.ok(cta.y>=0&&cta.y+cta.height<=901,'cart checkout action remains in viewport');
 await take('cart');
 await cart.getByRole('button',{name:'Tilføj én Margherita',exact:true}).click();
 assert.equal(await cart.getByRole('heading',{name:'Margherita',exact:true}).count(),1);
 await cart.getByRole('button',{name:'Tilføj flere retter',exact:true}).click();
 await cart.waitFor({state:'hidden'});
 await page.reload();
 await page.getByRole('button',{name:'Tilføj Margherita',exact:true}).waitFor();
 const restored=width<1024?page.locator('[data-v2-cart-bar]'):header.getByRole('button',{name:'Se kurv · 2',exact:true});
 await restored.waitFor();assert.match(await restored.innerText(),/Se kurv · 2/,'basket survives refresh');
});

test('V2 retains restaurant information, delivery context and searchable menu',async t=>{
 const page=await setup(t,390,'&v2&managed');
 const info=page.getByRole('button',{name:'Restaurantoplysninger',exact:true});
 await info.click();
 const popup=page.getByRole('dialog',{name:'Esmeralda Pizza Amager'});await popup.waitFor();
 await popup.getByText(/Albaniensgade 6/).waitFor();
 assert.match(await popup.getByRole('link',{name:'Vis rute'}).getAttribute('href'),/google\.com\/maps\/search\/.*Albaniensgade/);
 assert.equal(await popup.locator('[data-today]').count(),1,'today is marked');
 await page.waitForTimeout(500);await page.screenshot({path:path.join(dir,'v2-info-390.png')});
 await page.setViewportSize({width:1280,height:900});await page.waitForTimeout(150);await page.screenshot({path:path.join(dir,'v2-info-1280.png')});await page.setViewportSize({width:390,height:900});
 // The day labels carry an "I dag" badge on the current weekday, so match the label row, not the exact text.
 for(const day of ['Mandag','Søndag'])assert.equal(await popup.locator('dt').filter({hasText:new RegExp('^'+day)}).count(),1,day);
 assert.equal(await popup.getByRole('link',{name:'+45 12 34 56 78'}).getAttribute('href'),'tel:+4512345678');
 assert.equal(await popup.getByRole('link',{name:'amager@example.test'}).getAttribute('href'),'mailto:amager@example.test');
 await page.keyboard.press('Escape');await popup.waitFor({state:'hidden'});
 assert.equal(await page.getByRole('region',{name:'Lokationsoplysninger'}).count(),0);
 await page.getByRole('button',{name:'Levering',exact:true}).click();
 await page.getByText('Leveringspris beregnes i kassen',{exact:true}).filter({visible:true}).waitFor();
 await page.getByRole('button',{name:'Afhentning',exact:true}).click();
 assert.equal(await page.getByText('Leveringspris beregnes i kassen',{exact:true}).filter({visible:true}).count(),0);
 const search=page.getByRole('searchbox',{name:'Søg i menuen'});
 await search.fill('nothingmatches');
 await page.getByRole('status').filter({hasText:'Ingen varer matcher'}).waitFor();
 await page.getByRole('button',{name:'Ryd menusøgning'}).click();
 await page.getByRole('button',{name:'Tilføj Margherita',exact:true}).waitFor();
});

for(const width of [390,1280,1600])test(`V2 header: one row on desktop, no burger or menu time picker, login and banner (${width}px)`,async t=>{
 const page=await setup(t,width,'&v2');
 const header=page.locator('[data-v2-menu-header]');
 assert.equal(await page.getByRole('button',{name:'Gå til menukategorier'}).count(),0,'no burger menu');
 assert.equal(await page.getByRole('button',{name:/Ændre? tidspunkt/}).count(),0,'time is chosen in checkout');
 const login=header.getByRole('link',{name:/Log ind/});assert.match(await login.getAttribute('href'),/club\/login$/);
 const pickup=await header.getByRole('button',{name:'Afhentning',exact:true}).boundingBox();
 const logo=await header.locator('.storefront-order-toolbar > a').boundingBox(),info=await header.getByRole('button',{name:'Restaurantoplysninger'}).boundingBox();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no horizontal overflow');
 assert.ok(info.x+info.width<=width,'info stays in view');
 const banner=page.locator('[data-v2-location-banner]');
 if(width>=768){
  const mid=b=>b.y+b.height/2;
  assert.ok(Math.abs(mid(pickup)-mid(logo))<12&&Math.abs(mid(info)-mid(logo))<12,'toggle, logo and actions share one row');
  assert.ok(pickup.x<logo.x&&info.x>logo.x+logo.width,'toggle left, actions right');
  assert.equal(await banner.isVisible(),true);assert.equal(Math.round((await banner.boundingBox()).height),168);
  assert.ok((await banner.boundingBox()).width<=1300.5,'desktop frame is at most 1300px');
  for(const text of ['Esmeralda Pizza Amager',/Albaniensgade 6/,/Åbningstid i dag/])assert.equal(await banner.getByText(text).first().isVisible(),true,'banner shows '+text);
  const search=await page.getByRole('searchbox',{name:'Søg i menuen'}).boundingBox(),nav=await page.getByRole('navigation',{name:'Menukategorier'}).boundingBox();
  assert.ok(search.x>nav.x,'search sits right of the categories');
  const cart=await page.locator('[data-menu-grid] > div').last().boundingBox();
  assert.ok(Math.abs(search.x-cart.x)<=1&&Math.abs(search.width-cart.width)<=1,`search matches the cart column (${search.x}/${search.width} vs ${cart.x}/${cart.width})`);
 } else {
  assert.ok(pickup.y>logo.y+logo.height-1,'mobile switch sits below the logo row');
  assert.ok(logo.x<=pickup.x+1&&info.x>logo.x+logo.width,'mobile logo sits left, actions right');
  assert.equal(await banner.isVisible(),false);
 }
});

test('V2 header says Min Club and links to the portal when the browser is signed in',async t=>{
 const context=await browser.newContext({viewport:{width:1280,height:900}});t.after(()=>context.close());
 const page=await context.newPage();await page.addInitScript(()=>{window.fixtureClubSignedIn=true;});
 await page.goto(origin+'/esmeralda/amager?deliveryMethod=pickup&v2');
 const link=page.locator('[data-v2-menu-header]').getByRole('link',{name:'Min Club'});await link.waitFor();
 assert.match(await link.getAttribute('href'),/\/club$/);
 assert.equal((await link.innerText()).trim(),'Ole','the header greets the member by first name');
 assert.equal(await page.locator('[data-v2-menu-header]').getByRole('link',{name:'Log ind'}).count(),0);
});

for(const width of [320,390,768])test(`V2 cart dock covers the viewport bottom while scrolling and resizing (${width}px)`,async t=>{
 const page=await setup(t,width,'&v2');
 // A dish without option groups goes straight into the basket from Tilføj.
 await page.getByRole('button',{name:'Tilføj Margherita',exact:true}).click();
 const dock=page.locator('[data-v2-cart-dock]');await dock.waitFor();
 assert.equal(await page.getByRole('dialog').count(),0,'direct add opens no product dialog');
 // Chromium's native CSS environment override exercises the same env() values
 // used by Safari/standalone, without replacing application styles in the fixture.
 const cdp=await page.context().newCDPSession(page);
 for(const safeBottom of [0,34]){
  await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{bottom:safeBottom}});
  for(const height of [900,670,900]){
   await page.setViewportSize({width,height});
   for(const scroll of [0,550,1800,Number.MAX_SAFE_INTEGER]){
    await page.evaluate(y=>window.scrollTo(0,y),scroll);
    await page.waitForFunction(()=>{const dock=document.querySelector('[data-v2-cart-dock]');return dock&&Math.abs(dock.getBoundingClientRect().bottom-innerHeight)<=1;});
    const geometry=await dock.evaluate(el=>{
     const box=el.getBoundingClientRect(),button=el.querySelector('[data-v2-cart-bar]').getBoundingClientRect(),style=getComputedStyle(el);
     return {position:style.position,bottom:box.bottom,left:box.left,right:box.right,height:box.height,background:style.backgroundColor,paddingBottom:parseFloat(style.paddingBottom),buttonBottom:button.bottom,
      bottomIsDock:document.elementFromPoint(innerWidth/2,innerHeight-1)===el,
      clearance:document.querySelector('[data-v2-cart-clearance]').getBoundingClientRect().height};
    });
    assert.equal(geometry.position,'fixed');
    assert.equal(geometry.left,0);assert.equal(geometry.right,width);
    assert.ok(Math.abs(geometry.bottom-height)<=1,'dock touches the current viewport bottom');
    assert.equal(geometry.paddingBottom,Math.max(12,safeBottom));
    assert.ok(Math.abs(geometry.buttonBottom-(height-Math.max(12,safeBottom)))<=1,'button remains above safe area inside dock');
    assert.equal(geometry.background,'rgb(16, 19, 18)','opaque brand surface covers under-button area');
    assert.equal(geometry.bottomIsDock,true,'scrolling menu content cannot show through below the button');
    assert.ok(geometry.clearance>=geometry.height,'menu reserves the full dock height');
   }
  }
  const lastProduct=page.locator('[data-v2-product-card]').last();
  assert.ok((await lastProduct.boundingBox()).y+(await lastProduct.boundingBox()).height<=(await dock.boundingBox()).y,'last product remains above dock at end of menu');
 }
 await page.screenshot({path:path.join(dir,`v2-cart-dock-safe-area-${width}.png`),fullPage:false});
 await page.setViewportSize({width:1280,height:900});
 assert.equal(await dock.isVisible(),false,'mobile dock remains hidden on desktop');
 await page.getByRole('complementary',{name:'Din kurv'}).getByRole('heading',{name:'Margherita',exact:true}).waitFor();
});

for(const width of [390,1280])test(`source-aware pizza image is contained in menu, dialog, cart and menu upgrade (${width}px)`,async t=>{
 const page=await setup(t,width,'&v2&pizzaCutouts');
 const asset=`/images/esmeralda-v2/menu/pizza-${pizzaSources[0].id}.webp`;
 const thumb=asset.replace(/\.webp$/, '-192.webp');
 const assertCutout=async (image,expected=thumb)=>{
  await image.waitFor();
  assert.equal(await image.getAttribute('src'),expected);
  assert.equal(await image.evaluate(e=>getComputedStyle(e).objectFit),'contain');
  await image.evaluate(e=>e.decode());
  assert.ok(await image.evaluate(e=>e.naturalWidth>0));
 };
 const productCard=page.locator('[data-v2-product-card]').filter({has:page.getByRole('button',{name:'Se Margherita',exact:true})});
 await assertCutout(productCard.locator('img[data-pizza-cutout]'));
 await page.screenshot({path:path.join(dir,`pizza-cutout-menu-${width}.png`),fullPage:false});
 await productCard.getByRole('button',{name:'Se Margherita',exact:true}).click();
 let dialog=page.getByRole('dialog');
 await assertCutout(dialog.locator('.v2-product-hero img[data-pizza-cutout]'),asset);
 assert.equal(await dialog.locator('.v2-product-hero').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(0, 0, 0)','product hero has a true black background behind transparent images');
 await page.screenshot({path:path.join(dir,`pizza-cutout-product-${width}.png`),fullPage:false});
 await dialog.getByRole('button',{name:/Læg i pose/}).click();await dialog.waitFor({state:'hidden'});
 if(width<1024){await page.locator('[data-v2-cart-bar]').click();dialog=page.getByRole('dialog');await assertCutout(dialog.locator('[data-cart-line] img[data-pizza-cutout]'));await dialog.getByRole('button',{name:'Tilføj flere retter',exact:true}).click();await dialog.waitFor({state:'hidden'});}
 else await assertCutout(page.getByRole('complementary',{name:'Din kurv'}).locator('img[data-pizza-cutout]'));
 await productCard.getByRole('button',{name:'Se Margherita',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Vælg menu/}).click();
 const combo=page.getByRole('dialog');await combo.locator('[data-pizza-cutout]').first().waitFor();
 for(const image of await combo.locator('img[data-pizza-cutout]').all())await assertCutout(image);
 await page.screenshot({path:path.join(dir,`pizza-cutout-menu-upgrade-${width}.png`),fullPage:false});
});

for(const width of [390,1280])test(`catalog cutouts display with black product background (${width}px)`,async t=>{
 const page=await setup(t,width,'&v2&catalogCutouts');
 for(const product of catalogSources){
  const card=page.locator('[data-v2-product-card]').filter({has:page.getByRole('button',{name:`Se ${product.productName}`,exact:true})});
  const image=card.locator('img[data-product-cutout]');
  assert.equal(await image.getAttribute('src'),product.asset.replace(/\.webp$/, '-192.webp'));
  assert.equal(await image.evaluate(e=>getComputedStyle(e).objectFit),'contain');
  await image.evaluate(e=>e.decode());
  await card.getByRole('button',{name:`Se ${product.productName}`,exact:true}).click();
  const dialog=page.getByRole('dialog');
  await dialog.locator('.v2-product-hero').waitFor();
  assert.equal(await dialog.locator('.v2-product-hero').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(0, 0, 0)');
  assert.equal(await dialog.locator('img[data-product-cutout]').first().getAttribute('src'),product.asset);
  assert.equal(await dialog.locator('img[data-pizza-cutout]').count(),0,'catalog cutouts are not mislabelled as pizza');
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
 }
 await page.screenshot({path:path.join(dir,`catalog-cutouts-${width}.png`),fullPage:true});
});

test('V2 menu never generates hidden time slots; legacy menu retains its visible times',async t=>{
 const v2=await setup(t,390,'&v2');
 assert.equal(await v2.evaluate(()=>window.fixtureSlotCalculationCount||0),0);
 await v2.getByRole('button',{name:'Levering',exact:true}).click();
 await v2.waitForFunction(()=>document.querySelector('button[aria-label="Tilføj Margherita"]')?.disabled===false);
 assert.equal(await v2.evaluate(()=>window.fixtureSlotCalculationCount||0),0);
 const legacy=await setup(t,390,'');
 assert.ok(await legacy.evaluate(()=>window.fixtureSlotCalculationCount>0));
 await legacy.getByRole('button',{name:'Ændre tidspunkt',exact:true}).waitFor();
});

for(const width of [320,390,768,1280])test(`confirmation header omits overlapping menu link (${width}px)`,async t=>{
 const page=await setup(t,width,'&v2');
 await page.goto(origin+'/esmeralda/amager/checkout/confirmation?v2');
 const header=page.locator('[data-storefront-header]');await header.waitFor();
 assert.equal(await header.locator('.v2-header-back').count(),0);
 assert.equal(await header.getByRole('link',{name:'Esmeralda Pizza',exact:true}).count(),1);
 assert.equal(await header.getByRole('link',{name:'Log ind',exact:true}).count(),1);
 await page.screenshot({path:path.join(dir,'confirmation-header-'+width+'.png')});
 await page.goto(origin+'/esmeralda/amager/checkout?v2');
 await page.locator('.v2-header-back').waitFor();
});

for(const width of [390,1280])test(`product link opens the linked dish once and keeps the address shareable (${width}px)`,async t=>{
 const page=await setup(t,width,'&v2');
 const params=()=>page.evaluate(()=>Object.fromEntries(new URLSearchParams(location.search)));
 // Direct campaign link: the dish opens instead of only the menu, and campaign parameters stay.
 await page.goto(origin+'/esmeralda/amager?deliveryMethod=pickup&v2&utm_source=campaign&produkt=pepperoni');
 const dialog=page.getByRole('dialog');
 await dialog.getByRole('heading',{name:'Pepperoni',exact:true}).waitFor();
 assert.equal(await dialog.count(),1,'the linked dish opens exactly one dialog');
 assert.equal((await params()).produkt,'pepperoni');
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
 assert.deepEqual(await params(),{deliveryMethod:'pickup',v2:'',utm_source:'campaign'},'closing removes only the product link');
 // Opening a dish from the menu gives the address its own shareable link.
 await page.getByRole('button',{name:'Se Hawaii',exact:true}).click();
 await page.getByRole('dialog').getByRole('heading',{name:'Hawaii',exact:true}).waitFor();
 assert.equal((await params()).produkt,'hawaii');
 await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'hidden'});
 assert.equal((await params()).produkt,undefined);
 // An unknown or removed dish leaves the customer on the menu without a stale link.
 await page.goto(origin+'/esmeralda/amager?deliveryMethod=pickup&v2&produkt=findes-ikke');
 await page.getByRole('button',{name:'Tilføj Margherita',exact:true}).waitFor();
 await page.waitForFunction(()=>!new URLSearchParams(location.search).has('produkt'));
 assert.equal(await page.getByRole('dialog').count(),0);
});

// "Udsolgt i dag": the card stays listed but greyed out and cannot be opened or added, also from search results or a
// product link; a combo stays only while it can be completed without the sold-out product, which it no longer offers.
for(const width of [390,1280])test(`sold-out product is greyed out, cannot be ordered and leaves combo choices (${width}px)`,async t=>{
 const page=await setup(t,width,'&v2&soldOut');
 const card=page.locator('article[data-sold-out]');
 assert.equal(await card.count(),1);assert.equal(await card.getAttribute('aria-disabled'),'true');
 await card.getByText('Udsolgt i dag',{exact:true}).waitFor();
 const add=page.getByRole('button',{name:'Pepperoni er udsolgt i dag',exact:true}).last();
 assert.equal(await add.isDisabled(),true);assert.equal(await page.getByRole('button',{name:'Tilføj Pepperoni',exact:true}).count(),0);
 await card.click({force:true});await page.waitForTimeout(300);assert.equal(await page.getByRole('dialog').count(),0,'the card does not open');
 const search=page.getByRole('searchbox',{name:'Søg i menuen'});await search.fill('Pepperoni');
 await page.locator('article[data-sold-out][aria-disabled="true"]').getByText('Udsolgt i dag',{exact:true}).waitFor();await search.fill('');
 assert.equal(await page.getByRole('button',{name:'Se Pepperonimenu',exact:true}).count(),0,'a combo that cannot be completed is hidden');
 await page.getByRole('button',{name:'Se Pizzamenu',exact:true}).click();
 const dialog=page.getByRole('dialog');await dialog.getByText('Margherita').first().waitFor();
 assert.equal(await dialog.getByText('Pepperoni').count(),0,'the combo no longer offers the sold-out product');
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
 await page.goto(origin+'/esmeralda/amager?deliveryMethod=pickup&v2&soldOut&produkt=pepperoni');
 await page.getByRole('button',{name:'Tilføj Margherita',exact:true}).waitFor();await page.waitForTimeout(300);
 assert.equal(await page.getByRole('dialog').count(),0,'a product link does not open a sold-out product');
});
