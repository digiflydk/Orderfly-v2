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

function setup({card=storedCard(),place={brand,location},allowed=false,accessError,translations,combos=[],menu=products}={}){
 const calls={access:[],cached:0,reads:[],translator:0};
 const docs=new Map([['brands/b1/menuCards/l1',card],['brands/b1/menuCardTranslations/l1',translations]]);
 // Read-only database: a guest visit never writes.
 const db={doc:path=>({path,get:async()=>{calls.reads.push(path);const data=docs.get(path);return{data:()=>data==null?undefined:structuredClone(data)};}})};
 const mod=loadTs('src/lib/menu-card/public.ts',{
  'server-only':{},
  'next/navigation':{notFound:()=>{throw new Error(NOT_FOUND);}},
  'next/cache':{unstable_cache:(fn,key,options)=>{assert.deepEqual(key,['menu-card-public-v1']);assert.ok(options.revalidate<=60);assert.deepEqual(options.tags,['storefront']);return(...args)=>{calls.cached++;return fn(...args);};}},
  '@/lib/firebase-admin':{getAdminDb:()=>db},
  '@/ai/flows/translate-menu-text':{suggestMenuTranslations:async()=>{calls.translator++;throw new Error('the QR menu card never calls AI');}},
  '@/lib/data/brand-location':{getBrandAndLocation:async(brandSlug,locationSlug)=>{assert.deepEqual([brandSlug,locationSlug],['esmeralda','amager']);return place;}},
  '@/lib/server/catalog':{getMenuForRender:async({brandId,locationId})=>{assert.deepEqual([brandId,locationId],['b1','l1']);return{categories:[],productsByCategory:{c:menu},fallbackUsed:false,offMenuProducts:[]};}},
  '@/lib/server/public-allergens':{getPublicAllergens:async()=>[]},
  '@/lib/access/orderfly-session':{requireOrderflyAccess:async(...args)=>{calls.access.push(args);if(accessError)throw accessError;if(!allowed)throw new AuthorityError('forbidden');return{};}},
  '@/lib/access/authority':{AuthorityError},
  '@/lib/storefront-cache':{storefrontRows:async(collection,brandId,locationId)=>{assert.deepEqual([collection,brandId,locationId],['comboMenus','b1','l1']);return structuredClone(combos);}},
 });
 return {load:(preview=false)=>mod.loadPublicMenuCard('esmeralda','amager',{preview}),calls,docs};
}
const rejects=promise=>assert.rejects(promise,{message:NOT_FOUND});

const translated={entries:[{da:'Margherita',en:'Margherita'},{da:'Cola',en:'Coca-Cola'}]};

test('a published card renders in Danish and English from the cached read',async()=>{
 const {load,calls}=setup({translations:translated});
 const card=await load();
 assert.equal(card.preview,false);
 assert.deepEqual([card.brandName,card.locationName],['Esmeralda Pizza','Esmeralda Pizza Amager']);
 assert.deepEqual(calls.reads,['brands/b1/menuCards/l1','brands/b1/menuCardTranslations/l1']);
 assert.equal(calls.cached,1,'the card is cached; the translations are read fresh');
 assert.deepEqual(calls.access,[],'public visits never check a session');
 assert.equal(card.views.da.sections[0].dishes[0].description,'Tomat og mozzarella');
 assert.equal(card.views.en.sections[0].dishes[0].description,'Tomato and mozzarella');
 assert.equal(card.views.da.cover.id,'p1');
});

