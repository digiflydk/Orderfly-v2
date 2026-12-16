const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');
const {menuCardInputSchema,productTranslationSchema,menuCardProductIds,menuCardComboIds}=loadTs('src/lib/menu-card/schema.ts');
const {buildMenuCardView,menuCardPrice,menuCardProductVisible,menuCardComboVisible}=loadTs('src/lib/menu-card/pages.ts');
const {RESERVED_LOCATION_SLUGS,locationSlugError}=loadTs('src/lib/brand-subdomain.ts');

const brand='b1', loc='l1';
const product=(id,extra={})=>({id,brandId:brand,categoryId:'c',productName:`Ret ${id}`,description:`Beskrivelse ${id}`,price:100,isActive:true,locationIds:[loc],...extra});
const card=(sections,extra={})=>({brandId:brand,locationId:loc,published:true,coverProductId:null,coverComboId:null,sections,...extra});
const section=(id,productIds,title={da:id},comboIds=[])=>({id,title,productIds,comboIds});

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
 assert.equal(menuCardProductVisible(product('a',{dineInOnly:true}),c),true,'restaurant-only products are on the card');
});

test('a menu is shown regardless of weekday and time, but only when active, own brand, named location, not test data and within its dates',()=>{
 const combo=(extra={})=>({id:'m',brandId:brand,locationIds:[loc],comboName:'Menu',isActive:true,activeDays:['monday'],activeTimeSlots:[{start:'11:00',end:'15:00'}],productGroups:[],...extra});
 const sundayNight=new Date('2026-12-13T22:30:00Z'),c=card([]);
 assert.equal(menuCardComboVisible(combo(),c,sundayNight),true,'a Monday lunch menu is shown on Sunday night');
 assert.equal(menuCardComboVisible(combo({startDate:'2026-12-01T00:00:00Z',endDate:{toDate:()=>new Date('2026-12-31T22:59:59Z')}}),c,sundayNight),true);
 assert.equal(menuCardComboVisible(combo({dineInOnly:true,orderTypes:['pickup']}),c,sundayNight),true,'a restaurant-only menu is shown on the card');
 for(const extra of [{isActive:false},{brandId:'other'},{locationIds:['l2']},{locationIds:[]},{isTestData:true},{endDate:'2026-12-01T00:00:00Z'},{startDate:'2027-01-01T00:00:00Z'}])
  assert.equal(menuCardComboVisible(combo(extra),c,sundayNight),false,JSON.stringify(extra));
});

test('hidden or deleted products are skipped and empty sections disappear',()=>{
 const view=buildMenuCardView(card([section('a',['p1','gone','p2']),section('b',['p3'])]),[product('p1'),product('p2'),product('p3',{isActive:false})],[], 'da',{isV2:false});
 assert.deepEqual(view.sections.map(s=>[s.id,s.dishes.map(d=>d.id)]),[['a',['p1','p2']]]);
});

test('every category is one page with all its dishes in card order; description-less categories are compact',()=>{
 const pizzas=Array.from({length:12},(_,i)=>product(`p${i}`));
 const drinks=Array.from({length:8},(_,i)=>product(`d${i}`,{description:'  '}));
 const view=buildMenuCardView(card([section('pizza',pizzas.map(p=>p.id)),section('soda',drinks.map(p=>p.id))]),[...pizzas,...drinks],[],'da',{isV2:false});
 assert.deepEqual(view.sections.map(s=>[s.id,s.dishes.length,s.compact]),[['pizza',12,false],['soda',8,true]]);
 assert.deepEqual(view.sections[0].dishes.map(d=>d.id),pizzas.map(p=>p.id));
});

