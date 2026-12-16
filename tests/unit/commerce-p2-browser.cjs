// Only #67 P2 storefront interactions, against synthetic data and actual React components.
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const {chromium,expect}=require('@playwright/test');
const {loadTs}=require('../helpers/load-ts.cjs');
const webpackModule=require('next/dist/compiled/webpack/webpack');webpackModule.init();
const root=process.cwd();let dir,server,browser,origin,restoreReads=0,optionReads=0,optionFailures=0;
const {restoreCartItems}=loadTs('src/lib/cart-restore.ts');
const {defaultTexts}=loadTs('src/lib/cookie-texts.ts');
const brand={id:'b',slug:'fixture',name:'Fixture Pizza',bagFee:4,adminFee:0,vatPercentage:25,logoUrl:'/image.png'};
const location={id:'l',brandId:'b',slug:'restaurant',name:'Fixture Restaurant',isActive:true,minOrder:0,deliveryFee:20,deliveryTypes:['pickup','delivery'],allowPreOrder:true,prep_time:20,delivery_time:20,openingHours:Object.fromEntries(['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].map(day=>[day,{isOpen:true,open:'12:00',close:'22:00'}]))};
const product={id:'p',brandId:'b',locationIds:['l'],isActive:true,productName:'Fixture Pizza',description:'Tomat og ost',categoryId:'native-pizza',displayCategoryId:'__virtual_menu__',price:75,priceDelivery:80,imageUrl:'/image.png',toppingGroupIds:['g']};
const products=[product,{...product,id:'drink',productName:'Fixture Soda',description:'Kold drik',price:25,priceDelivery:30,toppingGroupIds:[]},{...product,id:'water',productName:'Fixture Water',price:25,priceDelivery:30,toppingGroupIds:[]}];
const combo={id:'combo',brandId:'b',locationIds:['l'],isActive:true,imageUrl:'/image.png',comboName:'Pizza og drik',description:'Pizza og valgfri drik',pickupPrice:90,deliveryPrice:100,upgradeProductIds:['p'],orderTypes:['pickup','delivery'],activeDays:[],activeTimeSlots:[],productGroups:[{id:'pizza-group',groupName:'Pizza',productIds:['p'],minSelection:1,maxSelection:1},{id:'drink-group',groupName:'Drik',productIds:['drink','water'],minSelection:1,maxSelection:1}]};
const fixtureUpsell=(id,offer,trigger,discountType='none',discountValue=0)=>({id,brandId:'b',locationIds:['l'],orderTypes:['pickup','delivery'],isActive:true,activeDays:[],activeTimeSlots:[],upsellName:id,offerType:'product',offerProductIds:[offer],offerCategoryIds:[],triggerConditions:[{type:'product_in_cart',referenceId:trigger}],discountType,discountValue});
const fixtureUpsells=[fixtureUpsell('u-required','p','drink'),fixtureUpsell('u','drink','p'),fixtureUpsell('first','drink','p'),fixtureUpsell('second','water','drink','percentage',20)];
const groups=[{id:'g',locationIds:['l'],groupName:'Ekstra',minSelection:0,maxSelection:2},{id:'required',locationIds:['l'],groupName:'Bund',minSelection:1,maxSelection:1}];
const toppings=[{id:'t',groupId:'g',locationIds:['l'],isActive:true,isDefault:true,toppingName:'Ost',price:5},{id:'bacon',groupId:'g',locationIds:['l'],isActive:true,isDefault:false,toppingName:'Bacon',price:10},{id:'dressing',groupId:'g',locationIds:['l'],isActive:true,isDefault:false,toppingName:'Dressing',price:5},{id:'base',groupId:'required',locationIds:['l'],isActive:true,isDefault:false,toppingName:'Tynd bund',price:0}];
const capGroups=Array.from({length:51},(_,i)=>({id:`cap-g-${i}`,locationIds:['l'],groupName:`Cap group ${i}`,minSelection:0,maxSelection:2}));
capGroups.push({id:'cap-radio',locationIds:['l'],groupName:'Cap radio',minSelection:0,maxSelection:1});
const capToppings=capGroups.slice(0,51).map((group,i)=>({id:`cap-t-${i}`,groupId:group.id,locationIds:['l'],isActive:true,isDefault:true,toppingName:`Default ${i}`,price:1}));
capToppings.push({id:'cap-r-1',groupId:'cap-radio',locationIds:['l'],isActive:true,toppingName:'Radio 1',price:1});
function fixture(name,code){const file=path.join(dir,name+'.js');fs.writeFileSync(file,code);return file;}
before(async()=>{
 dir=fs.mkdtempSync(path.join(os.tmpdir(),'commerce-p2-browser-'));
 const navigation=fixture('navigation',`import {useState,useEffect,useMemo} from 'react';
 const original=history.replaceState.bind(history);history.replaceState=(...args)=>{original(...args);window.dispatchEvent(new Event('fixture-navigation'));};
 export function useSearchParams(){const [search,setSearch]=useState(location.search);useEffect(()=>{const update=()=>setSearch(location.search);window.addEventListener('fixture-navigation',update);window.addEventListener('popstate',update);return()=>{window.removeEventListener('fixture-navigation',update);window.removeEventListener('popstate',update);};},[]);return useMemo(()=>new URLSearchParams(search),[search]);}
 export const usePathname=()=>location.pathname;export const useParams=()=>({brandSlug:'fixture',locationSlug:'restaurant'});export const useRouter=()=>({push:href=>location.assign(href)});`);
 const entry=fixture('entry',`import React,{useEffect,useState} from 'react';import{createRoot}from'react-dom/client';
 import {StorefrontV2Provider} from '@/context/storefront-v2-context';
 import {StorefrontCatalog} from '@/context/storefront-catalog';
 import {Header} from '@/components/layout/header';
 import {StorefrontOverviewView} from '@/components/superadmin/storefront-overview';
 import LandingClient from ${JSON.stringify(path.join(root,'src/app/brand-site/m3pizza/landing-client.tsx'))};
 import {MenuClient} from ${JSON.stringify(path.join(root,'src/app/[brandSlug]/[locationSlug]/menu-client.tsx'))};
 import {AnalyticsDashboardClient} from ${JSON.stringify(path.join(root,'src/components/superadmin/analytics-dashboard-client.tsx'))};
 import {ToppingConditionEditor} from ${JSON.stringify(path.join(root,'src/components/superadmin/topping-condition-editor.tsx'))};
 import DeliveryMethodModal,{openDeliveryModal} from ${JSON.stringify(path.join(root,'src/components/modals/DeliveryMethodModal.tsx'))};
 import {ProductDialog} from ${JSON.stringify(path.join(root,'src/components/product/product-dialog.tsx'))};
 import {CartProvider,useCart} from ${JSON.stringify(path.join(root,'src/context/cart-context.tsx'))};
 import {AnalyticsProvider} from ${JSON.stringify(path.join(root,'src/context/analytics-context.tsx'))};
 const brand=${JSON.stringify(brand)},location=${JSON.stringify(location)},products=${JSON.stringify(products)},combo=${JSON.stringify(combo)};
 if(new URLSearchParams(window.location.search).has('many-upsells'))for(let i=0;i<8;i++)products.push({...products[1],id:'extra-'+i,productName:'Extra drink '+i,isPopular:true});
 if(new URLSearchParams(window.location.search).get('minimum'))location.minOrder=100;
 if(new URLSearchParams(window.location.search).get('upsell')==='required')products[0].toppingGroupIds=['required'];
 const capGroups=${JSON.stringify(capGroups)},capToppings=${JSON.stringify(capToppings)};
 const capProduct={...products[0],id:'cap-product',productName:'Cap Product',toppingGroupIds:capGroups.map(group=>group.id)};
 function Debug(){const cart=useCart();return <pre id="cart-state" style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify({ready:cart.cartReady,count:cart.itemCount,mode:cart.deliveryType,total:cart.checkoutTotal,firstItemTotal:cart.cartItems[0]?.itemTotal,firstItemQuantity:cart.cartItems[0]?.quantity,toppingIds:cart.cartItems[0]?.toppings.map(topping=>topping.id)||[],comboModifiers:cart.cartItems[0]?.comboSelections?.flatMap(group=>group.products.flatMap(product=>product.modifiers||[]))||[]})}</pre>;}
 const conditionalGroups=['size','regular','family','drink'].map(id=>({id,locationIds:['l'],groupName:id,minSelection:id==='size'||id==='drink'?1:0,maxSelection:1}));
 const conditionalToppings=[['alm','size',0],['fam','size',60],['menu','size',30],['cheese','regular',10],['family-cheese','family',20],['cola','drink',0]].map(([id,groupId,price])=>({id,groupId,price,toppingName:id,isActive:true,locationIds:['l'],isDefault:id==='alm'||id==='cola'}));
 const conditionalProduct={...products[0],toppingGroupIds:conditionalGroups.map(g=>g.id),toppingGroupConditions:{regular:['alm'],family:['fam'],drink:['menu']}};
 function EditorFixture(){const [rules,setRules]=useState({});return <><ToppingConditionEditor groups={conditionalGroups} toppings={conditionalToppings} value={rules} onChange={setRules}/><pre id="rules">{JSON.stringify(rules)}</pre></>;}
 function ConditionalFixture(){const cart=useCart();useEffect(()=>cart.setCartContext(brand,location,{deliveryType:'pickup',discounts:[]}),[]);return <><ProductDialog product={conditionalProduct} isOpen={true} setIsOpen={()=>{}} allToppingGroups={conditionalGroups} allToppings={conditionalToppings}/><Debug/></>;}
 function ProductV2Fixture(){const cart=useCart();const [open,setOpen]=useState(true);useEffect(()=>cart.setCartContext(brand,location,{deliveryType:'pickup',discounts:[]}),[]);const item={...products[0],toppingGroupIds:new URLSearchParams(window.location.search).has('required')?['required','g']:['g']};return <StorefrontV2Provider enabled><div data-commerce-root data-brand-slug="esmeralda" data-storefront-version="2"><StorefrontCatalog products={products} combos={[combo]} soldOut={new Set()}><ProductDialog product={item} isOpen={open} setIsOpen={setOpen} allToppingGroups={${JSON.stringify(groups)}} allToppings={${JSON.stringify(toppings)}}/><Debug/></StorefrontCatalog></div></StorefrontV2Provider>;}
 function ToppingCapFixture(){const cart=useCart();useEffect(()=>cart.setCartContext(brand,location,{deliveryType:'pickup',discounts:[]}),[]);return <><ProductDialog product={capProduct} isOpen={true} setIsOpen={()=>{}} allToppingGroups={capGroups} allToppings={capToppings}/><Debug/></>;}
 import {BrandTracking} from '@/components/brand-tracking';
 function ConsentFixture(){const [events,setEvents]=useState([]);useEffect(()=>{const original=window.fetch;window.fetch=(url,options)=>{if(url==='/api/analytics/collect')setEvents(previous=>[...previous,JSON.parse(options.body)]);return original(url,options);};return()=>{window.fetch=original;};},[]);const consent=statistics=>{localStorage.setItem('orderfly_cookie_consent',JSON.stringify({statistics}));window.dispatchEvent(new Event('orderfly:consent'));};return <aside><button onClick={()=>consent(true)}>Allow analytics</button><button onClick={()=>consent(false)}>Reject analytics</button><pre id="funnel-events">{JSON.stringify(events)}</pre></aside>;}
 function DashboardFixture(){const [count,setCount]=useState(1);const data={totals:{sessions:2,measuredPurchasingSessions:1,view_menu:2,view_product:1,add_to_cart:1,start_checkout:1,click_purchase:1,payment_succeeded:count,revenue_paid:count*100},daily:[],byLocation:[],attribution:[],dataQualityWarnings:[]};return <><button onClick={()=>setCount(7)}>Receive refreshed report</button><AnalyticsDashboardClient initialData={data} locations={[]} searchParams={{dateFrom:'2026-09-01',dateTo:'2026-09-11',counting:'events'}}/></>;}
 const mode=new URLSearchParams(window.location.search).get('deliveryMethod')==='delivery'?'delivery':'pickup';
 createRoot(document.getElementById('root')).render(window.location.pathname==='/brand-header'?<Header brand={new URLSearchParams(window.location.search).has('no-logo')?{...brand,slug:'other-brand',name:'Another very long restaurant brand name for narrow screens',logoUrl:null}:brand}/>:window.location.pathname==='/website-admin-fixture'?<StorefrontOverviewView brands={[{id:'b',name:'Fixture Pizza',brandStatus:'active',href:'/fixture',canEditBrand:false,locations:[{id:'l',name:'Restaurant',active:true,href:'/fixture/restaurant'},{id:'off',name:'Closed location',active:false,href:'/fixture/closed'}]}]}/>:window.location.pathname==='/dashboard-fixture'?<DashboardFixture/>:window.location.pathname==='/condition-editor'?<EditorFixture/>:window.location.pathname==='/landing'?<LandingClient brand={brand} location={location} products={products} discounts={[]} config={null}/>:<AnalyticsProvider brand={brand}>{new URLSearchParams(window.location.search).has('tracking')&&<BrandTracking brand={{...brand,ga4MeasurementId:'G-FIXTURE',metaPixelId:'123456'}}/>}<ConsentFixture/><CartProvider>{window.location.pathname==='/product-v2'?<ProductV2Fixture/>:window.location.pathname==='/conditional'?<ConditionalFixture/>:window.location.pathname==='/topping-cap'?<ToppingCapFixture/>:window.location.pathname==='/location-picker'?<div data-commerce-root data-brand-slug="esmeralda"><button onClick={()=>openDeliveryModal({brandSlug:new URLSearchParams(window.location.search).get('brand')||'esmeralda',locationSlug:'restaurant',location})}>Vælg restaurant</button><DeliveryMethodModal/></div>:<><StorefrontV2Provider enabled={new URLSearchParams(window.location.search).has('v2')}><MenuClient brand={brand} location={location} initialProducts={products} initialDeliveryType={mode} initialCategories={[{id:'__virtual_menu__',categoryName:'Menu',isActive:true,brandId:'b'}]} initialActiveCombos={[combo]} initialActiveStandardDiscounts={[]}/></StorefrontV2Provider><Debug/></>}</CartProvider></AnalyticsProvider>);`);
 const loader=fixture('ts-loader',`const ts=require(${JSON.stringify(require.resolve('typescript'))});module.exports=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;`);
 const aliases={
  '@/app/superadmin/analytics/cust-funnel/actions':fixture('funnel-actions','export const runAggregationForDates=async()=>({success:true});'),
  '@/components/superadmin/FiltersBar':fixture('filter-bar','export const FiltersBar=()=>null;'),
  '@/app/club-session-actions':fixture('club-session','export const getClubSessionProfileAction=async()=>window.fixtureClubSignedIn?{signedIn:true,firstName:"Ole",name:"Ole Hansen",email:window.fixtureClubEmail||"ole@example.test",phone:"+4512345678"}:{signedIn:false};export const getClubSessionStatusAction=async()=>({signedIn:!!window.fixtureClubSignedIn});'),
  '@/app/cart-actions':fixture('cart-action',`export async function restoreCartAction(data){return fetch('/restore',{method:'POST',body:JSON.stringify(data)}).then(r=>r.json());}`),
  '@/lib/data/brand-location':fixture('brand-action','export const getBrandBySlug=async()=>null;'),
  '@/app/superadmin/upsells/actions':fixture('upsells','export const getActiveUpsellForCart=async()=>null;export const incrementUpsellConversion=async()=>{};'),
  '@/hooks/use-toast':fixture('toast','export const useToast=()=>({toast:(message)=>{window.lastCartToast=message;}});'),
  'next/navigation':navigation,
  'next/image':fixture('image',`import React from'react';export default function Image({fill,priority,...props}){return <img {...props}/>;}`),
  'next/link':fixture('link',`import React from'react';export const useLinkStatus=()=>({pending:false});export default function Link(props){return <a {...props}/>;}`),
  '@':path.join(root,'src'),
 };
 await new Promise((resolve,reject)=>webpackModule.webpack({mode:'development',plugins:[new webpackModule.webpack.DefinePlugin({'process.env.NEXT_PUBLIC_RELEASE_SHA':JSON.stringify('local')})],devtool:false,entry,output:{path:dir,filename:'bundle.js',publicPath:'/'},resolve:{alias:aliases,extensions:['.tsx','.ts','.js'],modules:[path.join(root,'node_modules'),'node_modules']},module:{rules:[{test:/\.tsx?$/,exclude:/node_modules/,use:[loader]},{test:/commerce-p2-browser-.*\.js$/,use:[loader]}]}}).run((err,stats)=>err?reject(err):stats.hasErrors()?reject(Error(stats.toString({all:false,errors:true}))):resolve()));
 const postcss=require('postcss'),tailwind=require('tailwindcss');
 const css=(await postcss([tailwind({...loadTs('tailwind.config.ts',{'tailwindcss-animate':{default:require('tailwindcss-animate')}}).default,content:[path.join(root,'src/**/*.{ts,tsx}')]})]).process(fs.readFileSync(path.join(root,'src/app/globals.css'),'utf8'),{from:undefined})).css;
 server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/tracking/frame'){res.setHeader('Content-Type','text/html');return res.end(loadTs('src/lib/brand-tracking-frame.ts').BRAND_TRACKING_DOCUMENT);}
  if(url.pathname.endsWith('.js')){const file=path.join(dir,path.basename(url.pathname));if(fs.existsSync(file)){res.setHeader('Content-Type','application/javascript; charset=utf-8');return res.end(fs.readFileSync(file));}}
  if(url.pathname==='/style.css'){res.setHeader('Content-Type','text/css');return res.end(css+'\n'+fs.readFileSync(path.join(root,'src/styles/commerce-ui.css'),'utf8')+'\n'+fs.readFileSync(path.join(root,'src/styles/storefront-v2.css'),'utf8')+'\n'+fs.readFileSync(path.join(root,'src/components/product/product-dialog-v2.css'),'utf8'));}
  if(url.pathname==='/image.png'){res.setHeader('Content-Type','image/png');return res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l1YAAAAASUVORK5CYII=','base64'));}
  res.setHeader('Content-Type','application/json');
  if(url.pathname==='/restore'){restoreReads++;let raw='';for await(const c of req)raw+=c;const input=JSON.parse(raw);
   // The server prices the basket from the same catalog and campaigns the page offers (an offer line is repriced at once, #972).
   const required=new URL(req.headers.referer||'http://localhost').searchParams.get('upsell')==='required';
   const catalogProducts=required?[{...product,toppingGroupIds:['required']},...products.slice(1)]:products;
   return res.end(JSON.stringify({...restoreCartItems(input.choices,{products:catalogProducts,combos:[combo],toppings,groups,discounts:[],upsells:fixtureUpsells},input),discounts:[]}));}
  if(url.pathname==='/api/public/product-options'){optionReads++;if(optionFailures-->0){res.statusCode=503;return res.end('{}');}return res.end(JSON.stringify({toppings,groups}));}
  if(url.pathname==='/api/public/cookie-texts')return res.end(JSON.stringify(defaultTexts));
  if(url.pathname==='/api/public/upsell') {
   const mode=new URL(req.headers.referer||'http://localhost').searchParams.get('upsell');
   if(mode==='hang')return;
   let raw='';for await(const chunk of req)raw+=chunk;const input=JSON.parse(raw);
   if(mode==='required')return res.end(JSON.stringify(input.cartItems.some(i=>i.id==='drink') && !input.cartItems.some(i=>i.id==='p')?{upsell:{id:'u-required',upsellName:'En pizza til?',discountType:'none'},products:[products[0]]}:null));
   return res.end(JSON.stringify(mode==='active' && input.cartItems.some(i=>i.id==='p') && !input.cartItems.some(i=>i.id==='drink') ? {upsell:{id:'u',upsellName:'Til din pizza',discountType:'none'},products:[products[1]]}:null));
  }
  if(url.pathname==='/api/public/allergens')return res.end('[]');
  if(url.pathname==='/api/analytics/collect'){res.statusCode=204;return res.end();}
  res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;
 if(process.env.COMMERCE_FIXTURE_ONLY){console.log('FIXTURE_URL='+origin);await new Promise(()=>{});}
 browser=await chromium.launch({headless:true,executablePath:process.env.CART_CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
});
after(async()=>{await browser?.close();await new Promise(resolve=>server?.close(resolve));if(dir)fs.rmSync(dir,{recursive:true,force:true});});
async function setup(t,width,route){const context=await browser.newContext({viewport:{width,height:900}});t.after(()=>context.close());await context.addCookies([{name:'orderfly_cookie_consent',value:encodeURIComponent(JSON.stringify({consent_version:defaultTexts.consent_version,statistics:false})),url:origin}]);const page=await context.newPage();page.setDefaultTimeout(6000);const errors=[];page.on('pageerror',error=>errors.push(error.message));t.after(()=>assert.deepEqual(errors,[]));await page.goto(origin+route);return page;}
for(const width of [1280,390])test(`P2 landing order CTAs and delivery choice navigate to the canonical native restaurant (${width})`,async t=>{
 const page=await setup(t,width,'/landing');
 assert.equal(await page.getByText('Spar 25 %',{exact:true}).count(),0);assert.equal(await page.getByText('Gratis levering',{exact:true}).count(),0);assert.equal(await page.getByText('M3Point',{exact:true}).count(),0);
 await page.getByRole('button',{name:'Bestil nu',exact:true}).first().click();
 await page.getByRole('button',{name:'Leverer til mig',exact:false}).click();
 await page.waitForURL('**/fixture/restaurant?deliveryMethod=delivery');
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state')?.textContent||'{}').ready);
 assert.equal(new URL(page.url()).pathname,'/fixture/restaurant');
});
for(const width of [1280,390])test(`P2 menu search, options retry/cache and fulfillment survive reload (${width})`,async t=>{
 // Product options retry one transient failure automatically (683cb40); fail both attempts so the
 // customer-facing "Prøv igen" retry is still exercised.
 restoreReads=0;optionReads=0;optionFailures=2;
 const page=await setup(t,width,'/fixture/restaurant?deliveryMethod=pickup');
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state')?.textContent||'{}').ready);
 assert.equal(restoreReads,0,'empty initial cart reuses server props');
 await page.getByRole('searchbox',{name:'Søg i menuen'}).fill('soda');
 assert.equal(await page.getByRole('button',{name:'Tilføj Fixture Pizza'}).count(),0);
 await page.getByRole('button',{name:'Tilføj Fixture Soda'}).waitFor({state:'attached'});
 assert.equal(await page.getByRole('button',{name:'Tilføj Fixture Soda'}).count(),1);
 await page.getByRole('searchbox').press('Escape');
 await page.getByRole('button',{name:'Tilføj Fixture Pizza'}).click();
 await page.getByRole('alert').getByRole('button',{name:'Prøv igen'}).click();
 await page.getByRole('dialog').waitFor();
 assert.equal(await page.getByRole('dialog').locator('details, summary, [role="separator"]').count(),0);
 assert.equal(await page.getByRole('dialog').getByRole('heading',{name:'Ekstra',exact:true}).count(),1);
 assert.equal(await page.getByRole('checkbox',{name:/Ost/}).isChecked(),true);
 const panel=page.locator('[data-commerce-panel="options"]');
 await panel.evaluate(async node=>{await Promise.all(node.getAnimations().map(a=>a.finished.catch(()=>{})));});
 const bounds=await panel.boundingBox();assert.ok(bounds.y>=0&&bounds.y+bounds.height<=901,'options fit viewport');
 if(width<640)assert.ok(Math.abs(bounds.y+bounds.height-900)<2,'mobile options open at bottom');
 else assert.ok(Math.abs(bounds.y+bounds.height/2-450)<2,'desktop options are vertically centered');
 const row=page.locator('[data-option-row]').filter({hasText:'Ost'});
 await row.getByText(/kr\./).click();assert.equal(await page.getByRole('checkbox',{name:/Ost/}).isChecked(),false,'price area toggles exactly once');
 await row.getByText('Ost',{exact:true}).click();assert.equal(await page.getByRole('checkbox',{name:/Ost/}).isChecked(),true,'label toggles exactly once');
 const cta=page.getByRole('dialog').getByRole('button',{name:/Add to cart|Tilføj til kurv/i});
 const optionRows=page.getByRole('dialog').locator('[data-option-row]');
 assert.equal(await optionRows.count(),3);
 const rowBoxes=await optionRows.evaluateAll(nodes=>nodes.map(node=>{const box=node.getBoundingClientRect();return {top:box.top,bottom:box.bottom,height:box.height};}));
 assert.ok(rowBoxes.every(box=>box.height>=43&&box.height<=45),'option rows keep a compact 44px touch target');
 assert.ok(rowBoxes.slice(1).every((box,index)=>box.top-rowBoxes[index].bottom<=1),'option rows do not add vertical gaps');
 const ctaBox=await cta.boundingBox();assert.ok(ctaBox.height>=48&&ctaBox.height<=64,'compact CTA keeps readable two-line total');assert.ok(ctaBox.y>=0&&ctaBox.y+ctaBox.height<=901,'CTA remains reachable');
 assert.equal(await cta.evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(255, 189, 2)');
 if(process.env.UI69_SCREENSHOTS)await page.screenshot({path:process.env.UI69_SCREENSHOTS+'/options-'+width+'.png'});
 await page.getByRole('dialog').getByRole('button',{name:/Add to cart|Tilføj til kurv/i}).click();
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).count===1);
 assert.equal(await page.evaluate(()=>window.lastCartToast?.title),'Tilføjet til kurven');
 assert.equal(optionReads,3);
 if(width===390){
   await page.getByRole('button',{name:/Se kurv/}).click();
   const cartPanel=page.locator('[data-commerce-panel="cart"]');await cartPanel.waitFor();
   await cartPanel.evaluate(async node=>{await Promise.all(node.getAnimations().map(a=>a.finished.catch(()=>{})));});
   const box=await cartPanel.boundingBox();assert.ok(Math.abs(box.y+box.height-900)<2);
   await page.keyboard.press('Escape');await cartPanel.waitFor({state:'hidden'});
 }
 await page.getByRole('button',{name:'Tilføj Fixture Pizza'}).click();await page.getByRole('dialog').waitFor();assert.equal(optionReads,3,'second open reuses options');
 // DOM visibility precedes Radix's effect-installed keyboard/focus lifecycle.
 // Exercise one Escape only after the reopened panel is actually ready.
 await page.waitForFunction(()=>{
   const panel=document.querySelector('[data-commerce-panel="options"]');
   return panel?.getAttribute('data-state')==='open'&&panel.contains(document.activeElement)
     &&panel.getAnimations().every(animation=>animation.playState==='finished');
 },undefined,{timeout:6000});
 await page.keyboard.press('Escape');
 try {await page.getByRole('dialog').waitFor({state:'hidden'});} catch {
   const state=await page.evaluate(()=>{
     const panel=document.querySelector('[data-commerce-panel="options"]');
     return {dialogs:document.querySelectorAll('[role="dialog"]').length,optionsPresent:!!panel,
       optionsOpen:panel?.getAttribute('data-state')==='open',focusInsideOptions:!!panel?.contains(document.activeElement)};
   });
   assert.fail('Options did not dismiss after one Escape: '+JSON.stringify(state));
 }
 await page.getByRole('button',{name:'Levering',exact:true}).click();
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready&&JSON.parse(document.getElementById('cart-state').textContent).mode==='delivery');
 assert.equal(new URL(page.url()).searchParams.get('deliveryMethod'),'delivery');await page.reload();
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 const state=JSON.parse(await page.locator('#cart-state').textContent());assert.equal(state.mode,'delivery');assert.equal(state.count,1);assert.equal(state.total,109); // 80 + 5 extra + 20 delivery + 4 bag.
});

test('P2 topping cap covers defaults, checkboxes, radios and a valid 50-option cart',async t=>{
 const page=await setup(t,1280,'/topping-cap');
 await page.getByRole('dialog').waitFor();
 // Expand optional groups explicitly; collapsing never changes their selected defaults.
 for(let i=1;i<=50;i++)await page.getByRole('button',{name:`Cap group ${i}`,exact:true}).click();
 await page.getByRole('button',{name:'Cap radio',exact:true}).click();
 await page.waitForFunction(()=>document.querySelectorAll('[role="checkbox"][data-state="checked"]').length===50);
 assert.equal(await page.getByRole('checkbox',{name:'Default 50'}).isDisabled(),true,'51st default is capped and disabled');
 assert.equal(await page.getByRole('radio',{name:'Radio 1'}).isDisabled(),true,'an empty radio group cannot exceed the global cap');
 assert.equal(await page.getByRole('dialog').locator('details, summary').count(),0);
 await page.getByRole('checkbox',{name:'Default 0'}).click();
 await page.getByRole('checkbox',{name:'Default 50'}).click();
 assert.equal(await page.getByRole('checkbox',{name:'Default 2',exact:true}).isDisabled(),false,'selected options remain removable at the cap');
 await page.getByRole('checkbox',{name:'Default 1',exact:true}).click();
 await page.getByRole('radio',{name:'Radio 1'}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Add to cart|Tilføj til kurv/i}).click();
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).count===1);
 const state=JSON.parse(await page.locator('#cart-state').textContent());
 assert.equal(state.toppingIds.length,50);assert.ok(state.toppingIds.includes('cap-r-1'));assert.ok(state.toppingIds.includes('cap-t-50'));
});

test('P2 mobile navigation, keyboard and lower order CTAs remain usable with blocked storage', async t=>{
 const page=await setup(t,390,'/landing');
 await page.addInitScript(()=>{for(const storage of ['localStorage','sessionStorage'])Object.defineProperty(window,storage,{get(){throw new Error('Storage unavailable');},configurable:true});});
 await page.reload();
 const menu=page.getByRole('button',{name:'Menu',exact:true});
 await menu.focus();await menu.press('Enter');
 assert.equal(await menu.getAttribute('aria-expanded'),'true');
 await page.getByRole('link',{name:'Se menuen',exact:true}).focus();await page.keyboard.press('Escape');
 assert.equal(await menu.getAttribute('aria-expanded'),'false');
 await menu.click();await page.getByRole('link',{name:'Se menuen',exact:true}).click();
 assert.equal(new URL(page.url()).hash,'#menu');assert.equal(await menu.getAttribute('aria-expanded'),'false');
 for(const button of [page.getByRole('button',{name:'Vælg',exact:true}).first(),page.getByRole('button',{name:'Se hele menuen',exact:true}),page.getByRole('button',{name:'Bestil nu',exact:true}).last()]){
   await button.click();await page.getByRole('dialog').getByRole('button',{name:/Jeg tager med/}).press('Escape');
   await page.getByRole('dialog').waitFor({state:'hidden'});
 }
});

for(const width of [1280,390])test(`Restaurant picker opens the same bottom-sheet delivery choice as the landing page (${width})`,async t=>{
 const page=await setup(t,width,'/location-picker');
 await page.getByRole('button',{name:'Vælg restaurant',exact:true}).click();
 const panel=page.locator('[data-commerce-panel="delivery"]');await panel.waitFor();
 await panel.evaluate(async node=>{await Promise.all(node.getAnimations().map(a=>a.finished.catch(()=>{})));});
 const box=await panel.boundingBox();assert.ok(Math.abs(box.y+box.height-900)<2,'delivery choice opens at the bottom');
 assert.equal(await panel.getByRole('button',{name:/Jeg tager med/}).count(),1);
 assert.equal(await panel.getByRole('button',{name:'Afhentning',exact:true}).count(),0,'legacy plain buttons are gone');
 await panel.getByRole('button',{name:/Jeg tager med/}).press('Escape');await panel.waitFor({state:'hidden'});
 await page.getByRole('button',{name:'Vælg restaurant',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Leverer til mig/}).click();
 await page.waitForURL('**/esmeralda/restaurant?deliveryMethod=delivery');
});

test('Restaurant picker keeps the generic delivery dialog for other brands',async t=>{
 const page=await setup(t,390,'/location-picker?brand=fixture');
 await page.getByRole('button',{name:'Vælg restaurant',exact:true}).click();
 const dialog=page.getByRole('dialog');await dialog.waitFor();
 assert.equal(await dialog.getByRole('button',{name:/Jeg tager med/}).count(),0,'Esmeralda copy stays out of other brands');
 await dialog.getByRole('button',{name:'Afhentning',exact:true}).click();
 await page.waitForURL('**/fixture/restaurant?deliveryMethod=pickup');
});

for (const width of [360,390,768,820,1023,1280]) test(`#71 cart is reachable and a draft edit is atomic (${width})`, async t=>{
 const page=await setup(t,width,'/fixture/restaurant?deliveryMethod=pickup');
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 await page.getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).count===1);
 assert.equal(await page.getByRole('dialog').count(),0,'simple plus adds without an options step');
 if(width<1024)await page.getByRole('button',{name:/Se kurv/}).filter({visible:true}).first().click();
 const surface=width>=1024?page.getByRole('complementary',{name:'Din kurv'}):page.getByRole('dialog');
 await surface.getByRole('button',{name:'Rediger Fixture Soda',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Gem ændringer/}).waitFor();
 await page.getByRole('dialog').getByRole('button',{name:'Øg antal',exact:true}).click();
 assert.equal(JSON.parse(await page.locator('#cart-state').textContent()).count,1,'draft is not written before save');
 await page.keyboard.press('Escape');
 await expect(surface.getByRole('button',{name:'Rediger Fixture Soda',exact:true})).toBeVisible();
 await surface.getByRole('button',{name:'Rediger Fixture Soda',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:'Øg antal',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Gem ændringer/}).click();
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).count===2);
 const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('orderfly.cart.v1')));assert.equal(stored.choices.length,1);assert.equal(stored.choices[0].quantity,2);
 await expect(surface.getByRole('button',{name:'Til kassen',exact:true})).toBeVisible();
 const cta=surface.getByRole('button',{name:'Til kassen',exact:true});
 assert.ok(await cta.isVisible());assert.ok((await cta.boundingBox()).height>=55);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'no horizontal page overflow');
 await surface.evaluate(async node=>{await Promise.all(node.getAnimations().map(a=>a.finished.catch(()=>{})));});
 const ctaBounds=await cta.boundingBox();assert.ok(ctaBounds.y>=0 && ctaBounds.y+ctaBounds.height<=900,'checkout CTA is inside the viewport');
 if(process.env.UI71_SCREENSHOTS)await page.screenshot({path:process.env.UI71_SCREENSHOTS+'/cart-'+width+'.png'});
});
test('#71 existing product upgrades to one combo and cancelling preserves the product',async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup');
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 await page.getByRole('button',{name:'Tilføj Fixture Pizza',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Tilføj til kurv/}).click();
 await page.getByRole('button',{name:/Se kurv/}).click();await page.getByRole('dialog').getByRole('button',{name:'Rediger Fixture Pizza',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:'Vælg menu',exact:true}).click();
 // Escape is intended for the replacement combo dialog, not the preceding product dialog.
 await expect(page.getByRole('dialog').getByRole('heading',{name:'Pizza og drik',exact:true})).toBeVisible();
 await expect(page.getByRole('dialog').getByRole('radio',{name:'Fixture Soda',exact:true})).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(page.getByRole('dialog').getByRole('heading',{name:'Fixture Pizza',exact:true})).toBeVisible();
 assert.equal((await page.evaluate(()=>JSON.parse(localStorage.getItem('orderfly.cart.v1')))).choices[0].id,'p');
 await page.getByRole('dialog').getByRole('button',{name:'Vælg menu',exact:true}).click();
 await page.getByRole('dialog').getByRole('radio',{name:'Fixture Soda',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Gem ændringer/}).click();
 const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('orderfly.cart.v1')));assert.equal(stored.choices.length,1);assert.equal(stored.choices[0].id,'combo');assert.equal(stored.choices[0].comboSelections.length,2);
});