test('a guest visit shows the stored English, and Danish for texts without English; it never translates',async()=>{
 const done=setup({translations:{entries:[...translated.entries,{da:'Tomat og mozzarella',en:'NOT USED'}]}});
 const card=await done.load();
 assert.equal(card.views.en.sections[0].dishes[1].name,'Coca-Cola');
 assert.equal(card.views.en.sections[0].dishes[0].description,'Tomato and mozzarella','person-written English wins over the stored one');
 assert.equal(card.views.da.sections[0].dishes[1].name,'Cola');
 // Nothing stored (or a renamed dish): Danish on the English card, no translation call and no write.
 const fresh=setup();
 assert.equal((await fresh.load()).views.en.sections[0].dishes[1].name,'Cola');
 await fresh.load();
 assert.equal(fresh.calls.reads.filter(p=>p.includes('menuCardTranslations')).length,2,'read uncached on every visit');
 assert.equal(fresh.calls.translator+done.calls.translator,0);
 assert.equal(fresh.docs.get('brands/b1/menuCardTranslations/l1'),undefined);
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
 assert.equal(calls.cached,0,'preview bypasses the public card cache');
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

test('a card with photos turned off shows no dish or menu photos in either language, preview included; the cover keeps its photo',async()=>{
 const photos=products.map(p=>({...p,imageUrl:`https://img/${p.id}.jpg`}));
 for(const [card,preview] of [[storedCard({showImages:false,sections:[{id:'pizza',title:{da:'Pizza'},productIds:['p1','p2'],comboIds:['m1']}]}),false],[storedCard({showImages:false,published:false}),true]]){
  const view=await setup({card,combos:[combo('m1')],allowed:true,menu:photos}).load(preview);
  assert.equal(view.preview,preview);
  if(!preview)assert.ok(view.views.da.sections[0].dishes.some(d=>d.id==='combo:m1'),'the menu is on the card');
  for(const language of ['da','en']){
   assert.equal(view.views[language].images,false);
   assert.ok(view.views[language].sections.every(s=>s.image===null&&s.dishes.every(d=>d.image===null)),language);
   assert.equal(view.views[language].cover.image.full,'https://img/p1.jpg');
  }
 }
 assert.equal((await setup().load()).views.da.images,true,'a card saved before the setting shows photos');
});

test('a card without any visible dish is not found',async()=>{
 await rejects(setup({card:storedCard({sections:[{id:'pizza',title:{da:'Pizza'},productIds:['gone']}]})}).load());
});

test('menus on the card: shown all day with their schedule, contents and pickup price; hidden when inactive, expired, foreign or incomplete',async()=>{
 const combos=[
  combo('m1'),
  combo('lunch',{comboName:'Frokostmenu',activeDays:['monday'],activeTimeSlots:[{start:'11:00',end:'15:00'}],imageUrl:null}),
  combo('partial',{productGroups:[{id:'g',groupName:'Vælg',minSelection:1,productIds:['p1','gone']}]}),
  combo('expired',{endDate:'2020-01-31T22:59:59.999Z'}),
  combo('future',{startDate:'2999-01-01T00:00:00.000Z'}),
  combo('inactive',{isActive:false}),
  combo('test',{isTestData:true}),
  combo('foreign',{brandId:'b2'}),
  combo('elsewhere',{locationIds:['l2']}),
  combo('incomplete',{productGroups:[{id:'g',groupName:'Vælg',productIds:['p1']},{id:'g2',groupName:'Vælg',minSelection:1,productIds:['gone']}]}),
 ];
 const card=storedCard({coverProductId:null,coverComboId:'m1',sections:[
  {id:'pizza',title:{da:'Pizza',en:'Pizza'},productIds:['p1']},
  {id:'menuer',title:{da:'Menuer',en:'Menus'},productIds:[],comboIds:combos.map(c=>c.id)},
 ]});
 const view=await setup({card,combos,translations:{entries:[{da:'Vælg pizza',en:'Choose a pizza'},{da:'Pizzamenu',en:'Pizza menu'}]}}).load();
 const da=view.views.da,en=view.views.en;
 assert.deepEqual(da.sections.map(s=>[s.id,s.dishes.map(d=>d.id)]),[['pizza',['p1']],['menuer',['combo:m1','combo:lunch','combo:partial']]],'a menu outside its weekday and time is still shown');
 assert.deepEqual(da.sections[1].dishes[2].contents,['Vælg: Margherita'],'a menu that can still be completed is shown with only the options sold here (PO decision 2026-12-16)');
 assert.deepEqual(da.sections[1].dishes[0],{id:'combo:m1',name:'Pizzamenu',description:'Pizza og sodavand',price:149,image:{thumb:'https://img/menu.jpg',full:'https://img/menu.jpg',cutout:false},vegetarian:false,allergens:[],
  schedule:'Fre–søn fra kl. 15',contents:['Vælg pizza: Margherita · Hawaii','Vælg sodavand: Cola']},'restaurant price = pickup price; combo-only components are listed');
 assert.equal(da.sections[1].dishes[1].schedule,'Man kl. 11–15');
 assert.equal(da.sections[1].dishes[1].image,null);
 assert.equal(da.cover.id,'combo:m1','a menu can be the cover');
 const m1=en.sections[1].dishes[0];
 assert.deepEqual([m1.name,m1.description,m1.schedule,m1.contents],['Pizza menu','Pizza og sodavand','Fri–Sun from 15:00',['Choose a pizza: Margherita · Hawaiian','Vælg sodavand: Cola']],
  'stored English where it exists, product English for components, Danish without English');
});

test('menu texts use the stored English keyed by the trimmed Danish text; person-written component English wins; no AI',async()=>{
 const card=storedCard({sections:[{id:'menuer',title:{da:'Menuer',en:'Menus'},productIds:[],comboIds:['m1']}]});
 const m1=combo('m1',{description:'  Pizza og sodavand ',productGroups:[{id:'g1',groupName:' Vælg pizza ',productIds:['p1','k1']}]});
 const translations={entries:[{da:'Pizzamenu',en:'Pizza menu'},{da:'Pizza og sodavand',en:'Pizza and soft drink'},{da:'Vælg pizza',en:'Choose a pizza'},{da:'Margherita',en:'Margherita EN'},{da:'Hawaii',en:'NOT USED'}]};
 const f=setup({card,combos:[m1],translations});
 const en=(await f.load()).views.en.sections[0].dishes[0];
 assert.deepEqual([en.name,en.description,en.contents],['Pizza menu','Pizza and soft drink',['Choose a pizza: Margherita EN · Hawaiian']]);
 assert.equal(f.calls.translator,0);
 assert.deepEqual(f.calls.reads,['brands/b1/menuCards/l1','brands/b1/menuCardTranslations/l1'],'nothing else is read or written');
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

test('a shared card link previews with the first usable photo; without one the preview is text only',()=>{
 const {menuCardShareMetadata}=loadTs('src/lib/menu-card/presentation.ts');
 const url='https://esmeralda.orderfly.dk/menukort/amager';
 const m=menuCardShareMetadata('Menukort – Esmeralda Pizza Amager','Se menukortet',url,'Esmeralda Pizza',[undefined,'https://img/pizza.jpg','/x.webp']);
 assert.deepEqual(m.openGraph,{type:'website',locale:'da_DK',siteName:'Esmeralda Pizza',title:'Menukort – Esmeralda Pizza Amager',description:'Se menukortet',url,images:[{url:'https://img/pizza.jpg'}]});
 assert.deepEqual(m.twitter,{card:'summary_large_image',title:'Menukort – Esmeralda Pizza Amager',description:'Se menukortet',images:['https://img/pizza.jpg']});
 // Esmeralda's own photos are site paths: they resolve on the card's host, after skipping unusable candidates.
 const own=menuCardShareMetadata('T','D',url,'S',['data:image/png;base64,AA','//evil/x.jpg','/images/esmeralda-v2/menu/pizza-1.webp']);
 assert.deepEqual(own.openGraph.images,[{url:'https://esmeralda.orderfly.dk/images/esmeralda-v2/menu/pizza-1.webp'}]);
 for(const images of [[],[undefined],['data:image/png;base64,AA','http://img/x.jpg','//evil/x.jpg']]){
  const x=menuCardShareMetadata('T','D',url,'S',images);assert.equal(x.openGraph.images,undefined);assert.equal(x.twitter.card,'summary');assert.equal(x.twitter.images,undefined);
 }
});

test('subdomain middleware rewrites /menukort/{location} to the brand route',()=>{
 const {brandSubdomainRewrite,storefrontPath}=loadTs('src/lib/brand-subdomain.ts');
 assert.equal(brandSubdomainRewrite('/menukort/amager','esmeralda'),'/esmeralda/menukort/amager');
 assert.equal(brandSubdomainRewrite('/esmeralda/menukort/amager','esmeralda'),null);
 assert.equal(storefrontPath('esmeralda',true,'menukort','amager'),'/menukort/amager');
});

test('public allergens include deactivated ones, so dishes that have them keep showing them', async () => {
 const rows=[{id:'m',data:()=>({allergenName:'Mælk',isActive:true})},{id:'x',data:()=>({allergenName:'Gammel',isActive:false,translations:{en:{allergenName:'Old'}}})}];
 let filtered=false;
 const db={collection:()=>({where:()=>{filtered=true;return{get:async()=>({docs:[]})};},get:async()=>({docs:rows})})};
 const {getPublicAllergens}=loadTs('src/lib/server/public-allergens.ts',{'server-only':{},'next/cache':{unstable_cache:fn=>fn},'@/lib/firebase-admin':{getAdminDb:()=>db}});
 assert.deepEqual(await getPublicAllergens(),[{id:'m',allergenName:'Mælk',icon:'',isActive:true},{id:'x',allergenName:'Gammel',icon:'',isActive:false,translations:{en:{allergenName:'Old'}}}]);
 assert.equal(filtered,false);
});