test('English uses approved translations and falls back to Danish per field',()=>{
 const p1=product('p1',{productName:'Husets sandwich (V)',translations:{en:{productName:'House sandwich (V)'}}});
 const allergens=[{id:'g',allergenName:'Gluten',isActive:true,translations:{en:{allergenName:'Gluten (wheat)'}}},{id:'m',allergenName:'Mælk',isActive:true},{id:'x',allergenName:'Gammel',isActive:false}];
 const c=card([section('s',['p1'],{da:'Sandwich',en:'Sandwiches'})]);
 const en=buildMenuCardView(c,[{...p1,allergenIds:['g','m','x','missing']}],allergens,'en',{isV2:false});
 const d=en.sections[0].dishes[0];
 assert.equal(en.sections[0].title,'Sandwiches');
 assert.equal(d.name,'House sandwich (V)');
 assert.equal(d.description,'Beskrivelse p1','missing English description falls back to Danish');
 assert.deepEqual(d.allergens,['Gluten (wheat)','Mælk','Gammel'],'a deactivated allergen stays on the dish (owner decision 2026-12-16); an unknown id is skipped');
 assert.equal(d.vegetarian,true);
 const da=buildMenuCardView(c,[p1],allergens,'da',{isV2:false});
 assert.equal(da.sections[0].title,'Sandwich');assert.equal(da.sections[0].dishes[0].name,'Husets sandwich (V)');
});

test('English: person-written text first, then the stored translation, then Danish',()=>{
 const p1=product('p1',{productName:'Husets sandwich (V)',allergenIds:['g','m'],translations:{en:{productName:'House sandwich (V)'}}});
 const p2=product('p2',{productName:'Kylling'});
 const allergens=[{id:'g',allergenName:'Gluten',isActive:true,translations:{en:{allergenName:'Gluten (wheat)'}}},{id:'m',allergenName:'Mælk',isActive:true}];
 const c=card([section('s',['p1'],{da:'Sandwich',en:'Sandwiches'}),section('u',[],{da:'Salater'}),section('k',['p2'],{da:'Kylling'})]);
 const auto={'Beskrivelse p1':'Description p1',Kylling:'Chicken','Mælk':'Milk','Sandwich':'NOT USED'};
 const en=buildMenuCardView(c,[p1,p2],allergens,'en',{isV2:false,auto});
 const [s1,s2]=en.sections;
 assert.equal(s1.title,'Sandwiches','a person-written title wins over the stored one');
 assert.equal(s1.dishes[0].name,'House sandwich (V)');
 assert.equal(s1.dishes[0].description,'Description p1');
 assert.deepEqual(s1.dishes[0].allergens,['Gluten (wheat)','Milk']);
 assert.equal(s2.title,'Chicken');assert.equal(s2.dishes[0].name,'Chicken');
 assert.equal(s2.dishes[0].description,'Beskrivelse p2','without any English the Danish text is shown');
 const onlyEnglish=product('p2',{productName:'Kylling',description:'',translations:{en:{description:'Grilled chicken'}}});
 assert.equal(buildMenuCardView(c,[p1,onlyEnglish],allergens,'en',{isV2:false,auto}).sections[1].dishes[0].description,'Grilled chicken','person-written English is shown even without a Danish description');
 const da=buildMenuCardView(c,[p1,p2],allergens,'da',{isV2:false,auto});
 assert.equal(da.sections[1].title,'Kylling');assert.equal(da.sections[0].dishes[0].description,'Beskrivelse p1','Danish never uses translations');
});

test('dishes without a photo are shown without an image; cover must be visible',()=>{
 const view=buildMenuCardView(card([section('s',['p1','p2'])],{coverProductId:'p2'}),[product('p1'),product('p2',{imageUrl:'https://img/x.jpg'})],[],'da',{isV2:false});
 assert.equal(view.sections[0].dishes[0].image,null);
 assert.deepEqual(view.sections[0].dishes[1].image,{thumb:'https://img/x.jpg',full:'https://img/x.jpg',cutout:false});
 assert.equal(view.cover.id,'p2');
 assert.deepEqual(view.sections[0].image,view.sections[0].dishes[1].image);
 assert.equal(buildMenuCardView(card([],{coverProductId:'p9'}),[product('p9',{isActive:false})],[],'da',{isV2:false}).cover,null);
});