test('#71 popup precedes the cart and successful add continues to the cart',async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup&upsell=active');
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 await page.getByRole('button',{name:'Tilføj Fixture Pizza',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:/Tilføj til kurv/}).click();
 await page.getByRole('button',{name:/Se kurv/}).click();
 const offers=page.getByRole('dialog',{name:'Til din pizza'});
 await expect(page.getByRole('dialog').getByRole('heading',{name:/Din kurv/})).toHaveCount(0);
 await offers.getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).count===2);
 await offers.waitFor({state:'hidden'});assert.equal(await page.getByRole('dialog').count(),1,'only the cart is open after adding');
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('orderfly.cart.v1')));assert.equal(saved.choices.find(item=>item.id==='drink').upsellId,'u');
});
test('#71 a hanging recommendation request cannot delay checkout navigation',async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup&upsell=hang');
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 await page.getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();await page.getByRole('button',{name:/Se kurv/}).click();
 const cta=page.getByRole('dialog').getByRole('button',{name:'Til kassen'});await expect(cta).toBeVisible({timeout:12000});const started=Date.now();await cta.click();await page.waitForURL('**/fixture/restaurant/checkout');assert.ok(Date.now()-started<1500,'checkout navigation does not wait for recommendations');
});


test('#71 recommended product requires options and cannot add twice',async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup&upsell=required');
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 await page.getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();
 await page.getByRole('button',{name:/Se kurv/}).click();
 await page.getByRole('dialog',{name:'En pizza til?'}).getByRole('button',{name:'Tilføj Fixture Pizza',exact:true}).click();
 const dialog=page.getByRole('dialog').last();
 await dialog.getByRole('button',{name:/Vælg de påkrævede tilvalg/}).click();
 assert.equal(JSON.parse(await page.locator('#cart-state').textContent()).count,1);
 const required=dialog.getByRole('region',{name:'Bund',exact:true});
 assert.equal(await required.evaluate(node=>node===document.activeElement),true);
 assert.equal(await required.getByRole('heading',{name:'Bund',exact:true}).count(),1);
 await dialog.getByRole('radio',{name:/Tynd bund/}).click();
 await dialog.getByRole('button',{name:/Tilføj til kurv/}).evaluate(node=>{node.click();node.click();});
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).count===2);
 const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('orderfly.cart.v1')));
 assert.equal(stored.choices.filter(i=>i.id==='p').length,1);assert.deepEqual(stored.choices.find(i=>i.id==='p').toppingIds,['base']);assert.equal(stored.choices.find(i=>i.id==='p').upsellId,'u-required');
});

