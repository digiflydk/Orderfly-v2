// QR menu card public loader (docs/qr-menukort/offentlig-side.md): only published cards of active
// locations are shown; ?preview=1 shows an unpublished card only to viewers with orderfly.menu_cards:view.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');

class AuthorityError extends Error{constructor(code,status=403){super(code);this.status=status;}}
const NOT_FOUND='NEXT_NOT_FOUND';
const brand={id:'b1',slug:'esmeralda',name:'Esmeralda Pizza',status:'active'};
const week=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
const location={id:'l1',brandId:'b1',slug:'amager',name:'Esmeralda Pizza Amager',isActive:true,openingHours:Object.fromEntries(week.map(day=>[day,{isOpen:true,open:'11:00',close:'22:00'}]))};
const products=[{id:'p1',brandId:'b1',categoryId:'c',productName:'Margherita',description:'Tomat og mozzarella',price:95,isActive:true,locationIds:['l1'],translations:{en:{description:'Tomato and mozzarella'}}},{id:'p2',brandId:'b1',categoryId:'c',productName:'Cola',price:0,isActive:true},
 {id:'k1',brandId:'b1',categoryId:'c',productName:'Hawaii',price:105,isActive:true,comboOnly:true,locationIds:['l1'],translations:{en:{productName:'Hawaiian'}}}];
// A Combo Deal (comboMenus) as the storefront's cached read returns it: dates are ISO strings after the cache.
const combo=(id,extra={})=>({id,brandId:'b1',locationIds:['l1'],comboName:'Pizzamenu',description:'Pizza og sodavand',pickupPrice:149,deliveryPrice:194,imageUrl:'https://img/menu.jpg',isActive:true,
 activeDays:['friday','saturday','sunday'],activeTimeSlots:[{start:'15:00',end:'22:00'}],orderTypes:['pickup'],
 productGroups:[{id:'g1',groupName:'Vælg pizza',productIds:['p1','k1'],minSelection:1,maxSelection:1},{id:'g2',groupName:'Vælg sodavand',productIds:['p2'],minSelection:1,maxSelection:1}],...extra});
const storedCard=(extra={})=>({brandId:'b1',locationId:'l1',published:true,coverProductId:'p1',sections:[{id:'pizza',title:{da:'Pizza',en:'Pizza'},productIds:['p1','p2']}],updatedAt:'2026-12-14T10:00:00.000Z',updatedBy:'emp-1',...extra});

function setup({card=storedCard(),place={brand,location},allowed=false,accessError,translations,gemini=()=>[],combos=[]}={}){
 const calls={access:[],cached:0,reads:[],after:[],gemini:0};
 const docs=new Map([['brands/b1/menuCards/l1',card],['brands/b1/menuCardTranslations/l1',translations]]);
 const ref=path=>({path,get:async()=>{calls.reads.push(path);const data=docs.get(path);return{data:()=>data==null?undefined:{...structuredClone({...data,attemptedAt:undefined}),attemptedAt:data.attemptedAt}};}});
 const db={doc:ref,runTransaction:async fn=>fn({get:r=>r.get(),set:(r,data)=>docs.set(r.path,{...docs.get(r.path),...data})})};
 const mod=loadTs('src/lib/menu-card/public.ts',{
  'server-only':{},
  'next/navigation':{notFound:()=>{throw new Error(NOT_FOUND);}},
  'next/server':{after:fn=>calls.after.push(fn)},
  'next/cache':{unstable_cache:(fn,key,options)=>{assert.ok(['menu-card-public-v1','menu-card-translations-v1'].includes(key[0]));assert.ok(options.revalidate<=60);assert.deepEqual(options.tags,['storefront']);return(...args)=>{calls.cached++;return fn(...args);};}},
  '@/lib/firebase-admin':{getAdminDb:()=>db},
  'firebase-admin/firestore':{FieldValue:{serverTimestamp:()=>({toMillis:()=>Date.now()})}},
  '@/ai/flows/translate-menu-text':{MAX_TRANSLATION_BATCH:40,suggestMenuTranslations:async items=>{calls.gemini++;return gemini(items);}},
  '@/lib/data/brand-location':{getBrandAndLocation:async(brandSlug,locationSlug)=>{assert.deepEqual([brandSlug,locationSlug],['esmeralda','amager']);return place;}},
  '@/lib/server/catalog':{getMenuForRender:async({brandId,locationId})=>{assert.deepEqual([brandId,locationId],['b1','l1']);return{categories:[],productsByCategory:{c:products},fallbackUsed:false};}},
  '@/lib/server/public-allergens':{getPublicAllergens:async()=>[]},
  '@/lib/access/orderfly-session':{requireOrderflyAccess:async(...args)=>{calls.access.push(args);if(accessError)throw accessError;if(!allowed)throw new AuthorityError('forbidden');return{};}},
  '@/lib/access/authority':{AuthorityError},
  '@/lib/storefront-cache':{storefrontRows:async(collection,brandId,locationId)=>{assert.deepEqual([collection,brandId,locationId],['comboMenus','b1','l1']);return structuredClone(combos);}},
 });
 return {load:(preview=false)=>mod.loadPublicMenuCard('esmeralda','amager',{preview}),calls,docs};
}
const rejects=promise=>assert.rejects(promise,{message:NOT_FOUND});