test('a card without photos shows no dish, menu or category image but keeps its cover photo',()=>{
 const photo='https://img/x.jpg', combo={id:'m',brandId:brand,locationIds:[loc],comboName:'Menu',isActive:true,pickupPrice:99,imageUrl:photo,productGroups:[{groupName:'Ret',productIds:['p1']}]};
 const c=card([section('s',['p1','p2'],{da:'s'},['m'])],{coverProductId:'p2',showImages:false});
 const view=buildMenuCardView(c,[product('p1',{imageUrl:photo}),product('p2',{imageUrl:photo})],[],'da',{isV2:false,combos:[combo]});
 assert.equal(view.images,false);
 assert.deepEqual(view.sections[0].dishes.map(d=>[d.id,d.image]),[['p1',null],['p2',null],['combo:m',null]]);
 assert.equal(view.sections[0].image,null);
 assert.equal(view.cover.image.full,photo,'the cover keeps its photo');
 const shown=buildMenuCardView({...c,showImages:true},[product('p1',{imageUrl:photo}),product('p2')],[],'da',{isV2:false,combos:[combo]});
 assert.equal(shown.images,true);assert.equal(shown.sections[0].dishes[0].image.full,photo);assert.equal(shown.sections[0].dishes[2].image.full,photo);
 assert.equal(buildMenuCardView(card([section('s',['p1'])]),[product('p1',{imageUrl:photo})],[],'da',{isV2:false}).images,true,'a card without the setting shows photos');
});

test('Esmeralda cutouts are used only through the source-aware helper',()=>{
 const pizzas=require('../fixtures/esmeralda-pizza-images.json');
 const p={...pizzas[0],isActive:true,locationIds:[]};
 const c={...card([section('pizza',[p.id])]),brandId:p.brandId};
 const v2=buildMenuCardView(c,[p],[],'da',{isV2:true}).sections[0].dishes[0].image;
 assert.equal(v2.cutout,true);assert.match(v2.full,/^\/images\/esmeralda-v2\/menu\/pizza-.*\.webp$/);assert.match(v2.thumb,/-192\.webp$/);
 assert.equal(buildMenuCardView(c,[p],[],'da',{isV2:false}).sections[0].dishes[0].image.cutout,false);
});

test('card input is strict, bounded and rejects duplicates',()=>{
 const ok={published:true,coverProductId:null,sections:[{id:'pizza',title:{da:'Pizza',en:'Pizza'},productIds:['a','b']}]};
 assert.equal(menuCardInputSchema.safeParse(ok).success,true);
 assert.deepEqual(menuCardProductIds({...ok,coverProductId:'c'}).sort(),['a','b','c']);
 const parsed=menuCardInputSchema.parse(ok);
 assert.deepEqual([parsed.coverComboId,parsed.sections[0].comboIds],[null,[]],'cards saved before menus existed parse with no menus');
 assert.equal(parsed.showImages,true,'cards saved before the photo setting show photos');
 assert.equal(menuCardInputSchema.parse({...ok,showImages:false}).showImages,false);
 assert.deepEqual(menuCardComboIds({coverComboId:'c',sections:[{comboIds:['a','b']},{comboIds:['c']}]}).sort(),['a','b','c']);
 for(const bad of [
  {...ok,extra:1},
  {...ok,sections:[{...ok.sections[0],title:{da:''}}]},
  {...ok,sections:[ok.sections[0],{...ok.sections[0],productIds:['z']}]},
  {...ok,sections:[ok.sections[0],{id:'pasta',title:{da:'Pasta'},productIds:['a']}]},
  {...ok,sections:[{...ok.sections[0],productIds:['../x']}]},
  {...ok,sections:Array.from({length:31},(_,i)=>({id:`s${i}`,title:{da:'x'},productIds:[]}))},
  {...ok,sections:[{...ok.sections[0],productIds:Array.from({length:61},(_,i)=>`p${i}`)}]},
  {...ok,sections:[{...ok.sections[0],comboIds:Array.from({length:31},(_,i)=>`m${i}`)}]},
  {...ok,sections:[{...ok.sections[0],comboIds:['m','m']}]},
  {...ok,coverProductId:'a',coverComboId:'m'},
  {...ok,showImages:'no'},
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