test('#71 editing one combo part preserves the other selected parts',async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup');
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 await page.getByRole('button',{name:'Tilføj Pizza og drik',exact:true}).click();
 assert.equal(await page.getByRole('dialog').locator('details, summary, [role="separator"]').count(),0);
 assert.equal(await page.getByRole('dialog').getByRole('heading',{name:'Drik',exact:true}).count(),1);
 const comboRows=page.getByRole('dialog').getByRole('region',{name:'Drik',exact:true}).locator('[data-option-row]');
 const comboBoxes=await comboRows.evaluateAll(nodes=>nodes.map(node=>{const box=node.getBoundingClientRect();return {top:box.top,bottom:box.bottom,height:box.height};}));
 assert.ok(comboBoxes.every(box=>box.height>=43&&box.height<=45),'combo option rows keep a compact 44px touch target');
 assert.ok(comboBoxes.slice(1).every((box,index)=>box.top-comboBoxes[index].bottom<=1),'combo option rows do not add vertical gaps');
 await page.getByRole('dialog').getByRole('radio',{name:'Fixture Soda',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Tilføj til kurv/}).click();
 await page.getByRole('button',{name:/Se kurv/}).click();
 await page.getByRole('dialog').getByRole('button',{name:'Rediger Pizza og drik',exact:true}).click();
 await page.getByRole('dialog').getByRole('radio',{name:'Fixture Water',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Gem ændringer/}).click();
 const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('orderfly.cart.v1')));
 assert.equal(stored.choices.length,1);assert.deepEqual(stored.choices[0].comboSelections.map(g=>g.products.map(p=>p.id)),[['p'],['water']]);
});