test('a published card renders in Danish and English from the cached read',async()=>{
 const {load,calls}=setup();
 const card=await load();
 assert.equal(card.preview,false);
 assert.deepEqual([card.brandName,card.locationName],['Esmeralda Pizza','Esmeralda Pizza Amager']);
 assert.deepEqual(calls.reads,['brands/b1/menuCards/l1','brands/b1/menuCardTranslations/l1']);
 assert.equal(calls.cached,2);
 assert.deepEqual(calls.access,[],'public visits never check a session');
 assert.equal(card.views.da.sections[0].dishes[0].description,'Tomat og mozzarella');
 assert.equal(card.views.en.sections[0].dishes[0].description,'Tomato and mozzarella');
 assert.equal(card.views.da.cover.id,'p1');
});

test('a guest visit shows automatic English and translates missing texts after the response, at most once per retry period',async()=>{
 const translated={entries:[{da:'Margherita',en:'Margherita'},{da:'Cola',en:'Coca-Cola'}]};
 const done=setup({translations:translated});
 const card=await done.load();
 assert.equal(card.views.en.sections[0].dishes[1].name,'Coca-Cola');
 assert.equal(card.views.da.sections[0].dishes[1].name,'Cola');
 assert.equal(done.calls.after.length,0,'nothing is missing: no translation run');
 // Missing texts: the guest gets the page now; the translation runs afterwards and is stored.
 const fresh=setup({gemini:items=>items.map(item=>({id:item.id,productName:item.productName&&`EN ${item.productName}`,description:item.description&&`EN ${item.description}`}))});
 assert.equal((await fresh.load()).views.en.sections[0].dishes[1].name,'Cola','Danish until translated');
 assert.equal(fresh.calls.after.length,1);
 await fresh.calls.after[0]();
 assert.equal(fresh.calls.gemini,1);
 assert.deepEqual(fresh.docs.get('brands/b1/menuCardTranslations/l1').entries.map(e=>e.da).sort(),['Cola','Margherita'],'the title has person-written English; the described dish has an English description');
 // A failing Gemini is not retried by every visit within the retry period.
 const failing=setup();
 await failing.load();await failing.calls.after[0]();
 await failing.load();await failing.calls.after[1]();
 assert.equal(failing.calls.gemini,1);
});

test('a visit that rendered an older card than the stored one does not prune translations',async()=>{
 const translations={entries:[{da:'Kebab',en:'Kebab EN'}]};
 const gemini=items=>items.map(item=>({id:item.id,productName:item.productName&&`EN ${item.productName}`,description:''}));
 // The page rendered revision 1 (e.g. from the cache); the card was saved again as revision 2 meanwhile.
 const stale=setup({card:storedCard({revision:1}),translations,gemini});
 await stale.load();
 stale.docs.set('brands/b1/menuCards/l1',storedCard({revision:2}));
 await stale.calls.after[0]();
 assert.ok(stale.docs.get('brands/b1/menuCardTranslations/l1').entries.some(e=>e.da==='Kebab'),'a newer card may use the entry');
 // When the rendered card is the stored one, texts no longer on it are dropped.
 const current=setup({card:storedCard({revision:2}),translations,gemini});
 await current.load();await current.calls.after[0]();
 assert.ok(!current.docs.get('brands/b1/menuCardTranslations/l1').entries.some(e=>e.da==='Kebab'));
});

test('an unpublished card is not found without preview, and preview requires the view permission',async()=>{
 await rejects(setup({card:storedCard({published:false})}).load());
 const denied=setup({card:storedCard({published:false})});
 await rejects(denied.load(true));
 assert.deepEqual(denied.calls.access,[['b1',['l1'],'orderfly.menu_cards:view']]);
 await rejects(setup({card:storedCard({published:false}),accessError:new AuthorityError('unauthorized',401)}).load(true));
});

test('an authorized preview reads the card uncached and is marked as preview',async()=>{
 const {load,calls}=setup({card:storedCard({published:false}),allowed:true});
 const card=await load(true);
 assert.equal(card.preview,true);
 assert.equal(calls.cached,1,'preview bypasses the public card cache; only the shared translations are cached');
 assert.deepEqual(calls.access,[['b1',['l1'],'orderfly.menu_cards:view']]);
});

