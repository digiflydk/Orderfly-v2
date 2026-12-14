const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');
const {menuCardInputSchema,productTranslationSchema,menuCardProductIds}=loadTs('src/lib/menu-card/schema.ts');
const {buildMenuCardView,menuCardPrice,menuCardProductVisible,DISHES_PER_PAGE,COMPACT_DISHES_PER_PAGE}=loadTs('src/lib/menu-card/pages.ts');
const {RESERVED_LOCATION_SLUGS,locationSlugError}=loadTs('src/lib/brand-subdomain.ts');

const brand='b1', loc='l1';
const product=(id,extra={})=>({id,brandId:brand,categoryId:'c',productName:`Ret ${id}`,description:`Beskrivelse ${id}`,price:100,isActive:true,locationIds:[loc],...extra});
const card=(sections,extra={})=>({brandId:brand,locationId:loc,published:true,coverProductId:null,sections,...extra});
const section=(id,productIds,title={da:id})=>({id,title,productIds});

test('menu card price falls back to the pickup price and never reads the delivery price',()=>{
 assert.equal(menuCardPrice({price:89}),89);
 assert.equal(menuCardPrice({price:89,priceMenuCard:99}),99);
 assert.equal(menuCardPrice({price:89,priceMenuCard:0}),0);
 assert.equal(menuCardPrice({price:89,priceDelivery:120}),89);
});

test('only active, own-brand, own-location, non-test, non-combo products are visible',()=>{
 const c=card([]);
 assert.equal(menuCardProductVisible(product('a'),c),true);
 assert.equal(menuCardProductVisible(product('a',{locationIds:[]}),c),true);
 for(const extra of [{isActive:false},{brandId:'other'},{locationIds:['l2']},{comboOnly:true},{isTestData:true}])
  assert.equal(menuCardProductVisible(product('a',extra),c),false,JSON.stringify(extra));
});

test('hidden or deleted products are skipped and empty sections disappear',()=>{
 const view=buildMenuCardView(card([section('a',['p1','gone','p2']),section('b',['p3'])]),[product('p1'),product('p2'),product('p3',{isActive:false})],[], 'da',{isV2:false});
 assert.deepEqual(view.pages.map(p=>p.dishes.map(d=>d.id)),[['p1','p2']]);
 assert.deepEqual(view.sections.map(s=>[s.id,s.firstPage,s.lastPage]),[['a',1,1]]);
});

test('sections paginate with page ranges; description-less sections are compact',()=>{
 const pizzas=Array.from({length:12},(_,i)=>product(`p${i}`));
 const drinks=Array.from({length:8},(_,i)=>product(`d${i}`,{description:'  '}));
 const view=buildMenuCardView(card([section('pizza',pizzas.map(p=>p.id)),section('soda',drinks.map(p=>p.id))]),[...pizzas,...drinks],[],'da',{isV2:false});
 assert.equal(DISHES_PER_PAGE,5);assert.equal(COMPACT_DISHES_PER_PAGE,7);
 assert.deepEqual(view.pages.map(p=>[p.sectionId,p.dishes.length,p.compact]),[['pizza',5,false],['pizza',5,false],['pizza',2,false],['soda',7,true],['soda',1,true]]);
 assert.deepEqual(view.sections.map(s=>[s.id,s.firstPage,s.lastPage]),[['pizza',1,3],['soda',4,5]]);
});

test('English uses approved translations and falls back to Danish per field',()=>{
 const p1=product('p1',{productName:'Husets sandwich (V)',translations:{en:{productName:'House sandwich (V)'}}});
 const allergens=[{id:'g',allergenName:'Gluten',isActive:true,translations:{en:{allergenName:'Gluten (wheat)'}}},{id:'m',allergenName:'Mælk',isActive:true},{id:'x',allergenName:'Gammel',isActive:false}];
 const c=card([section('s',['p1'],{da:'Sandwich',en:'Sandwiches'})]);
 const en=buildMenuCardView(c,[{...p1,allergenIds:['g','m','x','missing']}],allergens,'en',{isV2:false});
 const d=en.pages[0].dishes[0];
 assert.equal(en.pages[0].title,'Sandwiches');
 assert.equal(d.name,'House sandwich (V)');
 assert.equal(d.description,'Beskrivelse p1','missing English description falls back to Danish');
 assert.deepEqual(d.allergens,['Gluten (wheat)','Mælk']);
 assert.equal(d.vegetarian,true);
 const da=buildMenuCardView(c,[p1],allergens,'da',{isV2:false});
 assert.equal(da.pages[0].title,'Sandwich');assert.equal(da.pages[0].dishes[0].name,'Husets sandwich (V)');
});