test('#71 delivery minimum is actionable before checkout and selection is visible',async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=delivery&minimum=100');
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 assert.equal(await page.getByRole('button',{name:'Levering',exact:true}).evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(255, 189, 2)');
 await page.getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();await page.getByRole('button',{name:/Se kurv/}).click();
 const dialog=page.getByRole('dialog');assert.equal(await dialog.getByRole('button',{name:'Til kassen',exact:true}).isDisabled(),true);
 assert.match(await dialog.getByRole('status').textContent(),/70,00.*100,00/);
 await dialog.getByRole('button',{name:'Find flere varer',exact:true}).click();await dialog.waitFor({state:'hidden'});
});

for(const width of [390,1280])test(`conditional product options switch safely at ${width}px`,async t=>{
 const page=await setup(t,width,'/conditional');
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 const dialog=page.getByRole('dialog');
 await dialog.getByRole('region',{name:'regular',exact:true}).waitFor();
 assert.equal(await dialog.getByRole('region',{name:'family',exact:true}).count(),0);
 assert.equal(await dialog.getByRole('region',{name:'drink',exact:true}).count(),0);
 await dialog.getByRole('radio',{name:'cheese',exact:true}).click();
 await dialog.getByRole('radio',{name:'fam',exact:true}).click();
 await dialog.getByRole('region',{name:'family',exact:true}).waitFor();
 assert.equal(await dialog.getByRole('region',{name:'regular',exact:true}).count(),0);
 const familyToggle=dialog.getByRole('button',{name:'family',exact:true});if(await familyToggle.getAttribute('aria-expanded')==='false')await familyToggle.click();
 await dialog.getByRole('radio',{name:'family-cheese',exact:true}).click();
 await expect(dialog.getByRole('button',{name:/Tilføj til kurv/})).toHaveText(/155,00/);
 await dialog.getByRole('radio',{name:'menu',exact:true}).click();
 await dialog.getByRole('region',{name:'drink',exact:true}).waitFor();
 await expect(dialog.getByRole('radio',{name:'cola',exact:true})).toBeChecked();
 await expect(dialog.getByRole('button',{name:/Tilføj til kurv/})).toHaveText(/105,00/);
 await dialog.getByRole('radio',{name:'alm',exact:true}).click();
 assert.equal(await dialog.getByRole('region',{name:'drink',exact:true}).count(),0);
 await expect(dialog.getByRole('button',{name:/Tilføj til kurv/})).toHaveText(/75,00/);
 await dialog.getByRole('button',{name:/Tilføj til kurv/}).click();
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).count===1);
 assert.deepEqual(JSON.parse(await page.locator('#cart-state').textContent()).toppingIds,['alm']);
});

