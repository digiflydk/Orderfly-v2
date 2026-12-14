// QR menu card public loader (docs/qr-menukort/offentlig-side.md): only published cards of active
// locations are shown; ?preview=1 shows an unpublished card only to viewers with orderfly.menu_cards:view.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');

class AuthorityError extends Error{constructor(code,status=403){super(code);this.status=status;}}
const NOT_FOUND='NEXT_NOT_FOUND';
const brand={id:'b1',slug:'esmeralda',name:'Esmeralda Pizza',status:'active'};
const location={id:'l1',brandId:'b1',slug:'amager',name:'Esmeralda Pizza Amager',isActive:true};
const products=[{id:'p1',brandId:'b1',categoryId:'c',productName:'Margherita',description:'Tomat og mozzarella',price:95,isActive:true,locationIds:['l1'],translations:{en:{description:'Tomato and mozzarella'}}},{id:'p2',brandId:'b1',categoryId:'c',productName:'Cola',price:0,isActive:true}];
const storedCard=(extra={})=>({brandId:'b1',locationId:'l1',published:true,coverProductId:'p1',sections:[{id:'pizza',title:{da:'Pizza',en:'Pizza'},productIds:['p1','p2']}],updatedAt:'2026-12-14T10:00:00.000Z',updatedBy:'emp-1',...extra});

function setup({card=storedCard(),place={brand,location},allowed=false,accessError,translations}={}){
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
  '@/lib/server/catalog':{getMenuForRender:async({brandId,locationId})=>{assert.deepEqual([brandId,locationId],['b1','l1']);return{categories:[],productsByCategory:{c:products},fallbackUsed:false};}},
  '@/lib/server/public-allergens':{getPublicAllergens:async()=>[]},
  '@/lib/access/orderfly-session':{requireOrderflyAccess:async(...args)=>{calls.access.push(args);if(accessError)throw accessError;if(!allowed)throw new AuthorityError('forbidden');return{};}},
  '@/lib/access/authority':{AuthorityError},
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
 const done=setup({translations:translated});
 const card=await done.load();
 assert.equal(card.views.en.sections[0].dishes[1].name,'Coca-Cola');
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

test('a card without any visible dish is not found',async()=>{
 await rejects(setup({card:storedCard({sections:[{id:'pizza',title:{da:'Pizza'},productIds:['gone']}]})}).load());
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