test('preview of a published card without permission shows the public card; unexpected errors are not swallowed',async()=>{
 const card=await setup().load(true);
 assert.equal(card.preview,false);
 await assert.rejects(setup({accessError:new Error('firestore down')}).load(true),{message:'firestore down'});
});

test('foreign, unknown or inactive places and suspended brands are not found',async()=>{
 for(const place of [
  {brand:null,location:null},
  {brand,location:null},
  {brand:{...brand,status:'suspended'},location},
  {brand,location:{...location,brandId:'other'}},
  {brand,location:{...location,isActive:false}},
 ])await rejects(setup({place}).load(),JSON.stringify(place));
});

test('a missing, foreign or invalid card document is not found',async()=>{
 for(const card of [
  null,
  storedCard({brandId:'other'}),
  storedCard({locationId:'l2'}),
  storedCard({published:'yes'}),
  storedCard({sections:[{id:'Bad Id',title:{da:'Pizza'},productIds:['p1']}]}),
  storedCard({sections:[{id:'a',title:{da:'A'},productIds:['p1']},{id:'b',title:{da:'B'},productIds:['p1']}]}),
  storedCard({coverProductId:undefined}),
 ])await rejects(setup({card}).load(),JSON.stringify(card));
});

test('a card without any visible dish is not found',async()=>{
 await rejects(setup({card:storedCard({sections:[{id:'pizza',title:{da:'Pizza'},productIds:['gone']}]})}).load());
});

test('menus on the card: shown all day with their schedule, contents and pickup price; hidden when inactive, expired, foreign or incomplete',async()=>{
 const combos=[
  combo('m1'),
  combo('lunch',{comboName:'Frokostmenu',activeDays:['monday'],activeTimeSlots:[{start:'11:00',end:'15:00'}],imageUrl:null}),
  combo('expired',{endDate:'2020-01-31T22:59:59.999Z'}),
  combo('future',{startDate:'2999-01-01T00:00:00.000Z'}),
  combo('inactive',{isActive:false}),
  combo('test',{isTestData:true}),
  combo('foreign',{brandId:'b2'}),
  combo('elsewhere',{locationIds:['l2']}),
  combo('incomplete',{productGroups:[{id:'g',groupName:'Vælg',productIds:['p1','gone']}]}),
 ];
 const card=storedCard({coverProductId:null,coverComboId:'m1',sections:[
  {id:'pizza',title:{da:'Pizza',en:'Pizza'},productIds:['p1']},
  {id:'menuer',title:{da:'Menuer',en:'Menus'},productIds:[],comboIds:combos.map(c=>c.id)},
 ]});
 const view=await setup({card,combos,translations:{entries:[{da:'Vælg pizza',en:'Choose a pizza'},{da:'Pizzamenu',en:'Pizza menu'}]}}).load();
 const da=view.views.da,en=view.views.en;
 assert.deepEqual(da.sections.map(s=>[s.id,s.dishes.map(d=>d.id)]),[['pizza',['p1']],['menuer',['combo:m1','combo:lunch']]],'a menu outside its weekday and time is still shown');
 assert.deepEqual(da.sections[1].dishes[0],{id:'combo:m1',name:'Pizzamenu',description:'Pizza og sodavand',price:149,image:{thumb:'https://img/menu.jpg',full:'https://img/menu.jpg',cutout:false},vegetarian:false,allergens:[],
  schedule:'Fre–søn fra kl. 15',contents:['Vælg pizza: Margherita · Hawaii','Vælg sodavand: Cola']},'restaurant price = pickup price; combo-only components are listed');
 assert.equal(da.sections[1].dishes[1].schedule,'Man kl. 11–15');
 assert.equal(da.sections[1].dishes[1].image,null);
 assert.equal(da.cover.id,'combo:m1','a menu can be the cover');
 const m1=en.sections[1].dishes[0];
 assert.deepEqual([m1.name,m1.description,m1.schedule,m1.contents],['Pizza menu','Pizza og sodavand','Fri–Sun from 15:00',['Choose a pizza: Margherita · Hawaiian','Vælg sodavand: Cola']],
  'automatic English where it exists, product English for components, Danish until translated');
});

test('menu texts without English are translated after a guest visit',async()=>{
 const card=storedCard({sections:[{id:'menuer',title:{da:'Menuer',en:'Menus'},productIds:[],comboIds:['m1']}]});
 const f=setup({card,combos:[combo('m1')],gemini:items=>items.map(item=>({id:item.id,productName:item.productName&&`EN ${item.productName}`,description:item.description&&`EN ${item.description}`}))});
 await f.load();
 assert.equal(f.calls.after.length,1);
 await f.calls.after[0]();
 assert.deepEqual(f.docs.get('brands/b1/menuCardTranslations/l1').entries.map(e=>e.da).sort(),['Cola','Margherita','Pizza og sodavand','Pizzamenu','Vælg pizza','Vælg sodavand'],
  'name, description, group names and component names without person-written English (Hawaii has one)');
});