for(const width of [390,1280])test(`admin conditional groups share triggers and can be cleared at ${width}px`,async t=>{
 const page=await setup(t,width,'/condition-editor');
 await page.getByLabel('Synlighed for drink',{exact:true}).selectOption('conditional');
 await page.getByText('Vælg mindst ét aktiverende tilvalg.',{exact:true}).waitFor();
 await page.getByLabel('size · menu',{exact:true}).check();
 await page.getByLabel('Synlighed for family',{exact:true}).selectOption('conditional');
 await page.getByLabel('size · menu',{exact:true}).nth(0).check();
 assert.deepEqual(JSON.parse(await page.locator('#rules').textContent()),{drink:['menu'],family:['menu']});
 await page.getByLabel('Synlighed for drink',{exact:true}).selectOption('always');
 assert.deepEqual(JSON.parse(await page.locator('#rules').textContent()),{family:['menu']});
});

// #123: exercise actual consent/provider/menu/dialog components with isolated collection.
for(const width of [1280,390])test(`#123 late consent restores current views without replaying actions (${width})`,async t=>{
 const page=await setup(t,width,'/fixture/restaurant?deliveryMethod=pickup');
 const events=()=>page.locator('#funnel-events').evaluate(node=>JSON.parse(node.textContent));
 await expect(page.getByRole('button',{name:'Tilføj Fixture Soda',exact:true})).toBeEnabled();
 await page.getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();
 await page.getByRole('button',{name:'Se Fixture Pizza',exact:true}).click();
 await page.getByRole('dialog').waitFor();
 assert.deepEqual(await events(),[]);
 // The fixture grants consent through the same event/storage contract as CookieConsent.
 await page.evaluate(()=>{localStorage.setItem('orderfly_cookie_consent',JSON.stringify({statistics:true}));window.dispatchEvent(new Event('orderfly:consent'));});
 await expect.poll(async()=> (await events()).map(e=>e.name).sort()).toEqual(['option_dialog_opened','view_menu','view_product']);
 await page.getByRole('checkbox',{name:/Bacon/}).check();
 assert.equal((await events()).filter(e=>e.name==='view_product').length,1,'option changes do not duplicate views');
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();
 await expect.poll(async()=> (await events()).filter(e=>e.name==='add_to_cart').length).toBe(1);
 await page.getByRole('button',{name:'Se Fixture Pizza',exact:true}).click();
 await expect.poll(async()=> (await events()).filter(e=>e.name==='view_product').length).toBe(2);
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Se Pizza og drik',exact:true}).click();
 await expect.poll(async()=> (await events()).filter(e=>e.name==='view_product'&&e.params.productId==='combo').length).toBe(1);
 await page.keyboard.press('Escape');
 for(const {params} of await events()){assert.equal(params.brandId,'b');assert.equal(params.locationId,'l');assert.ok(params.sessionId);}
 await page.getByRole('button',{name:'Reject analytics',exact:true}).click();
 const before=(await events()).length;
 await page.getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();
 assert.equal((await events()).length,before);
});

test('#123 report renders refreshed server data instead of initial state',async t=>{
 const page=await setup(t,1280,'/dashboard-fixture');
 await expect(page.getByText('100,00 kr.',{exact:true})).toHaveCount(2);
 await page.getByRole('button',{name:'Receive refreshed report',exact:true}).click();
 await expect(page.getByText('700,00 kr.',{exact:true})).toBeVisible();
 await expect(page.getByText('50.00%',{exact:true})).toBeVisible();
});

// #125: real provider storage lifecycle, with synthetic customer-free actions.
test('#125 no analytics identity before consent; 30-minute brand session survives reload, rotates and revokes',async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup');
 const session=async()=> (await page.context().cookies()).find(c=>c.name==='orderfly_session_id_b');
 assert.equal(await session(),undefined);
 await page.getByRole('button',{name:'Allow analytics',exact:true}).click();
 await expect.poll(async()=>!!(await session())).toBe(true);
 const first=await session();
 assert.ok(first.expires-Date.now()/1000>1700 && first.expires-Date.now()/1000<=1801);
 await page.reload();
 await expect(page.getByRole('button',{name:'Tilføj Fixture Soda',exact:true})).toBeEnabled();
 assert.equal((await session()).value,first.value);
 await page.evaluate(()=>{document.cookie='orderfly_session_id_b=; Max-Age=0; Path=/';});
 await page.getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();
 await expect.poll(async()=> (await session())?.value).not.toBe(first.value);
 await page.getByRole('button',{name:'Reject analytics',exact:true}).click();
 await expect.poll(session).toBeUndefined();
 const events=()=>page.locator('#funnel-events').evaluate(node=>JSON.parse(node.textContent));
 const before=(await events()).length;
 await page.getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();
 assert.equal((await events()).length,before);
 await page.getByRole('button',{name:'Allow analytics',exact:true}).click();
 await expect.poll(async()=> (await events()).filter(e=>e.name==='view_menu').length).toBeGreaterThan(1);
});

test('#125 adding marketing consent sends the currently open product to the newly allowed Meta runtime',async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup&tracking=1');
 await page.route(/https:\/\/(www.googletagmanager.com|connect.facebook.net)\//,route=>route.fulfill({body:'',contentType:'application/javascript'}));
 await page.getByRole('button',{name:'Allow analytics',exact:true}).click();
 await page.getByRole('button',{name:'Se Fixture Pizza',exact:true}).click();
 await page.getByRole('dialog').waitFor();
 const current=()=>page.frames().find(frame=>frame!==page.mainFrame());
 await expect.poll(async()=>!!current()).toBe(true);
 await expect.poll(async()=>{try{return await current().evaluate(()=>window.dataLayer?.filter(x=>x[0]==='event'&&x[1]==='view_item').length||0);}catch{return 0;}}).toBe(1);
 assert.equal(await current().evaluate(()=>typeof window.fbq),'undefined');
 await page.evaluate(()=>{localStorage.setItem('orderfly_cookie_consent',JSON.stringify({statistics:true,marketing:true}));window.dispatchEvent(new Event('orderfly:consent'));});
 await expect.poll(async()=>{try{return await current().evaluate(()=>window.fbq?.queue.filter(x=>x[2]==='ViewContent').length||0);}catch{return 0;}}).toBe(1);
 await page.getByRole('checkbox',{name:/Bacon/}).check();
 assert.equal(await current().evaluate(()=>window.fbq.queue.filter(x=>x[2]==='ViewContent').length),1);
 await page.evaluate(()=>{localStorage.setItem('orderfly_cookie_consent',JSON.stringify({statistics:false,marketing:false}));window.dispatchEvent(new Event('orderfly:consent'));});
 await expect.poll(async()=>page.frames().length).toBe(1);
});

for (const width of [1280,390])test(`#221 standard website overview shows real routes and no disconnected CMS controls (${width})`,async t=>{
 const page=await setup(t,width,'/website-admin-fixture');
 await expect(page.getByRole('heading',{name:'Brand Website · Takeaway'})).toBeVisible();
 await expect(page.getByRole('link',{name:'Åbn webshop'})).toHaveAttribute('href','/fixture');
 await expect(page.getByRole('link',{name:'Åbn menu'})).toHaveCount(1);
 await expect(page.getByRole('link',{name:'Åbn menu'})).toHaveAttribute('href','/fixture/restaurant');
 await expect(page.getByText('Inactive',{exact:true})).toHaveCount(0);
 await expect(page.getByRole('link',{name:'Brandindstillinger'})).toHaveCount(0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 fs.mkdirSync('test-results',{recursive:true});
 await page.screenshot({path:`test-results/brand-website-${width}.png`,fullPage:true});
});

for(const width of [1280,390])test(`#223 brand selector navigation stays in its brand (${width})`,async t=>{
 const page=await setup(t,width,'/brand-header');
 for(const variant of ['', '?no-logo']) {
  await page.goto(origin+'/brand-header'+variant);
  const href=variant?'/other-brand':'/fixture';
  if(variant)await expect(page.getByText('Another very long restaurant brand name for narrow screens')).toBeVisible();
  else await expect(page.getByRole('img',{name:'Fixture Pizza'})).toBeVisible();
  assert.deepEqual(await page.locator('header a').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),[href,href]);
  if(width<768){
   const toggle=page.getByRole('button',{name:'Åbn menu'});
   await toggle.click();await expect(toggle).toHaveAttribute('aria-expanded','true');
   await expect(page.getByRole('navigation',{name:'Mobilmenu'}).getByRole('link',{name:'Bestil'})).toHaveAttribute('href',href);
   await page.keyboard.press('Escape');await expect(toggle).toHaveAttribute('aria-expanded','false');
   await expect(page.getByRole('navigation',{name:'Mobilmenu'})).toHaveCount(0);
  }else await expect(page.getByRole('navigation',{name:'Bestilling'})).toBeVisible();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }
});

test('dismissed recommendation stays hidden when the mobile cart reopens',async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup&upsell=active');
 const events=()=>page.locator('#funnel-events').evaluate(node=>JSON.parse(node.textContent));
 await page.getByRole('button',{name:'Allow analytics',exact:true}).click();
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 await page.getByRole('button',{name:'Tilføj Fixture Pizza',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Tilføj til kurv/}).click();
 await page.getByRole('button',{name:/Se kurv/}).click();
 const offers=page.getByRole('dialog',{name:'Til din pizza'});
 await offers.scrollIntoViewIfNeeded();
 await expect.poll(async()=> (await events()).filter(e=>e.name==='upsell_offer_shown').length).toBe(1);
 const shown=(await events()).find(e=>e.name==='upsell_offer_shown');
 await offers.getByRole('button',{name:'Fortsæt til kurven',exact:true}).click();
 await expect.poll(async()=> (await events()).filter(e=>e.name==='upsell_rejected').length).toBe(1);
 const rejected=(await events()).find(e=>e.name==='upsell_rejected');
 assert.equal(shown.params.locationId,'l');assert.equal(rejected.params.locationId,'l');assert.equal(rejected.params.interactionId,shown.params.interactionId);
 assert.equal(rejected.params.sessionId,shown.params.sessionId);assert.equal(rejected.params.upsellId,'u');
 await expect(offers).toHaveCount(0);
 const choices=await page.evaluate(()=>JSON.parse(localStorage.getItem('orderfly.cart.v1')).choices);
 await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.getByRole('button',{name:/Se kurv/}).click();
 await expect(page.getByRole('dialog').getByRole('heading',{name:/Din kurv/})).toBeVisible();
 await expect(offers).toHaveCount(0);
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('orderfly.cart.v1')).choices),choices);
});