test('dishes without a photo are shown without an image; cover must be visible',()=>{
 const view=buildMenuCardView(card([section('s',['p1','p2'])],{coverProductId:'p2'}),[product('p1'),product('p2',{imageUrl:'https://img/x.jpg'})],[],'da',{isV2:false});
 assert.equal(view.pages[0].dishes[0].image,null);
 assert.deepEqual(view.pages[0].dishes[1].image,{thumb:'https://img/x.jpg',full:'https://img/x.jpg',cutout:false});
 assert.equal(view.cover.id,'p2');
 assert.deepEqual(view.sections[0].image,view.pages[0].dishes[1].image);
 assert.equal(buildMenuCardView(card([],{coverProductId:'p9'}),[product('p9',{isActive:false})],[],'da',{isV2:false}).cover,null);
});

test('Esmeralda cutouts are used only through the source-aware helper',()=>{
 const pizzas=require('../fixtures/esmeralda-pizza-images.json');
 const p={...pizzas[0],isActive:true,locationIds:[]};
 const c={...card([section('pizza',[p.id])]),brandId:p.brandId};
 const v2=buildMenuCardView(c,[p],[],'da',{isV2:true}).pages[0].dishes[0].image;
 assert.equal(v2.cutout,true);assert.match(v2.full,/^\/images\/esmeralda-v2\/menu\/pizza-.*\.webp$/);assert.match(v2.thumb,/-192\.webp$/);
 assert.equal(buildMenuCardView(c,[p],[],'da',{isV2:false}).pages[0].dishes[0].image.cutout,false);
});

test('card input is strict, bounded and rejects duplicates',()=>{
 const ok={published:true,coverProductId:null,sections:[{id:'pizza',title:{da:'Pizza',en:'Pizza'},productIds:['a','b']}]};
 assert.equal(menuCardInputSchema.safeParse(ok).success,true);
 assert.deepEqual(menuCardProductIds({...ok,coverProductId:'c'}).sort(),['a','b','c']);
 for(const bad of [
  {...ok,extra:1},
  {...ok,sections:[{...ok.sections[0],title:{da:''}}]},
  {...ok,sections:[ok.sections[0],{...ok.sections[0],productIds:['z']}]},
  {...ok,sections:[ok.sections[0],{id:'pasta',title:{da:'Pasta'},productIds:['a']}]},
  {...ok,sections:[{...ok.sections[0],productIds:['../x']}]},
  {...ok,sections:Array.from({length:31},(_,i)=>({id:`s${i}`,title:{da:'x'},productIds:[]}))},
  {...ok,sections:[{...ok.sections[0],productIds:Array.from({length:61},(_,i)=>`p${i}`)}]},
 ]) assert.equal(menuCardInputSchema.safeParse(bad).success,false,JSON.stringify(bad).slice(0,80));
 assert.equal(productTranslationSchema.safeParse({productName:'',description:''}).success,true);
 assert.equal(productTranslationSchema.safeParse({productName:'x'.repeat(121),description:''}).success,false);
});

test('menukort is a reserved location address',()=>{
 assert.ok(RESERVED_LOCATION_SLUGS.has('menukort'));
 assert.ok(locationSlugError('Menukort'));
});

test('translation suggestions keep ids, drop unknown ids and never invent text for empty fields',async()=>{
 const {suggestMenuTranslations,MAX_TRANSLATION_BATCH}=loadTs('src/ai/flows/translate-menu-text.ts',{'server-only':{},'@/ai/genkit':{ai:{definePrompt:()=>async()=>({output:{items:[]}})}}});
 const fake=async items=>[...items.map(i=>({id:i.id,productName:`EN ${i.productName}`,description:'Invented'})),{id:'evil',productName:'x',description:'y'}];
 const out=await suggestMenuTranslations([{id:'a',productName:'Husets sandwich',description:''},{id:'b',productName:'',description:''}],fake);
 assert.deepEqual(out,[{id:'a',productName:'EN Husets sandwich',description:''}]);
 await assert.rejects(suggestMenuTranslations(Array.from({length:MAX_TRANSLATION_BATCH+1},(_,i)=>({id:`p${i}`,productName:'x',description:''})),fake));
 await assert.rejects(suggestMenuTranslations([{id:'a',productName:'x',description:''}],async()=>[{id:'a'}]),/translation_failed/);
 const long=await suggestMenuTranslations([{id:'a',productName:'Ost',description:''},{id:'b',productName:'Skinke',description:''}],async()=>[{id:'a',productName:'x'.repeat(121),description:''},{id:'b',productName:'Ham',description:''}]);
 assert.deepEqual(long,[{id:'b',productName:'Ham',description:''}],'an over-long suggestion drops only that item');
});