test('a stored card from before menus existed still loads; a menu twice on the card or two covers are invalid',async()=>{
 const legacy=await setup().load();
 assert.deepEqual(legacy.views.da.sections.map(s=>s.dishes.length),[2]);
 for(const card of [
  storedCard({sections:[{id:'a',title:{da:'A'},productIds:['p1'],comboIds:['m1']},{id:'b',title:{da:'B'},productIds:[],comboIds:['m1']}]}),
  storedCard({coverProductId:'p1',coverComboId:'m1'}),
  storedCard({sections:[{id:'a',title:{da:'A'},productIds:['p1'],comboIds:['bad/id']}]}),
 ])await rejects(setup({card,combos:[combo('m1')]}).load(),JSON.stringify(card));
});

test('the menu schedule line in Danish and English',()=>{
 const {menuCardComboSchedule:line}=loadTs('src/lib/menu-card/presentation.ts');
 const hours=location.openingHours,slot=(start,end)=>({start,end});
 const both=(combo,da,en,h=hours)=>{assert.equal(line(combo,'da',h),da,JSON.stringify(combo));assert.equal(line(combo,'en',h),en,JSON.stringify(combo));};
 both({activeDays:week,activeTimeSlots:[slot('11:00','15:00')]},'Alle dage kl. 11–15','Every day 11:00–15:00');
 both({activeDays:week,activeTimeSlots:[slot('15:00','22:00')]},'Alle dage fra kl. 15','Every day from 15:00'); // the slot ends at closing time
 both({activeDays:[],activeTimeSlots:[slot('15:00','23:59')]},'Alle dage fra kl. 15','Every day from 15:00',undefined); // 23:59 is the end of the day, also without opening hours
 both({activeDays:['friday','saturday','sunday'],activeTimeSlots:[slot('15:00','22:00')]},'Fre–søn fra kl. 15','Fri–Sun from 15:00');
 both({activeDays:['sunday','monday'],activeTimeSlots:[]},'Søn–man','Sun–Mon'); // a range across Sunday
 both({activeDays:['monday','wednesday','thursday','friday'],activeTimeSlots:[slot('00:00','23:59')]},'Man, ons–fre','Mon, Wed–Fri');
 both({activeDays:week,activeTimeSlots:[slot('00:00','23:59')]},'',''); // all day, every day: no line
 both({activeDays:week,activeTimeSlots:[]},'','');
 both({activeDays:week,activeTimeSlots:[slot('00:00','11:30')]},'Alle dage til kl. 11.30','Every day until 11:30');
 both({activeDays:week,activeTimeSlots:[slot('17:00','22:00'),slot('11:00','14:00'),slot('nu','sen')]},'Alle dage kl. 11–14 og fra kl. 17','Every day 11:00–14:00 and from 17:00'); // sorted; invalid slots are ignored
 const late=Object.fromEntries(week.map(day=>[day,{isOpen:true,open:'11:00',close:'01:00'}]));
 both({activeDays:week,activeTimeSlots:[slot('15:00','23:00')]},'Alle dage kl. 15–23','Every day 15:00–23:00',late);
});

test('presentation helpers format prices, dish counts and the page title',()=>{
 const {menuCardPriceLabel,menuCardDishCount,menuCardTitle}=loadTs('src/lib/menu-card/presentation.ts');
 assert.equal(menuCardPriceLabel(95,'da'),'95 kr.');
 assert.equal(menuCardPriceLabel(0,'da'),'Inkl.');
 assert.equal(menuCardPriceLabel(0,'en'),'Incl.');
 assert.equal(menuCardPriceLabel(1049.5,'da'),'1.049,5 kr.');
 assert.equal(menuCardDishCount(11,'da'),'11 retter');
 assert.equal(menuCardDishCount(1,'da'),'1 ret');
 assert.equal(menuCardDishCount(1,'en'),'1 dish');
 assert.equal(menuCardDishCount(3,'en'),'3 dishes');
 assert.equal(menuCardTitle('Esmeralda Pizza','Esmeralda Pizza Amager'),'Menukort – Esmeralda Pizza Amager');
 assert.equal(menuCardTitle('Esmeralda','Amager'),'Menukort – Esmeralda Amager');
});

test('subdomain middleware rewrites /menukort/{location} to the brand route',()=>{
 const {brandSubdomainRewrite,storefrontPath}=loadTs('src/lib/brand-subdomain.ts');
 assert.equal(brandSubdomainRewrite('/menukort/amager','esmeralda'),'/esmeralda/menukort/amager');
 assert.equal(brandSubdomainRewrite('/esmeralda/menukort/amager','esmeralda'),null);
 assert.equal(storefrontPath('esmeralda',true,'menukort','amager'),'/menukort/amager');
});