test('option analytics match consented add and edit interactions without replay or duplicate writes',async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup');
 const events=()=>page.locator('#funnel-events').evaluate(node=>JSON.parse(node.textContent));
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 await page.getByRole('button',{name:'Se Fixture Pizza',exact:true}).click();
 await page.getByRole('checkbox',{name:'Bacon',exact:true}).check();
 assert.deepEqual(await events(),[],'no analytics before consent, including option changes');
 await page.evaluate(()=>{localStorage.setItem('orderfly_cookie_consent',JSON.stringify({statistics:true}));window.dispatchEvent(new Event('orderfly:consent'));});
 await expect.poll(async()=> (await events()).filter(e=>e.name==='option_dialog_opened').length).toBe(1);
 assert.equal((await events()).filter(e=>e.name==='option_selection_changed').length,0,'pre-consent actions never replay');
 await page.getByRole('checkbox',{name:'Bacon',exact:true}).uncheck();
 await expect.poll(async()=> (await events()).filter(e=>e.name==='option_selection_changed').length).toBe(1);
 await page.getByRole('dialog').getByRole('button',{name:/Tilføj til kurv/}).evaluate(button=>{button.click();button.click();});
 await expect.poll(async()=> (await events()).filter(e=>e.name==='option_product_added').length).toBe(1);
 const add=(await events()).filter(e=>e.name.startsWith('option_'));
 assert.equal(new Set(add.map(e=>e.params.interactionId)).size,1);
 for(const event of add){assert.equal(event.params.interactionMode,'add');assert.equal(event.params.productId,'p');assert.equal(event.params.brandId,'b');assert.equal(event.params.locationId,'l');assert.ok(event.params.sessionId);}
 await page.getByRole('button',{name:/Se kurv/}).click();
 await page.getByRole('dialog').getByRole('button',{name:'Rediger Fixture Pizza',exact:true}).click();
 await expect.poll(async()=> (await events()).filter(e=>e.name==='option_dialog_opened').length).toBe(2);
 await page.getByRole('dialog').getByRole('button',{name:/Gem ændringer/}).click();
 await expect.poll(async()=> (await events()).filter(e=>e.name==='option_product_added').length).toBe(2);
 const edit=(await events()).filter(e=>e.name.startsWith('option_')&&e.params.interactionMode==='edit');
 assert.equal(edit.length,2);assert.equal(new Set(edit.map(e=>e.params.interactionId)).size,1);assert.notEqual(edit[0].params.interactionId,add[0].params.interactionId);
 assert.equal(JSON.parse(await page.locator('#cart-state').textContent()).count,1,'saving edit is not an additional item');
 assert.doesNotMatch(JSON.stringify([...add,...edit]),/Bacon|Ost|Fixture Pizza|customer|phone|address/);
});

test('visible recommendation acceptance keeps the same measured interaction and saved offer identity',async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup&upsell=active');
 const events=()=>page.locator('#funnel-events').evaluate(node=>JSON.parse(node.textContent));
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 await page.getByRole('button',{name:'Allow analytics',exact:true}).click();
 await page.getByRole('button',{name:'Tilføj Fixture Pizza',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Tilføj til kurv/}).click();
 await page.getByRole('button',{name:/Se kurv/}).click();
 const offers=page.getByRole('dialog',{name:'Til din pizza'});
 await offers.scrollIntoViewIfNeeded();
 await expect.poll(async()=> (await events()).filter(e=>e.name==='upsell_offer_shown').length).toBe(1);
 const shown=(await events()).find(e=>e.name==='upsell_offer_shown');
 await expect(page.getByRole('dialog').getByRole('heading',{name:/Din kurv/})).toHaveCount(0);
 await offers.getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();
 await expect.poll(async()=> (await events()).filter(e=>e.name==='upsell_accepted').length).toBe(1);
 const accepted=(await events()).find(e=>e.name==='upsell_accepted');
 assert.equal(accepted.params.interactionId,shown.params.interactionId);assert.equal(accepted.params.upsellId,'u');
 assert.equal(shown.params.locationId,'l');assert.equal(accepted.params.locationId,'l');
 assert.equal(accepted.params.sessionId,shown.params.sessionId);
 assert.equal((await page.evaluate(()=>JSON.parse(localStorage.getItem('orderfly.cart.v1')))).choices.find(c=>c.id==='drink').upsellId,'u');
});

for(const width of [390,1280])test(`#780 V2 product hero, required choices and optional panel preserve the cart (${width})`,async t=>{
 const page=await setup(t,width,'/product-v2?required');
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 const dialog=page.getByRole('dialog');
 const hero=await dialog.locator('.v2-product-hero').boundingBox();
 const panel=await dialog.boundingBox();
 assert.ok(hero.width>panel.width-4,'hero spans the sheet width');
 assert.ok(hero.height>180,'photo has hero proportions');
 await expect(dialog.getByRole('radio',{name:'Tynd bund'})).toBeVisible();
 await expect(dialog.getByRole('checkbox',{name:'Ost',exact:true})).toBeHidden();
 await dialog.getByRole('button',{name:/Vælg de påkrævede tilvalg/}).click();
 await expect(dialog.getByRole('alert')).toHaveText(/Vælg 1/);
 assert.equal(JSON.parse(await page.locator('#cart-state').textContent()).count,0);
 await dialog.getByRole('radio',{name:'Tynd bund'}).check();
 await dialog.getByRole('button',{name:'Tilpas ingredienser'}).click();
 await dialog.getByRole('checkbox',{name:'Bacon',exact:true}).check();
 await expect(dialog.getByRole('checkbox',{name:'Dressing',exact:true})).toBeDisabled();
 await dialog.getByRole('button',{name:'Tilpas ingredienser'}).click();
 await expect(dialog.getByRole('checkbox',{name:'Bacon',exact:true})).toBeHidden();
 await dialog.getByRole('button',{name:'Øg antal'}).click();
 const footer=await dialog.locator('.commerce-product-footer').boundingBox();
 assert.ok(footer.y+footer.height<=901,'primary action stays inside the viewport');
 await dialog.getByRole('button',{name:/Læg i pose/}).click();
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).count===2);
 const cart=JSON.parse(await page.locator('#cart-state').textContent());
 assert.deepEqual(cart.toppingIds.sort(),['base','bacon','t'].sort());
 assert.equal(cart.total,184,'two products include exact modifier totals and the existing bag fee');
});

test('#780 V2 compatible product can open its catalogue menu upgrade',async t=>{
 const page=await setup(t,390,'/product-v2');
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 const dialog=page.getByRole('dialog');
 await dialog.getByRole('button',{name:'Tilpas ingredienser'}).click();
 await dialog.getByRole('checkbox',{name:'Ost',exact:true}).uncheck();
 await dialog.getByRole('button',{name:'Vælg menu',exact:true}).click();
 await expect(dialog.getByRole('heading',{name:'Fixture Pizza-menu',exact:true})).toBeVisible();
 assert.equal(await dialog.getByRole('heading',{name:'Fixture Pizza-menu',exact:true}).count(),1);
 assert.equal(await dialog.locator('[data-retained-combo-product]').count(),0,'the chosen pizza is not duplicated');
 await expect(dialog.getByRole('checkbox',{name:'Ost',exact:true})).toBeHidden();
 await dialog.getByRole('button',{name:'Tilpas',exact:true}).click();
 await expect(dialog.getByRole('checkbox',{name:'Ost',exact:true})).not.toBeChecked();
 assert.equal(JSON.parse(await page.locator('#cart-state').textContent()).count,0,'opening an upgrade does not write a draft to the cart');
});

for(const width of [390,1280])test(`#780 V2 upgrade retains selected ingredients and quantity through cart commit (${width})`,async t=>{
 const page=await setup(t,width,'/product-v2');
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 const dialog=page.getByRole('dialog');
 await dialog.getByRole('button',{name:'Tilpas ingredienser'}).click();
 await dialog.getByRole('checkbox',{name:'Bacon',exact:true}).check();
 await dialog.getByRole('button',{name:'Øg antal'}).click();
 await expect(dialog.getByText('Fra +15,00 kr. pr. stk. · Eventuelle ekstra tilvalg tillægges.',{exact:true})).toBeVisible();
 await dialog.getByRole('button',{name:'Vælg menu',exact:true}).click();
 await expect(dialog.getByRole('heading',{name:'Fixture Pizza-menu',exact:true})).toBeVisible();
 assert.equal(await dialog.getByRole('heading',{name:'Fixture Pizza-menu',exact:true}).count(),1);
 assert.equal(await dialog.locator('[data-retained-combo-product]').count(),0,'the chosen pizza appears once');
 assert.equal(await dialog.getByRole('region',{name:'Pizza',exact:true}).getByRole('radio').count(),0);
 await expect(dialog.getByRole('checkbox',{name:'Ost',exact:true})).toBeHidden();
 await dialog.getByRole('button',{name:'Tilpas',exact:true}).click();
 await expect(dialog.getByRole('checkbox',{name:'Ost',exact:true})).toBeChecked();
 await expect(dialog.getByRole('checkbox',{name:'Bacon',exact:true})).toBeChecked();
 await dialog.getByRole('radio',{name:'Fixture Soda',exact:true}).check();
 await dialog.getByRole('button',{name:'Luk tilpasning',exact:true}).click();
 await expect(dialog.getByRole('button',{name:/Se din menu/})).toHaveText('Se din menu210,00 kr.');
 await dialog.getByRole('button',{name:/Se din menu/}).click();
 await expect(dialog.getByRole('heading',{name:'Se din menu',exact:true})).toBeVisible();
 await expect(dialog.getByText('Fixture Soda',{exact:true})).toBeVisible();
 assert.equal(JSON.parse(await page.locator('#cart-state').textContent()).count,0,'overview has not committed the menu');
 await expect(dialog.getByRole('button',{name:/Læg i pose/})).toHaveText('Læg i pose210,00 kr.');
 await dialog.getByRole('button',{name:/Læg i pose/}).click();
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).count===2);
 const cart=JSON.parse(await page.locator('#cart-state').textContent());
 assert.deepEqual(cart.comboModifiers,[{id:'t',quantity:1},{id:'bacon',quantity:1}]);
 assert.equal(cart.firstItemTotal,105,'each menu includes its exact paid modifiers');
 assert.equal(cart.firstItemQuantity,2);
 assert.equal(cart.firstItemTotal*cart.firstItemQuantity,210,'two menus total 210 before the bag fee');
 assert.equal(cart.total,214,'two menus retain both paid modifiers and the bag fee');
 await page.reload();
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 const restored=JSON.parse(await page.locator('#cart-state').textContent());
 assert.equal(restored.count,2);assert.equal(restored.total,214);assert.deepEqual(restored.comboModifiers,cart.comboModifiers);
 const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('orderfly.cart.v1')));
 assert.equal(stored.choices.length,1);assert.equal(stored.choices[0].comboSelections[0].products[0].id,'p');
});

for (const width of [390]) test(`mobile pre-cart popup is optional on V2 (${width})`,async t=>{
 const page=await setup(t,width,'/fixture/restaurant?deliveryMethod=pickup&upsell=active&v2');
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 await page.getByRole('button',{name:'Tilføj Fixture Pizza',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Læg i pose/}).click();
 let reads=0;page.on('request',r=>{if(r.url().endsWith('/api/public/upsell'))reads++;});
 const entry=page.getByRole('button',{name:/Se kurv/}).filter({visible:true}).first();
 await entry.evaluate(button=>{button.click();button.click();});
 const popup=page.getByRole('dialog',{name:'Til din pizza'});
 await expect(popup).toBeVisible();assert.equal(reads,1);
 await expect(page.getByRole('dialog').getByRole('heading',{name:'Din kurv',exact:true})).toHaveCount(0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await popup.evaluate(async node=>{await Promise.all(node.getAnimations().map(a=>a.finished.catch(()=>{})));});
 const bounds=await popup.boundingBox();assert.ok(bounds.y>=0 && bounds.y+bounds.height<=901,'popup fits viewport');
 const skip=await popup.getByRole('button',{name:'Fortsæt til kurven'}).boundingBox();assert.ok(skip.y+skip.height<=901,'continue remains reachable');
 fs.mkdirSync('test-results',{recursive:true});await page.screenshot({path:`test-results/upsell-before-cart-${width}.png`});
 if(width===390){
  await popup.getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();
  await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).count===2);
 }else await popup.getByRole('button',{name:'Luk',exact:true}).click();
 await expect(page.getByRole('dialog').getByRole('heading',{name:'Din kurv',exact:true})).toBeVisible();
 await expect(page.getByRole('dialog',{name:'Til din pizza'})).toHaveCount(0);
 await expect(page.getByRole('region',{name:'Anbefalet til din ordre'})).toHaveCount(0);
 await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);
 await entry.click();await expect(page.getByRole('dialog').getByRole('heading',{name:'Din kurv',exact:true})).toBeVisible();
 await expect(popup).toHaveCount(0);
});
test('failed upsell service opens the cart without losing items',async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup');
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 await page.route('**/api/public/upsell',route=>route.fulfill({status:503,body:'null',contentType:'application/json'}));
 await page.getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();
 await page.getByRole('button',{name:/Se kurv/}).click();
 await expect(page.getByRole('dialog').getByRole('heading',{name:/Din kurv/})).toBeVisible();
 assert.equal(JSON.parse(await page.locator('#cart-state').textContent()).count,1);
});

for (const prefetch of [false,true]) test(`slow upsell response is shown (prefetch=${prefetch})`,async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup&upsell=active&v2');
 let reads=0;
 await page.route('**/api/public/upsell',async route=>{
  reads++;
  await new Promise(resolve=>setTimeout(resolve,3000));
  await route.fulfill({contentType:'application/json',body:JSON.stringify({upsell:{id:'slow',upsellName:'Langsomt tilbud',discountType:'none'},products:[{id:'drink'}]})});
 });
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 await page.getByRole('button',{name:'Tilføj Fixture Pizza',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Læg i pose/}).click();
 if(prefetch) { await expect.poll(()=>reads).toBe(1); await page.waitForTimeout(3200); }
 await page.getByRole('button',{name:/Se kurv/}).filter({visible:true}).first().click();
 await expect(page.getByRole('dialog',{name:'Langsomt tilbud'})).toBeVisible({timeout:5000});
 assert.equal(reads,1,'opening cart reuses the in-flight or completed lookup');
 await page.getByRole('button',{name:'Fortsæt til kurven'}).click();
 await expect(page.getByRole('dialog').getByRole('heading',{name:'Din kurv',exact:true})).toBeVisible();
});

test('changing pizza quantity discards the previous prepared offer',async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup&v2');
 const quantities=[];
 await page.route('**/api/public/upsell',async route=>{
  const q=route.request().postDataJSON().cartItems.reduce((n,i)=>n+i.quantity,0);quantities.push(q);
  await route.fulfill({contentType:'application/json',body:JSON.stringify({upsell:{id:'quantity-'+q,upsellName:'Til '+q+' pizzaer',discountType:'none'},products:[{id:'drink'}]})});
 });
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 for(const quantity of [1,2]) {
  await page.getByRole('button',{name:'Tilføj Fixture Pizza',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:/Læg i pose/}).click();
  await expect.poll(()=>quantities.includes(quantity)).toBe(true);
 }
 await page.getByRole('button',{name:/Se kurv/}).filter({visible:true}).first().click();
 await expect(page.getByRole('dialog',{name:'Til 2 pizzaer'})).toBeVisible();
 await expect(page.getByRole('dialog',{name:'Til 1 pizzaer'})).toHaveCount(0);
});

for(const acceptSecond of [false,true])test(`accepted first offer opens a relevant second offer (accept second=${acceptSecond})`,async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup&v2');
 const requests=[];
 await page.route('**/api/public/upsell',route=>{
  const input=route.request().postDataJSON();requests.push(input);
  const second=input.previousUpsellId==='first';
  return route.fulfill({contentType:'application/json',body:JSON.stringify({step:second?2:1,upsell:{id:second?'second':'first',upsellName:second?'En ekstra mulighed':'Noget at drikke',discountType:second?'percentage':'none',discountValue:20},products:[{id:second?'water':'drink'}],badges:{drink:'popular',water:'recommended'}})});
 });
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 await page.getByRole('button',{name:'Tilføj Fixture Pizza',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Læg i pose/}).click();
 await page.getByRole('button',{name:/Se kurv/}).filter({visible:true}).first().click();
 await expect(page.getByRole('dialog',{name:'Noget at drikke'})).toBeVisible();
 await expect(page.getByText('Populær',{exact:true})).toBeVisible();
 await page.getByRole('dialog').getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'En ekstra mulighed'})).toBeVisible({timeout:8000});
 assert.ok(requests.some(r=>r.previousUpsellId==='first' && r.cartItems.some(i=>i.id==='drink' && i.upsellId==='first')));
 if(acceptSecond) {
  await page.getByRole('dialog').getByRole('button',{name:'Tilføj Fixture Water',exact:true}).click();
 } else await page.getByRole('button',{name:'Fortsæt til kurven',exact:true}).click();
 await expect(page.getByRole('dialog').getByRole('heading',{name:'Din kurv',exact:true})).toBeVisible();
 const cart=JSON.parse(await page.locator('#cart-state').textContent());
 assert.equal(cart.count,acceptSecond?3:2);
 if(acceptSecond)assert.equal(cart.total,129);
 assert.ok(!requests.some(r=>r.previousUpsellId==='second'));
});

for(const width of [390,1280])test(`all upsell choices scroll with a visible continue button and measured viewport impressions (${width})`,async t=>{
 const page=await setup(t,width,'/fixture/restaurant?deliveryMethod=pickup&v2&many-upsells');
 const requests=[];
 await page.route('**/api/public/upsell',route=>{
  requests.push(route.request().postDataJSON());
  return route.fulfill({contentType:'application/json',body:JSON.stringify({upsell:{id:'many',upsellName:'Alle drikkevarer',discountType:'none'},products:Array.from({length:8},(_,i)=>({id:'extra-'+i}))})});
 });
 await page.getByRole('button',{name:'Allow analytics',exact:true}).click();
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 await page.getByRole('button',{name:'Tilføj Fixture Pizza',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Læg i pose/}).click();
 if(width===1280) await page.route('**/checkout',route=>route.fulfill({contentType:'text/html',body:'<h1>Checkout</h1>'}));
 await page.getByRole('button',{name:width===1280?'Gå til checkout':/Se kurv/}).filter({visible:true}).first().click();
 const dialog=page.getByRole('dialog',{name:'Alle drikkevarer'}),list=dialog.getByLabel('Tilbud til din ordre');
 await expect(dialog).toBeVisible();
 assert.equal(await list.locator('[data-upsell-product]').count(),8);
 await expect(dialog.getByText('Populær',{exact:true})).toHaveCount(0);
 assert.ok(await list.evaluate(el=>el.scrollHeight>el.clientHeight));
 const events=()=>page.locator('#funnel-events').evaluate(el=>JSON.parse(el.textContent));
 await expect.poll(async()=>(await events()).filter(e=>e.name==='upsell_product_shown').length).toBeGreaterThan(0);
 assert.equal((await events()).filter(e=>e.name==='upsell_product_shown'&&e.params.productId==='extra-7').length,0);
 await dialog.evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{})));});
 await expect(dialog.getByRole('button',{name:width===1280?'Fortsæt til checkout':'Fortsæt til kurven'})).toBeInViewport();
 const before=await dialog.getByRole('button',{name:width===1280?'Fortsæt til checkout':'Fortsæt til kurven'}).boundingBox();
 await list.evaluate(el=>{el.scrollTop=el.scrollHeight;});
 await expect.poll(async()=>(await events()).filter(e=>e.name==='upsell_product_shown'&&e.params.productId==='extra-7').length).toBe(1);
 const after=await dialog.getByRole('button',{name:width===1280?'Fortsæt til checkout':'Fortsæt til kurven'}).boundingBox();
 assert.equal(Math.round(before.y),Math.round(after.y));
 await dialog.getByRole('button',{name:width===1280?'Fortsæt til checkout':'Fortsæt til kurven'}).click();
 if(width===1280) await page.waitForURL('**/checkout');
 else await expect(page.getByRole('heading',{name:'Din kurv',exact:true})).toBeVisible();
 assert.ok(!requests.some(r=>r.previousUpsellId));
});
test('control assignment skips the popup and remains stable when reopening the cart',async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup&v2');
 await page.getByRole('button',{name:'Allow analytics',exact:true}).click();
 await expect.poll(async()=>(await page.context().cookies()).some(c=>c.name==='orderfly_session_id_b')).toBe(true);
 const session=(await page.context().cookies()).find(c=>c.name==='orderfly_session_id_b').value;
 let campaign;
 for(let i=0;i<100;i++) {const id='control-'+i;let hash=2166136261;for(const char of `b/l/pickup/${session}/${id}`)hash=Math.imul(hash^char.charCodeAt(0),16777619);if((hash>>>0)%100<50){campaign=id;break;}}
 assert.ok(campaign);
 await page.route('**/api/public/upsell',route=>route.fulfill({contentType:'application/json',body:JSON.stringify({controlPercent:50,upsell:{id:campaign,upsellName:'Kontroltest',discountType:'none'},products:[{id:'drink'}]})}));
 await page.getByRole('button',{name:'Tilføj Fixture Pizza',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Læg i pose/}).click();
 for(let i=0;i<2;i++) {
  await page.getByRole('button',{name:/Se kurv/}).filter({visible:true}).first().click();
  await expect(page.getByRole('heading',{name:'Din kurv',exact:true})).toBeVisible();
  await expect(page.getByRole('dialog',{name:'Kontroltest'})).toHaveCount(0);
  await page.keyboard.press('Escape');
 }
 const events=await page.locator('#funnel-events').evaluate(el=>JSON.parse(el.textContent));
 assert.equal(events.filter(e=>e.name==='upsell_eligible'&&e.params.experimentGroup==='control').length,2);
 assert.equal(events.filter(e=>e.name==='upsell_offer_shown').length,0);
});

for (const width of [390,1280]) test(`V2 simple products add directly and desktop basket is inline (${width})`,async t=>{
 const page=await setup(t,width,'/fixture/restaurant?deliveryMethod=pickup&v2');
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).ready);
 await page.getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).count===1);
 if(width===1280) {
  const basket=page.getByRole('complementary',{name:'Din kurv'});
  await expect(basket.getByRole('heading',{name:'Fixture Soda',exact:true})).toBeVisible();
  await expect(basket.getByRole('button',{name:/Se kurv/})).toHaveCount(0);
  await basket.getByRole('button',{name:'Tilføj én Fixture Soda',exact:true}).click();
  await page.waitForFunction(()=>JSON.parse(document.getElementById('cart-state').textContent).count===2);
  await expect(basket.getByRole('button',{name:'Gå til checkout'})).toBeVisible();
  assert.ok(await basket.evaluate(el=>el.scrollWidth<=el.clientWidth),'basket controls fit the desktop column');
  fs.mkdirSync('test-results',{recursive:true});await page.screenshot({path:'test-results/upsell-inline-desktop.png'});
 }
});
for (const slow of [false,true]) test(`desktop checkout shows both upsells with direct add (slow follow-up=${slow})`,async t=>{
 const page=await setup(t,1280,'/fixture/restaurant?deliveryMethod=pickup&v2');
 await page.route('**/checkout',route=>route.fulfill({contentType:'text/html',body:'<h1>Checkout</h1>'}));
 const requests=[],analytics=[];
 page.on('request',r=>{if(r.url().endsWith('/api/analytics/collect'))analytics.push(r.postDataJSON());});
 await page.getByRole('button',{name:'Allow analytics',exact:true}).click();
 await page.route('**/api/public/upsell',async route=>{
  const input=route.request().postDataJSON();requests.push(input);
  const second=input.previousUpsellId==='first';
  if(second && slow)await new Promise(resolve=>setTimeout(resolve,11000));
  await route.fulfill({json:{step:second?2:1,upsell:{id:second?'second':'first',upsellName:second?'Dessert med rabat':'Drikke til pizza',discountType:second?'percentage':'none',discountValue:20},products:[{id:second?'water':'drink'}]}});
 });
 await page.getByRole('button',{name:'Tilføj Fixture Pizza',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Læg i pose/}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.getByRole('complementary',{name:'Din kurv'}).getByRole('button',{name:'Gå til checkout'}).click();
 await page.getByRole('dialog',{name:'Drikke til pizza'}).getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'Fixture Soda',exact:true})).toHaveCount(0);
 if(slow)await expect(page.getByRole('dialog',{name:'Henter dit næste tilbud'})).toBeVisible();
 const dessert=page.getByRole('dialog',{name:'Dessert med rabat'});
 await expect(dessert).toBeVisible({timeout:15000});
 await expect(dessert.getByText('20,00 kr.',{exact:true})).toBeVisible();
 assert.ok(requests.some(r=>r.previousUpsellId==='first' && r.cartItems.some(i=>i.id==='drink' && i.upsellId==='first')));
 await dessert.getByRole('button',{name:'Tilføj Fixture Water',exact:true}).click();
 await page.waitForURL('**/checkout');
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('orderfly.cart.v1')));
 assert.equal(saved.choices.find(i=>i.id==='drink').upsellId,'first');
 assert.equal(saved.choices.find(i=>i.id==='water').upsellId,'second');
 assert.ok(!requests.some(r=>r.previousUpsellId==='second'));
 const checkout=analytics.filter(e=>e.name==='start_checkout');
 assert.equal(checkout.length,1);assert.equal(checkout[0].params.itemsCount,3);assert.equal(checkout[0].params.cartValue,129);
});
test('customer can skip a pending follow-up and a late response cannot reopen it',async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup&v2');
 let release;const held=new Promise(resolve=>release=resolve);
 await page.route('**/api/public/upsell',async route=>{
  const second=route.request().postDataJSON().previousUpsellId==='first';
  if(second)await held;
  await route.fulfill({json:{upsell:{id:second?'second':'first',upsellName:second?'Late dessert':'Drikke',discountType:'none'},products:[{id:second?'water':'drink'}]}}).catch(()=>{});
 });
 await page.getByRole('button',{name:'Tilføj Fixture Pizza',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Læg i pose/}).click();
 await page.getByRole('button',{name:/Se kurv/}).filter({visible:true}).first().click();
 await page.getByRole('dialog',{name:'Drikke',exact:true}).getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();
 await page.getByRole('dialog',{name:'Henter dit næste tilbud'}).getByRole('button',{name:'Fortsæt til kurven'}).click();
 release();
 await expect(page.getByRole('dialog').getByRole('heading',{name:'Din kurv',exact:true})).toBeVisible();
 await page.waitForTimeout(300);
 await expect(page.getByRole('dialog',{name:'Late dessert'})).toHaveCount(0);
});

test('desktop rejects first offer and continues straight to checkout without offering step two',async t=>{
 const page=await setup(t,1280,'/fixture/restaurant?deliveryMethod=pickup&upsell=active&v2');
 await page.route('**/checkout',route=>route.fulfill({contentType:'text/html',body:'<h1>Checkout</h1>'}));
 const requests=[];page.on('request',r=>{if(r.url().endsWith('/api/public/upsell'))requests.push(r.postDataJSON());});
 await page.getByRole('button',{name:'Tilføj Fixture Pizza',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Læg i pose/}).click();
 await page.getByRole('complementary',{name:'Din kurv'}).getByRole('button',{name:'Gå til checkout'}).click();
 await page.getByRole('dialog',{name:'Til din pizza'}).getByRole('button',{name:'Fortsæt til checkout'}).click();
 await page.waitForURL('**/checkout');
 assert.ok(!requests.some(r=>r.previousUpsellId));
});

for(const width of [390,1280])test(`prepared second offer switches without a request or loading screen (${width})`,async t=>{
 const page=await setup(t,width,'/fixture/restaurant?deliveryMethod=pickup&v2');
 let requests=0;
 await page.route('**/api/public/upsell',route=>{
  requests++;
  return route.fulfill({json:{upsell:{id:'first',upsellName:'Drikke',discountType:'none'},products:[{id:'drink'}],followups:{drink:{step:2,upsell:{id:'second',upsellName:'Dessert klar',discountType:'percentage',discountValue:20},products:[{id:'water'}]}}}});
 });
 await page.getByRole('button',{name:'Tilføj Fixture Pizza',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Læg i pose/}).click();
 await page.getByRole('button',{name:width===1280?'Gå til checkout':/Se kurv/}).filter({visible:true}).first().click();
 await expect(page.getByRole('dialog',{name:'Drikke',exact:true})).toBeVisible();
 const before=requests;
 await page.getByRole('dialog',{name:'Drikke',exact:true}).getByRole('button',{name:'Tilføj Fixture Soda',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'Dessert klar'})).toBeVisible({timeout:1000});
 await page.waitForTimeout(400);
 assert.equal(requests,before,'no request on accepting the first offer');
 await expect(page.getByRole('dialog',{name:'Henter dit næste tilbud'})).toHaveCount(0);
 await expect(page.getByRole('dialog',{name:'Fixture Soda',exact:true})).toHaveCount(0);
});

test('prepared one-unit branch is not reused after changing quantity in product details',async t=>{
 const page=await setup(t,390,'/fixture/restaurant?deliveryMethod=pickup&v2');
 const requests=[];
 await page.route('**/api/public/upsell',route=>{
  const input=route.request().postDataJSON();requests.push(input);
  const child={upsell:{id:'child',upsellName:'Til to drikke',discountType:'none'},products:[{id:'water'}]};
  return route.fulfill({json:input.previousUpsellId?child:{upsell:{id:'first',upsellName:'Drikke',discountType:'none'},products:[{id:'drink'}],followups:{drink:null}}});
 });
 await page.getByRole('button',{name:'Tilføj Fixture Pizza',exact:true}).click();
 await page.getByRole('dialog').getByRole('button',{name:/Læg i pose/}).click();
 await page.getByRole('button',{name:/Se kurv/}).filter({visible:true}).first().click();
 await page.getByRole('dialog',{name:'Drikke',exact:true}).getByRole('button',{name:'Se Fixture Soda',exact:true}).click();
 const details=page.getByRole('dialog',{name:'Fixture Soda',exact:true});
 await details.getByRole('button',{name:'Øg antal',exact:true}).click();
 await details.getByRole('button',{name:/Læg i pose/}).click();
 await expect(page.getByRole('dialog',{name:'Til to drikke'})).toBeVisible();
 assert.ok(requests.some(r=>r.previousUpsellId==='first' && r.cartItems.some(i=>i.id==='drink' && i.quantity===2)));
});
